/** Prévia web: simula um aparelho de 8 GB, sem baixar nem rodar modelos. */
const unavailable = () => Promise.reject(new Error('ANDROID_ONLY'));
export type DownloadProgress = import('./device').DownloadProgress;
export const device = {
  memory: () => ({ total: 7.4e9, available: 3e9 }),
  storage: () => ({ folder: '', free: 60e9 }),
  list: async () => [],
  describe: async (uri: string) => ({ name: uri.split('/').pop() ?? '', size: -1 }),
  enqueue: unavailable, progress: unavailable, cancel: unavailable, finish: unavailable, importModel: unavailable, remove: unavailable,
} as unknown as typeof import('./device').device;
export const localModels = false;
