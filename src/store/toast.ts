import { create } from 'zustand';

export type ToastTone = 'info' | 'ok' | 'error';
interface ToastState {
  current: { id: number; text: string; tone: ToastTone } | null;
  hide: () => void;
}
export const useToast = create<ToastState>()((set) => ({ current: null, hide: () => set({ current: null }) }));

let nextId = 0;
export const toast = (text: string, tone: ToastTone = 'info'): void =>
  useToast.setState({ current: { id: ++nextId, text, tone } });
