import { searchable } from './bases-import';

/** Prévia web: só memória, some ao recarregar. */
export interface Line { n: number; cells: string[] }
const memory = new Map<string, { search: string; cells: string[] }[]>();
export const storeBase = async (id: string, rows: string[][], onProgress: (done: number) => void): Promise<void> => { onProgress(1); memory.set(id, rows.map((cells) => ({ search: searchable(cells), cells }))); };
export const searchBase = async (id: string, terms: string[], limit: number): Promise<{ total: number; lines: Line[] }> => {
  const hits = terms.length ? (memory.get(id) ?? []).flatMap((l, i) => (terms.every((w) => l.search.includes(w)) ? [{ n: i + 1, cells: l.cells }] : [])) : [];
  return { total: Math.min(hits.length, 1000), lines: hits.slice(0, limit) };
};
export const removeBase = async (id: string, _last: boolean): Promise<void> => { memory.delete(id); };
