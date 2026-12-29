import * as Crypto from 'expo-crypto';
import { create } from 'zustand';
import { dictionary } from '@/i18n';
import type { ChatError, ChatMessage, Conversation } from '@/services/chat-types';
import { runTools } from '@/services/chat-tools';
import { forget, loadChats, removeChat, saveChat } from '@/services/database';
import { serialDatabase } from '@/services/db-queue';
import { maskIdentifiers } from '@/services/detect';
import { geminiChat } from '@/services/gemini-chat';
import { generate, stopGeneration } from '@/services/llm';
import { localOCR } from '@/services/ocr';
import { allSources, buildMessages, forCloud, pastTurns, splitThinking } from '@/services/prompting';
import { ProviderError, tracked, withFallback } from '@/services/providers';
import { secure } from '@/services/secure';
import { streamFetch } from '@/services/stream-fetch';
import { discardTempFile } from '@/services/temp-files';
import type { ToolResult } from '@/services/types';
import { searchBases, useBases } from './bases';
import { modelPath, useModels } from './models';
import { findPrompt, usePrompts } from './prompts';
import { useSettings } from './settings';

const LIMIT = 50;
export interface Attachment { uri: string; /** Autoriza enviar o texto lido ao Gemini. */ share: boolean }
interface ChatState {
  chats: Conversation[];
  activeId: string | null;
  /** System prompt da conversa que ainda não começou. */
  draftPrompt: string | null;
  busy: boolean;
  /** Abertura do modelo local, de 0 a 100. */
  loading: number;
  fault: boolean;
  open: (id: string | null) => void;
  setPrompt: (id: string) => void;
  send: (text: string, image?: Attachment) => Promise<void>;
  regenerate: () => Promise<void>;
  stop: () => void;
  remove: (id: string) => Promise<void>;
  restore: () => Promise<void>;
  clear: () => Promise<void>;
}

const now = (): string => new Date().toISOString();
const running = (m: ChatMessage | undefined): boolean => m?.status === 'tools' || m?.status === 'loading' || m?.status === 'writing';
let abort: AbortController | null = null;

export const useChat = create<ChatState>()((set, get) => {
  const update = (id: string, fn: (c: Conversation) => Conversation) => set((s) => ({ chats: s.chats.map((c) => (c.id === id ? fn(c) : c)) }));
  const patch = (chatId: string, id: string, p: Partial<ChatMessage>) =>
    update(chatId, (c) => ({ ...c, messages: c.messages.map((m) => (m.id === id ? { ...m, ...p } : m)) }));
  const persist = (id: string) => serialDatabase(async () => {
    const chat = get().chats.find((c) => c.id === id);
    if (chat && useSettings.getState().persistChats) await saveChat(chat);
  }).catch(() => set({ fault: true }));

  async function answer(chatId: string, question: ChatMessage, reply: ChatMessage, image?: Attachment, kept: ToolResult[] = []): Promise<void> {
    const settings = useSettings.getState();
    const { lang } = settings;
    const engine = useModels.getState().engine;
    const cloud = engine === 'gemini';
    const mine = new AbortController();
    abort = mine;
    set({ busy: true, loading: 0 });
    patch(chatId, reply.id, { engine });
    const finish = (p: Partial<ChatMessage>) => patch(chatId, reply.id, p);
    let last = 0;
    // A tela é redesenhada no máximo dez vezes por segundo, seja qual for a velocidade do modelo.
    const show = (text: string, thinking = '') => {
      if (mine.signal.aborted || Date.now() - last < 100) return;
      last = Date.now();
      finish({ status: 'writing', text, thinking });
    };
    try {
      const [geminiKey, braveKey, transparencyKey, datajudKey] = await Promise.all([secure.get('geminiKey'), secure.get('braveKey'), secure.get('transparencyKey'), secure.get('datajudKey')]);
      const names = useBases.getState().bases.filter((b) => b.enabled).map((b) => b.name);
      const { tools: fresh, engineSearch } = await runTools(question.text, {
        t: dictionary(lang), lang, locale: lang === 'pt' ? 'pt-BR' : 'en-US', web: settings.chatWeb, onlyTools: engine === 'none',
        engineSearches: cloud && geminiKey !== null, braveKey, transparencyKey, datajudKey, bases: names.length ? { names, search: searchBases } : null, ...(image ? { image: { read: () => localOCR(image.uri), share: image.share } } : {}),
      }, (done) => { if (!mine.signal.aborted) finish({ tools: [...kept, ...done] }); });
      const tools = [...kept, ...fresh];
      if (mine.signal.aborted) return finish({ status: 'stopped', tools });
      finish({ tools });
      if (engine === 'none') return finish({ status: 'done' });

      const chat = get().chats.find((c) => c.id === chatId);
      if (!chat) return;
      const past = chat.messages.slice(0, chat.messages.findIndex((m) => m.id === question.id));
      const system = findPrompt(chat.promptId).content;
      const text = question.text || dictionary(lang).chat.imageQuestion;
      const input = { system, question: text, lang, now: new Date() };

      if (cloud) {
        if (!geminiKey) return finish({ status: 'failed', error: 'MISSING_KEY' });
        const built = buildMessages({ ...input, tools: forCloud(tools), history: pastTurns(past, lang, true), budget: 60_000 });
        const mask = (s: string) => maskIdentifiers(s, lang);
        const r = await tracked('gemini', settings.fastModel, (used) => withFallback(settings.fastModel, settings.fallbackModel, used, (model) => geminiChat({
          fetchImpl: streamFetch as unknown as typeof fetch, key: geminiKey, model, system: mask(built.system),
          turns: built.turns.map((turn) => ({ ...turn, content: mask(turn.content) })), search: engineSearch,
          temperature: settings.temperature, maxTokens: settings.maxTokens, signal: mine.signal, onText: show,
        })));
        return finish({
          status: mine.signal.aborted ? 'stopped' : 'done', text: r.text, model: r.model, full: r.full, suggestionsHtml: r.suggestionsHtml,
          links: r.links.map((l) => ({ ...l, title: l.title || l.url, domain: l.title || new URL(l.url).hostname })),
        });
      }

      const installed = useModels.getState().installed.find((m) => m.file === engine);
      if (!installed) return finish({ status: 'failed', error: 'MODEL_MISSING' });
      // Em português um token vale cerca de 3 caracteres; a resposta tem espaço reservado.
      const room = Math.max(512, settings.contextSize - Math.min(settings.maxTokens, settings.contextSize / 2) - 128);
      const built = buildMessages({ ...input, tools, history: pastTurns(past, lang, false), budget: Math.floor(room * 2.7) });
      finish({ status: 'loading', model: installed.name });
      const r = await generate({
        path: modelPath(engine), system: built.system, turns: built.turns, contextSize: settings.contextSize,
        maxTokens: Math.min(settings.maxTokens, Math.floor(settings.contextSize / 2)), temperature: settings.temperature, thinking: settings.thinking,
        onLoading: (loading) => set({ loading }),
        onText: (raw, thinking) => { const split = splitThinking(raw); show(split.text, thinking || split.thinking); },
      });
      const split = splitThinking(r.text);
      finish({ status: r.stopped ? 'stopped' : 'done', text: split.text, thinking: r.thinking || split.thinking, full: r.full, speed: r.speed });
    } catch (e) {
      const error: ChatError = e instanceof ProviderError ? e.code : cloud ? 'UNKNOWN' : 'MODEL_LOAD';
      finish(mine.signal.aborted ? { status: 'stopped' } : { status: 'failed', error });
    } finally {
      if (image) discardTempFile(image.uri);
      update(chatId, (c) => ({ ...c, updatedAt: now() }));
      if (abort === mine) { abort = null; set({ busy: false, loading: 0 }); }
      await persist(chatId);
    }
  }

  return {
    chats: [], activeId: null, draftPrompt: null, busy: false, loading: 0, fault: false,
    open: (activeId) => set({ activeId, draftPrompt: null }),
    setPrompt: (promptId) => {
      const { activeId } = get();
      if (!activeId) return set({ draftPrompt: promptId });
      update(activeId, (c) => ({ ...c, promptId }));
      void persist(activeId);
    },
    send: async (raw, image) => {
      const text = raw.trim().slice(0, 12_000);
      if (get().busy || (!text && !image)) return;
      const question: ChatMessage = { id: Crypto.randomUUID(), role: 'user', text, createdAt: now(), ...(image ? { image: true } : {}) };
      const reply: ChatMessage = { id: Crypto.randomUUID(), role: 'assistant', text: '', createdAt: now(), status: 'tools' };
      let id = get().activeId;
      if (!id || !get().chats.some((c) => c.id === id)) {
        id = Crypto.randomUUID();
        const chat: Conversation = {
          id, title: (text || dictionary(useSettings.getState().lang).kinds.image.short).replace(/\s+/g, ' ').slice(0, 80), createdAt: now(), updatedAt: now(),
          promptId: get().draftPrompt ?? usePrompts.getState().defaultId, messages: [],
        };
        set((s) => ({ chats: [chat, ...s.chats].slice(0, LIMIT), activeId: id, draftPrompt: null }));
      }
      update(id, (c) => ({ ...c, updatedAt: now(), messages: [...c.messages, question, reply] }));
      await answer(id, question, reply, image);
    },
    regenerate: async () => {
      const chat = get().chats.find((c) => c.id === get().activeId);
      const question = chat?.messages.at(-2);
      const old = chat?.messages.at(-1);
      if (get().busy || !chat || question?.role !== 'user' || old?.role !== 'assistant') return;
      const reply: ChatMessage = { id: Crypto.randomUUID(), role: 'assistant', text: '', createdAt: now(), status: 'tools' };
      update(chat.id, (c) => ({ ...c, messages: [...c.messages.slice(0, -1), reply] }));
      // A imagem já foi apagada; o texto lido dela continua valendo.
      await answer(chat.id, question, reply, undefined, old.tools?.filter((r) => r.tool === 'ocr'));
    },
    stop: () => { abort?.abort(); void stopGeneration(); },
    remove: async (id) => {
      if (id === get().activeId) get().stop();
      set((s) => ({ chats: s.chats.filter((c) => c.id !== id), activeId: s.activeId === id ? null : s.activeId }));
      if (useSettings.getState().persistChats) await serialDatabase(() => removeChat(id)).catch(() => set({ fault: true }));
    },
    restore: async () => {
      if (!useSettings.getState().persistChats) return;
      await serialDatabase(async () => {
        const saved = (await loadChats()).map((c) => ({
          ...c, messages: c.messages.map((m) => (running(m) ? { ...m, status: 'failed' as const, error: 'INTERRUPTED' as const } : m)),
        }));
        // Ao ativar, as conversas desta sessão também passam a ser guardadas.
        for (const c of get().chats) if (c.messages.length) await saveChat(c);
        set((s) => ({ chats: [...s.chats, ...saved.filter((x) => !s.chats.some((y) => y.id === x.id))].slice(0, LIMIT), fault: false }));
      }).catch(() => set({ fault: true }));
    },
    clear: async () => {
      get().stop();
      set({ chats: [], activeId: null });
      try {
        await serialDatabase(() => forget('chats', useSettings.getState().persistHistory));
        set({ fault: false });
      } catch (e) {
        set({ fault: true });
        throw e;
      }
    },
  };
});

export const sourcesOf = (m: ChatMessage): ToolResult['sources'] => [...allSources(m.tools ?? []), ...(m.links ?? [])];
