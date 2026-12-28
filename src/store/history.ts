import { create } from 'zustand';
import { serialDatabase as serial } from '../services/db-queue';
import { forget, loadHistory, saveHistory } from '../services/database';
import { redact } from '../services/local';
import { clearTempFiles } from '../services/temp-files';
import type { AnalysisResult } from '../services/types';
import { useSettings } from './settings';

const LIMIT = 50;
interface HistoryState {
  items: AnalysisResult[];
  /** A última gravação ou leitura do banco cifrado falhou. */
  fault: boolean;
  add: (r: AnalysisResult) => Promise<void>;
  restore: () => Promise<void>;
  clear: () => Promise<void>;
}

export const useHistory = create<HistoryState>()((set) => ({
  items: [],
  fault: false,
  add: async (r) => {
    set((s) => ({ items: [r, ...s.items].slice(0, LIMIT) }));
    await serial(async () => {
      const { persistHistory, lang } = useSettings.getState();
      if (persistHistory) await saveHistory(redact(r, lang));
    }).catch(() => set({ fault: true }));
  },
  restore: async () => {
    if (!useSettings.getState().persistHistory) return;
    await serial(async () => {
      const saved = await loadHistory();
      set((s) => ({ items: [...s.items, ...saved.filter((x) => !s.items.some((y) => y.id === x.id))].slice(0, LIMIT), fault: false }));
    }).catch(() => set({ fault: true }));
  },
  clear: async () => {
    clearTempFiles();
    set({ items: [] });
    try {
      await serial(() => forget('history', useSettings.getState().persistChats));
      set({ fault: false });
    } catch (e) {
      set({ fault: true });
      throw e;
    }
  },
}));

export const targetOf = (r: AnalysisResult): string | null =>
  r.kind === 'phone' ? r.data.international : r.kind === 'username' ? `@${r.data.username}` : null;
