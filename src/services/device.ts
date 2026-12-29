import { requireNativeModule } from 'expo';

export interface DownloadProgress { state: 'pending' | 'running' | 'paused' | 'done' | 'failed' | 'missing'; reason: number; bytes: number; total: number }
interface RadarDevice {
  memory(): { total: number; available: number };
  storage(): { folder: string; free: number };
  list(): Promise<{ name: string; size: number }[]>;
  enqueue(url: string, name: string, title: string, metered: boolean): Promise<number>;
  progress(id: number): Promise<DownloadProgress>;
  cancel(id: number, name: string): Promise<void>;
  finish(id: number, name: string, size: number, sha256: string | null): Promise<number>;
  /** Tamanho -1: o sistema não informou. */
  describe(uri: string): Promise<{ name: string; size: number }>;
  importModel(uri: string, name: string): Promise<number>;
  remove(name: string): Promise<boolean>;
}

export const device = requireNativeModule<RadarDevice>('RadarDevice');
export const localModels = true;
