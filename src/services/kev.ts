import { request } from './providers.ts';

/** Lista da CISA de falhas já exploradas, guardada no aparelho para funcionar sem internet. */
export interface Kev { vendor: string; product: string; added: string; due: string; ransomware: boolean; action: string }
type Entry = [string, string, string, string, 0 | 1, string];
interface Saved { date: string; fetched: number; items: Record<string, Entry> }
export interface KevStore { get: () => Promise<string | null>; set: (value: string) => Promise<void> }

const DAY = 24 * 60 * 60_000;
const URLS = ['https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', 'https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json'];
let store: KevStore | undefined;
let memory: Saved | undefined;
export const setKevStore = (s: KevStore): void => { store = s; };

interface Feed { dateReleased?: string; vulnerabilities?: { cveID: string; vendorProject?: string; product?: string; dateAdded?: string; dueDate?: string; knownRansomwareCampaignUse?: string; requiredAction?: string }[] }
async function download(): Promise<Saved> {
  const feed = await request<Feed>(URLS[0]!, {}, 40_000).catch(() => request<Feed>(URLS[1]!, {}, 40_000));
  if (!feed.vulnerabilities?.length) throw new Error('EMPTY');
  const items = Object.fromEntries(feed.vulnerabilities.map((v): [string, Entry] => [v.cveID.toUpperCase(),
    [v.vendorProject ?? '', v.product ?? '', v.dateAdded ?? '', v.dueDate ?? '', v.knownRansomwareCampaignUse === 'Known' ? 1 : 0, (v.requiredAction ?? '').slice(0, 220)]]));
  const saved = { date: feed.dateReleased ?? '', fetched: Date.now(), items };
  await store?.set(JSON.stringify(saved)).catch(() => undefined);
  return saved;
}

/** Usa a cópia do aparelho; passadas 24 horas tenta renovar e, sem internet, segue com a antiga. */
export async function kevFor(cve: string): Promise<{ date: string; entry?: Kev } | undefined> {
  if (!memory) {
    try { const raw = await store?.get(); if (raw) memory = JSON.parse(raw) as Saved; } catch { /* cópia ilegível: baixa de novo */ }
  }
  if (!memory || Date.now() - memory.fetched > DAY) memory = await download().catch(() => memory);
  if (!memory) return undefined;
  const e = memory.items[cve.toUpperCase()];
  return { date: memory.date, ...(e ? { entry: { vendor: e[0], product: e[1], added: e[2], due: e[3], ransomware: e[4] === 1, action: e[5] } } : {}) };
}
