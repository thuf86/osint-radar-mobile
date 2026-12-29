import { request, ProviderError, tracked } from './providers.ts';
import { attempt, failed, link, rowsOf, dateOf, formatCnpj, plain, type LookupContext } from './lookups.ts';
import type { ToolResult } from './types';

/** Bases públicas brasileiras e de segurança. Só empresas, órgãos, processos por número e dados técnicos: nunca pessoas. */
export const AGENT = 'OSINTRadarMobile/1.2 (Android; com.osintradar.mobile.independent)';
const agent = { 'User-Agent': AGENT };
const pause = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms); });
/** Serviços do governo derrubam conexões com frequência; insistir um pouco costuma bastar. Recusa e cota não são repetidas. */
async function retry<T>(url: string, init: RequestInit, timeout: number): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await request<T>(url, init, timeout); } catch (e) {
      if (attempt >= 5 || !(e instanceof ProviderError) || !(e.code === 'NETWORK' || e.status >= 500)) throw e;
      await pause(600 * (attempt + 1));
    }
  }
}
/** Une as partes em frases, sem repetir o ponto que o texto original já traz. */
const sentences = (parts: (string | undefined | false)[]): string => parts.filter((x): x is string => Boolean(x)).map((x) => x.trim().replace(/[.\s]+$/, '')).filter(Boolean).join('. ');
const money = (v: number | string | null | undefined, locale: string): string | undefined =>
  (typeof v === 'number' && v > 0 ? v.toLocaleString(locale, { style: 'currency', currency: 'BRL' }) : undefined);
const missingKey = (tool: ToolResult['tool'], target: string, origin: string, note: string): ToolResult => ({ tool, target, origin, status: 'blocked', rows: [], sources: [], note, setup: true });

/** Quando o serviço não responde ao app, o site oficial ainda pode abrir no navegador com a mesma pesquisa. */
const orOpen = async (result: Promise<ToolResult>, title: string, url: string): Promise<ToolResult> => {
  const r = await result;
  return r.status === 'failed' ? { ...r, sources: [link(title, url)] } : r;
};

// ---- Portal da Transparência: empresas punidas ou impedidas
interface Sanction {
  dataInicioSancao?: string; dataFimSancao?: string; tipoSancao?: { descricaoResumida?: string }; orgaoSancionador?: { nome?: string; siglaUf?: string };
  sancionado?: { nome?: string; codigoFormatado?: string }; motivo?: string; situacaoAcordo?: string; dataInicioAcordo?: string; orgaoResponsavel?: string;
}
const TRANSPARENCY = 'https://api.portaldatransparencia.gov.br/api-de-dados';
export const transparency = (key: string, path: string): Promise<Sanction[]> => retry(`${TRANSPARENCY}/${path}`, { headers: { ...agent, 'chave-api-dados': key, Accept: 'application/json' } }, 25_000);

export async function sanctionsTool(cnpj: string, key: string | null, { t }: LookupContext): Promise<ToolResult> {
  const target = formatCnpj(cnpj);
  const origin = t.tools.sanctionsOrigin;
  if (!key) return missingKey('sanctions', target, origin, t.tools.sanctionsKey);
  const lists: [string, string][] = [
    ['CEIS', `ceis?codigoSancionado=${cnpj}&pagina=1`], ['CNEP', `cnep?codigoSancionado=${cnpj}&pagina=1`],
    ['CEPIM', `cepim?cnpjSancionado=${cnpj}&pagina=1`], [t.tools.leniency, `acordos-leniencia?cnpjSancionado=${cnpj}&pagina=1`],
  ];
  return attempt('sanctions', target, origin, t, async () => {
    const found = await tracked('transparency', undefined, () => Promise.all(lists.map(([, path]) => transparency(key, path))));
    const rows = found.flatMap((list, i) => {
      const [name] = lists[i]!;
      if (!list.length) return [[name, t.tools.notListed] as [string, string]];
      return list.slice(0, 5).map((s): [string, string] => [name, [
        s.tipoSancao?.descricaoResumida ?? s.motivo ?? s.situacaoAcordo, [s.orgaoSancionador?.nome ?? s.orgaoResponsavel, s.orgaoSancionador?.siglaUf].filter(Boolean).join(' / '),
        [s.dataInicioSancao ?? s.dataInicioAcordo, s.dataFimSancao].filter((d) => d && !/sem/i.test(d)).join(' – '),
      ].filter(Boolean).join('. ')]);
    });
    return { rows, sources: [link(t.tools.sanctionsOrigin, `https://portaldatransparencia.gov.br/sancoes/consulta?cpfCnpj=${cnpj}`)], note: t.tools.sanctionsNote };
  }, true);
}

// ---- PNCP: contratos por fornecedor e licitações por assunto
interface Pncp {
  title?: string; description?: string; item_url?: string; orgao_nome?: string; municipio_nome?: string; uf?: string; valor_global?: number | null;
  data_assinatura?: string | null; data_fim_vigencia?: string | null; fornecedor_ni?: string | null; fornecedor_tipo_pessoa?: string | null; modalidade_licitacao_nome?: string;
}
const pncp = (q: string, kind: 'contrato' | 'edital', size: number, status: string): Promise<{ items?: Pncp[]; total?: number }> =>
  retry(`https://pncp.gov.br/api/search/?${new URLSearchParams({ q, tipos_documento: kind, ordenacao: '-data', pagina: '1', tam_pagina: String(size), status }).toString()}`, { headers: agent }, 25_000);
const pncpUrl = (path = ''): string => `https://pncp.gov.br/app${path.replace(/^\/compras\//, '/editais/')}`;

export async function contractsTool(cnpj: string, { t, locale }: LookupContext): Promise<ToolResult> {
  return orOpen(attempt('contracts', formatCnpj(cnpj), 'PNCP', t, async () => {
    // A busca também devolve contratos em que o CNPJ é o órgão comprador: aqui interessam os que ele vendeu.
    const items = ((await pncp(cnpj, 'contrato', 50, 'todos')).items ?? []).filter((x) => x.fornecedor_ni === cnpj).slice(0, 6);
    return {
      rows: [],
      sources: items.map((x) => link(`${x.title ?? ''}: ${x.orgao_nome ?? ''}`.slice(0, 150), pncpUrl(x.item_url), sentences([
        plain(x.description ?? '').slice(0, 260), money(x.valor_global, locale), [dateOf(x.data_assinatura ?? undefined, locale), dateOf(x.data_fim_vigencia ?? undefined, locale)].filter(Boolean).join(' – '),
      ]))),
      note: t.tools.contractsNote,
    };
  }), t.tools.openPncp, `https://pncp.gov.br/app/contratos?q=${cnpj}&pagina=1`);
}

export async function tendersTool(query: string, { t, locale }: LookupContext): Promise<ToolResult> {
  return orOpen(attempt('contracts', query, 'PNCP', t, async () => {
    const items = (await pncp(query, 'edital', 6, 'recebendo_proposta')).items ?? [];
    return {
      rows: [],
      sources: items.map((x) => link(`${x.title ?? ''}: ${x.orgao_nome ?? ''}`.slice(0, 150), pncpUrl(x.item_url), sentences([
        plain(x.description ?? '').slice(0, 260), [x.municipio_nome, x.uf].filter(Boolean).join(' / '), x.modalidade_licitacao_nome,
        x.data_fim_vigencia ? `${t.tools.fields.deadline}: ${dateOf(x.data_fim_vigencia, locale)}` : '',
      ]))),
      note: t.tools.tendersNote,
    };
  }), t.tools.openPncp, `https://pncp.gov.br/app/editais?q=${encodeURIComponent(query)}&status=recebendo_proposta&pagina=1`);
}

// ---- Querido Diário
interface Gazettes { total_gazettes?: number; gazettes?: { date?: string; url?: string; territory_name?: string; state_code?: string; excerpts?: string[] }[] }
export async function gazetteTool(query: string, { t, locale }: LookupContext): Promise<ToolResult> {
  return orOpen(attempt('gazette', query, t.tools.gazetteOrigin, t, async () => {
    const words = query.split(/\s+/).map((w) => w.replace(/["~*+|()-]/g, ' ').trim()).filter(Boolean);
    const search = async (querystring: string): Promise<Gazettes> => {
      const q = new URLSearchParams({ querystring, excerpt_size: '300', number_of_excerpts: '1', size: '6', sort_by: 'descending_date' }).toString();
      return request<Gazettes>(`https://api.queridodiario.org.br/gazettes?${q}`, { headers: agent }, 45_000).catch((e: unknown) => {
        // O segundo endereço leva ao mesmo serviço: ajuda quando o primeiro não conecta, não quando ele está lento.
        if (e instanceof ProviderError && e.code === 'TIMEOUT') throw e;
        return request<Gazettes>(`https://queridodiario.ok.org.br/api/gazettes?${q}`, { headers: agent }, 45_000);
      });
    };
    // Um diário tem centenas de páginas: palavras próximas valem mais do que palavras soltas no mesmo documento.
    let r = await search(words.length > 1 ? `"${words.join(' ')}"~8` : words[0] ?? query);
    if (!r.total_gazettes && words.length > 1) r = await search(words.map((w) => `"${w}"`).join(' + '));
    return {
      rows: r.total_gazettes ? [[t.tools.fields.total, r.total_gazettes.toLocaleString(locale)]] : [],
      sources: (r.gazettes ?? []).filter((g) => g.url?.startsWith('https://')).map((g) => link(`${g.territory_name} / ${g.state_code}, ${dateOf(g.date, locale)}`, g.url!, plain(g.excerpts?.[0] ?? '').slice(0, 320))),
      note: t.tools.gazetteNote,
    };
  }), t.tools.openGazette, `https://queridodiario.ok.org.br/pesquisa?term=${encodeURIComponent(query)}`);
}

// ---- DataJud (CNJ): processo pelo número único
const STATES: Record<string, string> = {
  '01': 'ac', '02': 'al', '03': 'ap', '04': 'am', '05': 'ba', '06': 'ce', '07': 'dft', '08': 'es', '09': 'go', 10: 'ma', 11: 'mt', 12: 'ms', 13: 'mg', 14: 'pa',
  15: 'pb', 16: 'pr', 17: 'pe', 18: 'pi', 19: 'rj', 20: 'rn', 21: 'rs', 22: 'ro', 23: 'rr', 24: 'sc', 25: 'se', 26: 'sp', 27: 'to',
};
/** Base do DataJud que guarda o processo, pelo segmento e tribunal que fazem parte do número. */
export function courtOf(number: string): string | null {
  const segment = number[13], region = number.slice(14, 16), n = Number(region);
  if (segment === '3') return 'stj';
  if (segment === '4') return n >= 1 && n <= 6 ? `trf${n}` : null;
  if (segment === '5') return n === 0 || n === 90 ? 'tst' : n <= 24 ? `trt${n}` : null;
  if (segment === '6') return n === 0 ? 'tse' : STATES[region] ? `tre-${STATES[region]}` : null;
  if (segment === '7') return 'stm';
  if (segment === '8') return STATES[region] ? `tj${STATES[region]}` : null;
  if (segment === '9') return ({ 13: 'tjmmg', 21: 'tjmrs', 26: 'tjmsp' } as Record<string, string>)[region] ?? null;
  return null;
}
export const formatCourt = (n: string): string => n.replace(/^(\d{7})(\d{2})(\d{4})(\d)(\d{2})(\d{4})$/, '$1-$2.$3.$4.$5.$6');
interface Case {
  tribunal?: string; grau?: string; classe?: { nome?: string }; orgaoJulgador?: { nome?: string }; dataAjuizamento?: string; dataHoraUltimaAtualizacao?: string; nivelSigilo?: number;
  assuntos?: { nome?: string }[]; movimentos?: { nome?: string; dataHora?: string }[];
}
export const datajud = (key: string, court: string, body: unknown): Promise<{ hits?: { hits?: { _source: Case }[] } }> => request(`https://api-publica.datajud.cnj.jus.br/api_publica_${court}/_search`, {
  method: 'POST', headers: { ...agent, 'content-type': 'application/json', Authorization: `APIKey ${key}` }, body: JSON.stringify(body),
}, 30_000);

export async function courtTool(number: string, key: string | null, { t, locale }: LookupContext): Promise<ToolResult> {
  const f = t.tools.fields;
  const target = formatCourt(number);
  const court = courtOf(number);
  if (!key) return missingKey('court', target, 'DataJud (CNJ)', t.tools.courtKey);
  if (!court) return failed('court', target, 'DataJud (CNJ)', t.tools.courtUnknown);
  return attempt('court', target, 'DataJud (CNJ)', t, async () => {
    const r = await tracked('datajud', undefined, () => datajud(key, court, { size: 3, query: { match: { numeroProcesso: number } } }));
    const cases = (r.hits?.hits ?? []).map((h) => h._source).filter((c) => !c.nivelSigilo);
    return {
      rows: cases.flatMap((c) => {
        const started = /^(\d{4})(\d{2})(\d{2})/.exec(c.dataAjuizamento ?? '');
        const moves = [...(c.movimentos ?? [])].sort((a, b) => String(b.dataHora).localeCompare(String(a.dataHora))).slice(0, 5);
        return rowsOf([
          [f.court, [c.tribunal, c.grau].filter(Boolean).join(', ')], [f.caseClass, c.classe?.nome], [f.subjects, c.assuntos?.map((a) => a.nome).filter(Boolean).join(', ')],
          [f.judge, c.orgaoJulgador?.nome], [f.started, started ? dateOf(`${started[1]}-${started[2]}-${started[3]}`, locale) : undefined],
          [f.movements, moves.map((m) => `${dateOf(m.dataHora, locale)}: ${m.nome}`).join('\n')], [f.changed, dateOf(c.dataHoraUltimaAtualizacao, locale)],
        ]);
      }),
      sources: [], note: t.tools.courtNote,
    };
  }, true);
}

// ---- Certificados públicos de um domínio
interface Certificate { dns_names?: string[]; issuer?: { friendly_name?: string }; not_before?: string; not_after?: string }
export async function certsTool(domain: string, { t, locale }: LookupContext): Promise<ToolResult> {
  const f = t.tools.fields;
  return attempt('certs', domain, 'Cert Spotter', t, async () => {
    const q = new URLSearchParams([['domain', domain], ['include_subdomains', 'true'], ['expand', 'dns_names'], ['expand', 'issuer']]).toString();
    const list = await request<Certificate[]>(`https://api.certspotter.com/v1/issuances?${q}`, { headers: agent }, 20_000);
    const names = [...new Set(list.flatMap((c) => c.dns_names ?? []))].filter((n) => n === domain || n.endsWith(`.${domain}`)).sort();
    const last = [...list].sort((a, b) => String(b.not_before).localeCompare(String(a.not_before)))[0];
    return {
      rows: list.length ? rowsOf([
        [f.valid, list.length], [f.newest, last && [last.issuer?.friendly_name, dateOf(last.not_before, locale), dateOf(last.not_after, locale)].filter(Boolean).join(', ')],
        [f.names, names.slice(0, 40).join(', ') + (names.length > 40 ? ` (+${names.length - 40})` : '')],
      ]) : [],
      sources: [link(t.tools.certsMore, `https://crt.sh/?q=${encodeURIComponent(domain)}`)], note: t.tools.certsNote,
    };
  });
}

// ---- Have I Been Pwned
export interface Breach { Name: string; Title: string; Domain?: string; BreachDate?: string; PwnCount?: number; Description?: string; DataClasses?: string[]; IsVerified?: boolean; IsFabricated?: boolean; IsSpamList?: boolean }
const HIBP = 'https://haveibeenpwned.com/api/v3';
let all: Promise<Breach[]> | null = null;
/** A lista inteira tem menos de mil itens: serve para achar o serviço pelo nome sem dizer à API o que foi procurado. */
const allBreaches = (): Promise<Breach[]> => (all ??= request<Breach[]>(`${HIBP}/breaches`, { headers: agent }, 30_000).catch((e: unknown) => { all = null; throw e; }));
const fold = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export async function findBreaches(query: string): Promise<Breach[]> {
  const q = fold(query.trim()).replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '');
  if (q.length < 2) return [];
  const list = await allBreaches();
  const domain = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(q);
  return list.filter((b) => !b.IsFabricated && !b.IsSpamList && (domain
    ? Boolean(b.Domain) && (fold(b.Domain!) === q || q.endsWith(`.${fold(b.Domain!)}`))
    : new RegExp(`(^|[^\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}\\p{N}]|$)`, 'u').test(fold(`${b.Title} ${b.Name}`))))
    .sort((a, b) => String(b.BreachDate).localeCompare(String(a.BreachDate)));
}
export const breachLink = (b: Breach, { t, locale }: LookupContext): ToolResult['sources'][number] => link(`${b.Title}, ${dateOf(b.BreachDate, locale)}`, `https://haveibeenpwned.com/Breach/${encodeURIComponent(b.Name)}`, [
  b.PwnCount ? `${b.PwnCount.toLocaleString(locale)} ${t.breaches.accounts}` : '', b.DataClasses?.length ? `${t.breaches.exposed}: ${b.DataClasses.join(', ')}` : '', b.IsVerified === false ? t.breaches.unverified : '',
].filter(Boolean).join('. '));

export async function breachTool(query: string, c: LookupContext): Promise<ToolResult> {
  return attempt('breach', query, 'Have I Been Pwned', c.t, async () => ({ rows: [], sources: (await findBreaches(query)).slice(0, 6).map((b) => breachLink(b, c)), note: c.t.tools.breachNote }));
}

/** Quantas vezes a senha aparece em vazamentos. Só os 5 primeiros caracteres do SHA-1 saem do aparelho. */
export async function pwnedCount(sha1: string): Promise<number> {
  const hash = sha1.toUpperCase();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, { headers: { ...agent, 'Add-Padding': 'true' }, signal: controller.signal });
    if (!res.ok) throw new ProviderError(res.status, res.status === 429 ? 'QUOTA' : 'SERVER_ERROR');
    const line = (await res.text()).split(/\r?\n/).find((l) => l.startsWith(`${hash.slice(5)}:`));
    return Number(line?.split(':')[1] ?? 0);
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError(0, 'NETWORK');
  } finally {
    clearTimeout(timer);
  }
}

/** Vazamentos em que o próprio e-mail aparece. A tela exige confirmar que ele é da pessoa. */
export async function emailBreaches(email: string, key: string): Promise<Breach[]> {
  try {
    return await tracked('hibp', undefined, () => request<Breach[]>(`${HIBP}/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`, { headers: { ...agent, 'hibp-api-key': key } }, 20_000)
      // 404 aqui é a boa notícia: o e-mail não aparece em nenhum.
      .catch((e: unknown) => { if (e instanceof ProviderError && e.status === 404) return [] as Breach[]; throw e; }));
  } catch (e) {
    throw e instanceof ProviderError ? e : new ProviderError(0, 'UNKNOWN');
  }
}
