import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { dictionary, fill } from '@/i18n';
import { removeBase, searchBase, storeBase } from '@/services/bases-db';
import { termsOf, type Screened } from '@/services/bases-import';
import type { ToolResult } from '@/services/types';
import { useSettings } from './settings';

/** Só a descrição fica nos ajustes; as linhas ficam no banco cifrado. */
export interface Base { id: string; name: string; columns: string[]; rows: number; createdAt: string; /** Entra nas consultas do chat. */ enabled: boolean; /** Pode ir para o Gemini. */ cloud: boolean }
interface BasesState {
  bases: Base[];
  add: (name: string, data: Screened, onProgress: (done: number) => void) => Promise<void>;
  update: (id: string, p: Partial<Pick<Base, 'enabled' | 'cloud'>>) => void;
  remove: (id: string) => Promise<void>;
}

export const useBases = create<BasesState>()(persist((set, get) => ({
  bases: [],
  add: async (name, data, onProgress) => {
    const id = Crypto.randomUUID();
    await storeBase(id, data.rows, onProgress);
    set((s) => ({ bases: [...s.bases, { id, name: name.trim().slice(0, 60), columns: data.columns, rows: data.rows.length, createdAt: new Date().toISOString(), enabled: true, cloud: false }] }));
  },
  update: (id, p) => set((s) => ({ bases: s.bases.map((b) => (b.id === id ? { ...b, ...p } : b)) })),
  remove: async (id) => {
    await removeBase(id, get().bases.length === 1);
    set((s) => ({ bases: s.bases.filter((b) => b.id !== id) }));
  },
}), { name: 'radar-bases-v1', storage: createJSONStorage(() => AsyncStorage), partialize: ({ bases }) => ({ bases }) }));

export const describeLine = (b: Base, cells: string[]): string => cells.map((c, i) => (c ? `${b.columns[i]}: ${c}` : '')).filter(Boolean).join('; ');

/** Uma consulta por base ligada. Base sem resultado só aparece quando nenhuma respondeu. */
export async function searchBases(query: string): Promise<ToolResult[]> {
  const { lang } = useSettings.getState();
  const t = dictionary(lang);
  const bases = useBases.getState().bases.filter((b) => b.enabled);
  const results = await Promise.all(bases.map(async (b): Promise<ToolResult> => {
    // O nome da base no pedido diz onde procurar, não o que procurar.
    const terms = termsOf(query.replace(new RegExp(b.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' '));
    const base = { tool: 'base' as const, target: b.name, origin: t.tools.baseOrigin, sources: [], local: !b.cloud };
    try {
      let used = terms;
      let { total, lines } = await searchBase(b.id, terms, 8);
      if (!lines.length && terms.length > 1) {
        // "quem vende parafuso": ficam só as palavras que existem na base, e o cartão diz quais foram.
        const exist = await Promise.all(terms.map(async (w) => (await searchBase(b.id, [w], 1)).lines.length > 0));
        used = terms.filter((_, i) => exist[i]);
        if (used.length && used.length < terms.length) ({ total, lines } = await searchBase(b.id, used, 8));
      }
      return {
        ...base, status: lines.length ? 'ok' : 'empty', rows: lines.map((l) => [fill(t.bases.line, { n: l.n }), describeLine(b, l.cells)]),
        note: [total > lines.length ? fill(t.bases.found, { n: total >= 1000 ? '1000+' : total }) : '', lines.length && used.length < terms.length ? fill(t.bases.used, { words: used.join(', ') }) : ''].filter(Boolean).join(' ') || undefined,
      };
    } catch {
      return { ...base, status: 'failed', rows: [], error: t.tools.baseFailed };
    }
  }));
  const hits = results.filter((r) => r.status !== 'empty');
  return hits.length ? hits : results.slice(0, 1).map((r) => ({ ...r, target: bases.map((b) => b.name).join(', ') }));
}
