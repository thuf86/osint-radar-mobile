import type { Turn } from './prompting';
import { codeFor, modelName, ProviderError, retryAfter } from './providers.ts';

interface Chunk {
  modelVersion?: string;
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string;
    groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[]; searchEntryPoint?: { renderedContent?: string } };
  }[];
}
export interface GeminiChatResult { text: string; model: string; links: { url: string; title: string }[]; suggestionsHtml?: string; full: boolean }

/** Junta os pedaços que chegam cortados no meio e devolve só linhas completas de "data:". */
export function sseParser(onData: (json: string) => void): (chunk: string) => void {
  let rest = '';
  return (chunk) => {
    const lines = (rest + chunk).split(/\r?\n/);
    rest = lines.pop() ?? '';
    for (const line of lines) if (line.startsWith('data:') && line.slice(5).trim()) onData(line.slice(5).trim());
  };
}

interface Params {
  fetchImpl: typeof fetch; key: string; model: string; system: string; turns: Turn[]; search: boolean; temperature: number; maxTokens: number;
  signal: AbortSignal; onText: (text: string) => void;
}
const IDLE_MS = 60_000;

export async function geminiChat(p: Params): Promise<GeminiChatResult> {
  const idle = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const beat = () => { clearTimeout(timer); timer = setTimeout(() => { timedOut = true; idle.abort(); }, IDLE_MS); };
  const abort = () => idle.abort();
  p.signal.addEventListener('abort', abort);
  beat();
  const out: GeminiChatResult = { text: '', model: p.model, links: [], full: false };
  try {
    const res = await p.fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${modelName(p.model)}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': p.key },
      body: JSON.stringify({
        ...(p.system ? { systemInstruction: { parts: [{ text: p.system }] } } : {}),
        contents: p.turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
        generationConfig: { maxOutputTokens: Math.max(p.maxTokens, 4096), temperature: p.temperature },
        ...(p.search ? { tools: [{ googleSearch: {} }] } : {}),
      }),
      signal: idle.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new ProviderError(res.status, codeFor(res.status, body), retryAfter(res.headers.get('retry-after'), body));
    }
    const feed = sseParser((json) => {
      let chunk: Chunk;
      try { chunk = JSON.parse(json) as Chunk; } catch { return; }
      const c = chunk.candidates?.[0];
      out.model = chunk.modelVersion ?? out.model;
      out.text += c?.content?.parts?.filter((x) => !x.thought).map((x) => x.text ?? '').join('') ?? '';
      out.full ||= c?.finishReason === 'MAX_TOKENS';
      const g = c?.groundingMetadata;
      if (g?.groundingChunks) out.links = g.groundingChunks.flatMap(({ web }) => (web?.uri?.startsWith('https://') ? [{ url: web.uri, title: web.title ?? '' }] : []));
      out.suggestionsHtml = g?.searchEntryPoint?.renderedContent ?? out.suggestionsHtml;
      if (out.text) p.onText(out.text);
    });
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      beat();
      feed(decoder.decode(value, { stream: true }));
    }
    feed(`${decoder.decode()}\n`);
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    if (p.signal.aborted) return out;
    throw new ProviderError(0, timedOut ? 'TIMEOUT' : 'NETWORK');
  } finally {
    clearTimeout(timer);
    p.signal.removeEventListener('abort', abort);
  }
  if (!out.text.trim() && !p.signal.aborted) throw new ProviderError(0, 'EMPTY_RESPONSE');
  return out;
}
