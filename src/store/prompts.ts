import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { MAX_PROMPT, PRESETS, type SystemPrompt } from '@/services/prompt-presets';
import { useSettings } from './settings';

interface PromptState {
  custom: SystemPrompt[];
  /** Usado em conversas novas. Cada conversa pode trocar o seu. */
  defaultId: string;
  setDefault: (id: string) => void;
  save: (prompt: { id?: string; name: string; content: string }) => string;
  remove: (id: string) => void;
}

export const usePrompts = create<PromptState>()(persist((set) => ({
  custom: [],
  defaultId: 'analyst',
  setDefault: (defaultId) => set({ defaultId }),
  save: ({ id = Crypto.randomUUID(), name, content }) => {
    const prompt = { id, name: name.trim().slice(0, 60), content: content.trim().slice(0, MAX_PROMPT) };
    set((s) => ({ custom: s.custom.some((p) => p.id === id) ? s.custom.map((p) => (p.id === id ? prompt : p)) : [...s.custom, prompt] }));
    return id;
  },
  remove: (id) => set((s) => ({ custom: s.custom.filter((p) => p.id !== id), defaultId: s.defaultId === id ? 'analyst' : s.defaultId })),
}), { name: 'radar-prompts-v1', storage: createJSONStorage(() => AsyncStorage), partialize: ({ custom, defaultId }) => ({ custom, defaultId }) }));

export const listPrompts = (custom: SystemPrompt[], lang: 'pt' | 'en'): SystemPrompt[] => [...PRESETS[lang].map((p) => ({ ...p, builtin: true })), ...custom];
/** Um prompt apagado volta para o analista, nunca para um vazio inesperado. */
export function findPrompt(id: string): SystemPrompt {
  const all = listPrompts(usePrompts.getState().custom, useSettings.getState().lang);
  return all.find((p) => p.id === id) ?? all[0]!;
}
