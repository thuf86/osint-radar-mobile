import { useSettings } from '@/store/settings';
import { en } from './en';
import { pt, type Dictionary } from './pt';

const dictionaries: Record<'pt' | 'en', Dictionary> = { pt, en };

export const dictionary = (lang: 'pt' | 'en'): Dictionary => dictionaries[lang];
export const useT = (): Dictionary => dictionaries[useSettings((s) => s.lang)];
export const useLocale = (): string => (useSettings((s) => s.lang) === 'en' ? 'en-US' : 'pt-BR');

export const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''));
