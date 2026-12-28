import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { device, localModels } from '@/services/device';
import { downloadUrl, localName, quantOf, type DeviceLimits, type ModelFile } from '@/services/hub';
import { releaseModel } from '@/services/llm';

export interface InstalledModel { file: string; name: string; quant: string; size: number; repo?: string; uncensored: boolean }
export type DownloadState = 'pending' | 'running' | 'paused' | 'checking' | 'failed';
export type DownloadError = 'BAD_HASH' | 'BAD_SIZE' | 'NOT_GGUF' | 'NO_SPACE' | 'REFUSED' | 'FAILED';
export interface Download { id: number; file: string; name: string; source: ModelFile; uncensored: boolean; state: DownloadState; bytes: number; error?: DownloadError }
/** "gemini", "none" ou o arquivo de um modelo instalado. */
export type Engine = string;

interface ModelsState {
  installed: InstalledModel[];
  downloads: Download[];
  engine: Engine;
  setEngine: (e: Engine) => void;
  start: (f: ModelFile, name: string, uncensored: boolean, metered: boolean) => Promise<void>;
  cancel: (file: string) => Promise<void>;
  importFile: (uri: string, name: string) => Promise<void>;
  remove: (file: string) => Promise<void>;
  /** Alinha a lista com os arquivos do aparelho e retoma o acompanhamento de downloads. */
  sync: () => Promise<void>;
}

export const limits = (): DeviceLimits => ({ memory: device.memory().total, free: device.storage().free });
export const modelPath = (file: string): string => `${device.storage().folder}/${file}`;
export const displayName = (path: string): string => path.split('/').pop()!.replace(/\.gguf$/i, '').replace(/[-_.](?:UD-)?(?:I?Q\d[A-Z0-9_]*|BF16|F16)$/i, '').replace(/[-_]/g, ' ');

let timer: ReturnType<typeof setTimeout> | undefined;

export const useModels = create<ModelsState>()(persist((set, get) => {
  const patch = (file: string, p: Partial<Download>) => set((s) => ({ downloads: s.downloads.map((d) => (d.file === file ? { ...d, ...p } : d)) }));
  const drop = (file: string) => set((s) => ({ downloads: s.downloads.filter((d) => d.file !== file) }));
  const add = (m: InstalledModel) => set((s) => ({
    installed: [...s.installed.filter((x) => x.file !== m.file), m],
    // O primeiro modelo já entra em uso, se nada tiver sido escolhido.
    engine: s.engine === 'none' ? m.file : s.engine,
  }));

  async function check(d: Download): Promise<void> {
    const p = await device.progress(d.id);
    if (p.state === 'done') {
      patch(d.file, { state: 'checking', bytes: d.source.size });
      try {
        const size = await device.finish(d.id, d.file, d.source.size, d.source.sha256 ?? null);
        add({ file: d.file, name: d.name, quant: d.source.quant, size, repo: d.source.repo, uncensored: d.uncensored });
        drop(d.file);
      } catch (e) {
        const code = (e as { code?: string }).code;
        patch(d.file, { state: 'failed', error: code === 'BAD_HASH' || code === 'BAD_SIZE' || code === 'NOT_GGUF' ? code : 'FAILED' });
      }
    } else if (p.state === 'failed' || p.state === 'missing') {
      await device.cancel(d.id, d.file).catch(() => undefined);
      // 1006: sem espaço. 401 e 403: o autor exige conta ou aceite no site.
      patch(d.file, { state: 'failed', error: p.reason === 1006 ? 'NO_SPACE' : p.reason === 401 || p.reason === 403 ? 'REFUSED' : 'FAILED' });
    } else patch(d.file, { state: p.state, bytes: Math.max(0, p.bytes) });
  }

  function watch(): void {
    if (timer) return;
    const tick = async () => {
      for (const d of get().downloads.filter((x) => x.state !== 'failed' && x.state !== 'checking')) await check(d).catch(() => undefined);
      timer = get().downloads.some((x) => x.state !== 'failed') ? setTimeout(() => void tick(), 1000) : undefined;
    };
    timer = setTimeout(() => void tick(), 300);
  }

  return {
    installed: [], downloads: [], engine: 'none',
    setEngine: (engine) => { if (engine !== get().engine) void releaseModel(); set({ engine }); },
    start: async (f, name, uncensored, metered) => {
      const file = localName(f);
      if (get().downloads.some((d) => d.file === file && d.state !== 'failed')) return;
      const id = await device.enqueue(downloadUrl(f), file, name, metered);
      set((s) => ({ downloads: [...s.downloads.filter((d) => d.file !== file), { id, file, name, source: f, uncensored, state: 'pending', bytes: 0 }] }));
      watch();
    },
    cancel: async (file) => {
      const d = get().downloads.find((x) => x.file === file);
      drop(file);
      if (d && d.state !== 'failed') await device.cancel(d.id, file);
    },
    importFile: async (uri, original) => {
      const file = localName({ repo: 'local/importado', path: original });
      const size = await device.importModel(uri, file);
      add({ file, name: displayName(original), quant: quantOf(original), size, uncensored: /uncensored|abliterat|heretic/i.test(original) });
    },
    remove: async (file) => {
      if (get().engine === file) { await releaseModel(); set({ engine: 'none' }); }
      await device.remove(file);
      set((s) => ({ installed: s.installed.filter((m) => m.file !== file) }));
    },
    sync: async () => {
      if (!localModels) return;
      const files = await device.list();
      const sizes = new Map(files.map((f) => [f.name, f.size]));
      set((s) => {
        const known = s.installed.filter((m) => sizes.has(m.file));
        const lost = files.filter((f) => !known.some((m) => m.file === f.name) && !s.downloads.some((d) => d.file === f.name))
          .map((f) => ({ file: f.name, name: displayName(f.name.replace(/^.*?__/, '')), quant: 'GGUF', size: f.size, uncensored: /uncensored|abliterat|heretic/i.test(f.name) }));
        const installed = [...known, ...lost];
        return {
          installed, engine: s.engine === 'gemini' || installed.some((m) => m.file === s.engine) ? s.engine : 'none',
          // O app pode ter fechado no meio da conferência.
          downloads: s.downloads.filter((d) => !sizes.has(d.file)).map((d) => (d.state === 'checking' ? { ...d, state: 'running' as const } : d)),
        };
      });
      if (get().downloads.some((d) => d.state !== 'failed')) watch();
    },
  };
}, { name: 'radar-models-v1', storage: createJSONStorage(() => AsyncStorage), partialize: ({ installed, downloads, engine }) => ({ installed, downloads, engine }) }));
