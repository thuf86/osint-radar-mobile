import { useSettings } from '@/store/settings';
import { en } from './en';
import { pt, type Dictionary } from './pt';

const dictionaries: Record<'pt' | 'en', Dictionary> = { pt, en };

export const useT = (): Dictionary => dictionaries[useSettings((s) => s.lang)];
export const currentT = (): Dictionary => dictionaries[useSettings.getState().lang];
export const useLocale = (): string => (useSettings((s) => s.lang) === 'en' ? 'en-US' : 'pt-BR');

export const fill = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''));

export const errorText = (t: Dictionary, code: string): string =>
  (t.errors as Record<string, string>)[code] ?? t.errors.UNKNOWN;
