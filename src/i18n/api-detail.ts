import type { ProviderState } from '@/services/providers';
import { fill } from '.';
import type { Dictionary } from './pt';

/** Modelo usado, motivo da última falha e prazo de espera, em uma linha. */
export function apiDetail(t: Dictionary, api: ProviderState, locale: string): string | undefined {
  const waiting = api.retryAt && Date.parse(api.retryAt) > Date.now()
    ? fill(t.apis.cooldown, { time: new Date(api.retryAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })
    : undefined;
  return [api.model, api.reason && t.apis.reasons[api.reason], waiting].filter(Boolean).join(' · ') || undefined;
}
