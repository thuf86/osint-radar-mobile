import type { Dictionary } from '../i18n/pt';
import { isPrivateIp } from './detect.ts';
import { kevFor } from './kev.ts';
import { phoneMetadata } from './local.ts';
import { ProviderError, request } from './providers.ts';
import type { ToolResult } from './types';

/** Consultas públicas que dispensam chave. Cada uma mostra a origem e só traz dados técnicos ou de empresas. */
export interface LookupContext { t: Dictionary; lang: 'pt' | 'en'; locale: string }

const host = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const link = (title: string, url: string, snippet?: string) => ({ title, url, domain: host(url), ...(snippet ? { snippet } : {}) });
export const rowsOf = (list: [string, string | number | null | undefined | false][]): [string, string][] =>
  list.flatMap(([k, v]) => (v === null || v === undefined || v === false || v === '' ? [] : [[k, String(v)] as [string, string]]));

export function dateOf(value: string | undefined, locale: string): string | undefined {
  const time = value ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? undefined : new Date(time).toLocaleDateString(locale, { timeZone: 'UTC' });
}

export function phoneTool(phone: string, { t, lang }: LookupContext): ToolResult {
  const base = { tool: 'phone' as const, target: phone, origin: t.tools.device, sources: [], note: t.phone.note };
  try {
    const d = phoneMetadata(phone, lang);
    return {
      ...base, target: d.international, status: 'ok',
      rows: rowsOf([
        [t.result.valid, d.valid ? t.result.yes : t.result.no], [t.result.country, d.countryName ?? t.result.unknown],
        [t.result.code, `+${d.callingCode}`], [t.result.line, t.lineType[d.lineType]], [t.result.national, d.national],
      ]),
    };
  } catch {
    return { ...base, status: 'failed', rows: [], error: t.phone.unknown };
  }
}

interface Rdap {
  ldhName?: string; name?: string; country?: string; startAddress?: string; endAddress?: string; status?: string[];
  events?: { eventAction?: string; eventDate?: string }[]; nameservers?: { ldhName?: string }[]; secureDNS?: { delegationSigned?: boolean };
  entities?: { roles?: string[]; vcardArray?: [string, [string, unknown, string, unknown][]] }[];
}
const event = (r: Rdap, action: string): string | undefined => r.events?.find((e) => e.eventAction === action)?.eventDate;
/** Só o registrador ou a rede. O titular pode ser uma pessoa, então nunca é lido. */
const entity = (r: Rdap, role: string): string | undefined => {
  const name = r.entities?.find((e) => e.roles?.includes(role))?.vcardArray?.[1]?.find((f) => f[0] === 'fn')?.[3];
  return typeof name === 'string' ? name : undefined;
};

async function dns(name: string, type: 'A' | 'MX' | 'TXT'): Promise<string[]> {
  const r = await request<{ Answer?: { type: number; data: string }[] }>(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: 'application/dns-json' } }, 10_000,
  );
  const code = { A: 1, MX: 15, TXT: 16 }[type];
  return (r.Answer ?? []).filter((a) => a.type === code).map((a) => a.data.replace(/^"|"$/g, '').replace(/" "/g, ''));
}

/** Servidor oficial de cada terminação (.com, .br…), pela lista pública da IANA. Lida uma vez por sessão. */
let bootstrap: Promise<Map<string, string>> | null = null;
function rdapServers(): Promise<Map<string, string>> {
  bootstrap ??= request<{ services?: [string[], string[]][] }>('https://data.iana.org/rdap/dns.json', {}, 15_000)
    .then((r) => new Map((r.services ?? []).flatMap(([tlds, urls]) => {
      const url = urls.find((u) => u.startsWith('https://'));
      return url ? tlds.map((tld): [string, string] => [tld, url]) : [];
    })))
    .catch((e: unknown) => { bootstrap = null; throw e; });
  return bootstrap;
}

const settled = async <T>(p: Promise<T>): Promise<T | undefined> => p.catch(() => undefined);

export async function domainTool(domain: string, { t, locale }: LookupContext): Promise<ToolResult> {
  const f = t.tools.fields;
  // O RDAP aceita só o domínio registrável; em um subdomínio, tenta os níveis acima.
  const parts = domain.split('.');
  const candidates = parts.map((_, i) => parts.slice(i).join('.')).filter((d) => d.split('.').length >= 2).slice(0, 3);
  const rdap = (async () => {
    const server = (await rdapServers()).get(parts.at(-1)!);
    if (!server) return undefined;
    let error: unknown;
    for (const d of candidates) {
      const url = `${server.replace(/\/$/, '')}/domain/${encodeURIComponent(d)}`;
      try { return { name: d, url, data: await request<Rdap>(url, {}, 15_000) }; } catch (e) {
        error = e;
        if (!(e instanceof ProviderError) || ![400, 404].includes(e.status)) break;
      }
    }
    throw error;
  })();
  const [reg, a, mx, txt, dmarc, archive] = await Promise.all([
    settled(rdap), settled(dns(domain, 'A')), settled(dns(domain, 'MX')), settled(dns(domain, 'TXT')), settled(dns(`_dmarc.${domain}`, 'TXT')),
    settled(request<{ archived_snapshots?: { closest?: { url?: string; timestamp?: string } } }>(`https://archive.org/wayback/available?url=${encodeURIComponent(domain)}`, {}, 10_000)),
  ]);
  if (!reg && !a && !mx && !txt) return failed('domain', domain, 'RDAP, DNS', t.apis.reasons.NETWORK);
  const r = reg?.data ?? {};
  const snapshot = archive?.archived_snapshots?.closest;
  const rows = rowsOf([
    [f.registrar, entity(r, 'registrar')], [f.created, dateOf(event(r, 'registration'), locale)],
    [f.expires, dateOf(event(r, 'expiration'), locale)], [f.changed, dateOf(event(r, 'last changed'), locale)],
    [f.status, r.status?.slice(0, 4).join(', ')],
    [f.nameservers, r.nameservers?.map((n) => n.ldhName?.toLowerCase()).filter(Boolean).slice(0, 4).join(', ')],
    [f.addresses, a?.slice(0, 4).join(', ')], [f.mail, mx?.map((m) => m.split(' ').pop()!.replace(/\.$/, '')).slice(0, 3).join(', ')],
    ['SPF', txt && (txt.some((x) => /^v=spf1/i.test(x)) ? t.result.yes : t.result.no)],
    ['DMARC', dmarc && (dmarc.find((x) => /^v=dmarc1/i.test(x)) ?? t.result.no)],
    ['DNSSEC', r.secureDNS ? (r.secureDNS.delegationSigned ? t.result.yes : t.result.no) : undefined],
  ]);
  const sources = [
    ...(reg ? [link(`RDAP: ${reg.name}`, reg.url)] : []),
    ...(snapshot?.url ? [link(t.tools.archive, snapshot.url.replace(/^http:/, 'https:'))] : []),
  ];
  return { tool: 'domain', target: domain, status: rows.length ? 'ok' : 'empty', origin: 'RDAP, DNS, Internet Archive', rows, sources, note: t.tools.domainNote };
}

export async function ipTool(ip: string, { t }: LookupContext): Promise<ToolResult> {
  if (isPrivateIp(ip)) return { tool: 'ip', target: ip, status: 'ok', origin: t.tools.device, rows: [[t.tools.fields.network, t.tools.privateIp]], sources: [] };
  const f = t.tools.fields;
  return attempt('ip', ip, 'RDAP', t, async () => {
    // O registro das Américas encaminha sozinho ao registro da região do endereço.
    const url = `https://rdap.arin.net/registry/ip/${ip}`;
    const r = await request<Rdap>(url, {}, 15_000);
    return {
      rows: rowsOf([
        [f.network, r.name], [f.range, r.startAddress && `${r.startAddress} – ${r.endAddress}`], [f.country, r.country], [f.status, r.status?.join(', ')],
      ]),
      sources: [link(`RDAP: ${ip}`, url)], note: t.tools.ipNote,
    };
  });
}

interface Cnpj {
  razao_social?: string; nome_fantasia?: string; descricao_situacao_cadastral?: string; data_inicio_atividade?: string; cnae_fiscal_descricao?: string;
  municipio?: string; uf?: string; porte?: string; natureza_juridica?: string; capital_social?: number;
}
export const formatCnpj = (c: string): string => c.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5');

export async function cnpjTool(cnpj: string, { t, locale }: LookupContext): Promise<ToolResult> {
  const f = t.tools.fields;
  return attempt('cnpj', formatCnpj(cnpj), t.tools.cnpjOrigin, t, async () => {
    // As duas leem a mesma base aberta da Receita, com os mesmos campos.
    const r = await request<Cnpj>(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, {}, 15_000).catch((e: unknown) => {
      if (e instanceof ProviderError && e.status === 404) throw e;
      return request<Cnpj>(`https://minhareceita.org/${cnpj}`, {}, 20_000);
    });
    return {
      rows: rowsOf([
        // A razão social de MEI termina com o CPF do dono.
        [f.company, r.razao_social?.replace(/\s*\d{3}\.?\d{3}\.?\d{3}-?\d{2}\s*$/, '')], [f.tradeName, r.nome_fantasia], [f.status, r.descricao_situacao_cadastral],
        [f.opened, dateOf(r.data_inicio_atividade, locale)], [f.activity, r.cnae_fiscal_descricao], [f.legal, r.natureza_juridica], [f.companySize, r.porte],
        [f.capital, typeof r.capital_social === 'number' && r.capital_social.toLocaleString(locale, { style: 'currency', currency: 'BRL' })],
        [f.city, [r.municipio, r.uf].filter(Boolean).join(' / ')],
      ]),
      sources: [link(t.tools.cnpjOfficial, 'https://solucoes.receita.fazenda.gov.br/servicos/cnpjreva/cnpjreva_solicitacao.asp')], note: t.tools.cnpjNote,
    };
  });
}

interface Nvd {
  vulnerabilities?: { cve: {
    published?: string; vulnStatus?: string; descriptions?: { lang: string; value: string }[]; cisaExploitAdd?: string;
    metrics?: Record<string, { cvssData?: { baseScore?: number; baseSeverity?: string } }[]>; references?: { url: string }[];
  } }[];
}
export async function cveTool(id: string, { t, locale }: LookupContext): Promise<ToolResult> {
  const f = t.tools.fields;
  // As duas fontes são independentes: sem internet, a lista da CISA guardada no aparelho ainda responde.
  const [nvd, kev] = await Promise.all([
    request<Nvd>(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${id}`, {}, 30_000).then((r) => ({ cve: r.vulnerabilities?.[0]?.cve, error: undefined }), (error: unknown) => ({ cve: undefined, error })),
    kevFor(id).catch(() => undefined),
  ]);
  const { cve } = nvd;
  const k = kev?.entry;
  return attempt('cve', id, 'NVD (NIST), CISA KEV', t, async () => {
    if (nvd.error && !k) throw nvd.error;
    if (!cve && !k) return { rows: [], sources: [] };
    const score = ['cvssMetricV40', 'cvssMetricV31', 'cvssMetricV30', 'cvssMetricV2'].map((m) => cve?.metrics?.[m]?.[0]?.cvssData).find(Boolean);
    const added = k?.added ?? cve?.cisaExploitAdd;
    return {
      rows: rowsOf([
        [f.severity, score && [score.baseScore, score.baseSeverity].filter(Boolean).join(' ')], [f.published, dateOf(cve?.published, locale)],
        [f.exploited, added ? `${t.result.yes} (CISA KEV, ${dateOf(added, locale)})` : kev || cve ? t.tools.notInKev : undefined],
        [f.product, k && `${k.vendor} ${k.product}`], [f.ransomware, k?.ransomware && t.result.yes], [f.action, k?.action],
        [f.description, cve?.descriptions?.find((d) => d.lang === 'en')?.value],
      ]),
      sources: [
        ...(cve ? [link(`NVD: ${id}`, `https://nvd.nist.gov/vuln/detail/${id}`)] : []),
        ...(k ? [link('CISA KEV', `https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext=${id}`)] : []),
        ...(cve?.references ?? []).slice(0, 3).filter((x) => x.url.startsWith('https://')).map((x) => link(host(x.url), x.url)),
      ],
      ...(nvd.error ? { note: t.tools.nvdDown } : {}),
    };
  });
}

export const plain = (html: string): string => html.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export async function braveWeb(key: string, query: string, lang: 'pt' | 'en'): Promise<ToolResult['sources']> {
  const q = new URLSearchParams({ q: query, count: '6', search_lang: lang === 'pt' ? 'pt-br' : 'en', country: lang === 'pt' ? 'BR' : 'US' });
  const r = await request<{ web?: { results?: { url: string; title: string; description?: string; extra_snippets?: string[] }[] } }>(
    `https://api.search.brave.com/res/v1/web/search?${q.toString()}`, { headers: { 'X-Subscription-Token': key, Accept: 'application/json' } },
  );
  return (r.web?.results ?? []).filter((x) => /^https:\/\//.test(x.url)).map((x) =>
    link(plain(x.title).slice(0, 150), x.url, plain([x.description, ...(x.extra_snippets ?? []).slice(0, 2)].filter(Boolean).join(' ')).slice(0, 700)));
}

/** Sem chave nenhuma, a Wikipédia ainda responde. */
export async function wikipedia(query: string, lang: 'pt' | 'en'): Promise<ToolResult['sources']> {
  const q = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: query, gsrlimit: '4',
    prop: 'extracts|info', exintro: '1', explaintext: '1', exlimit: '4', exchars: '700', inprop: 'url',
  });
  const r = await request<{ query?: { pages?: Record<string, { index: number; title: string; fullurl: string; extract?: string }> } }>(`https://${lang}.wikipedia.org/w/api.php?${q.toString()}`,
    // A Wikimedia recusa o nome genérico da biblioteca de rede do Android e pede que o app se identifique.
    { headers: { 'User-Agent': 'OSINTRadarMobile/1.2 (Android; com.osintradar.mobile.independent)' } }, 15_000);
  return Object.values(r.query?.pages ?? {}).sort((a, b) => a.index - b.index).map((p) => link(p.title, p.fullurl, plain(p.extract ?? '')));
}

export const failed = (tool: ToolResult['tool'], target: string, origin: string, error: string): ToolResult => ({ tool, target, origin, status: 'failed', rows: [], sources: [], error });

export async function attempt(tool: ToolResult['tool'], target: string, origin: string, t: Dictionary, fn: () => Promise<Pick<ToolResult, 'rows' | 'sources' | 'note'>>, keyed = false): Promise<ToolResult> {
  try {
    const r = await fn();
    return { tool, target, origin, status: r.rows.length || (r.sources.length && !['cve', 'cnpj', 'ip', 'certs'].includes(tool)) ? 'ok' : 'empty', ...r };
  } catch (e) {
    const code = e instanceof ProviderError ? e.code : 'UNKNOWN';
    if (e instanceof ProviderError && e.status === 404) return { tool, target, origin, status: 'empty', rows: [], sources: [] };
    // Os textos de chave recusada não servem para serviços que não usam chave.
    return failed(tool, target, origin, code === 'QUOTA' ? t.tools.busy : !keyed && ['AUTH_INVALID', 'AUTH_FORBIDDEN'].includes(code) ? t.apis.reasons.BAD_REQUEST : t.apis.reasons[code]);
  }
}
