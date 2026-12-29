import type { Dictionary } from '../i18n/pt';
import { detect, maskIdentifiers, type Detected } from './detect.ts';
import { braveWeb, cnpjTool, cveTool, domainTool, failed, ipTool, phoneTool, wikipedia } from './lookups.ts';
import { breachTool, certsTool, contractsTool, courtTool, gazetteTool, sanctionsTool, tendersTool } from './public-data.ts';
import { ProviderError, tracked } from './providers.ts';
import type { ToolResult } from './types';

export interface ToolContext {
  t: Dictionary; lang: 'pt' | 'en'; locale: string;
  /** A pessoa deixou a busca na web ligada. */
  web: boolean;
  /** Sem modelo em uso, toda pergunta vira busca. */
  onlyTools: boolean;
  /** O Gemini faz a própria busca no Google; aqui não se busca de novo. */
  engineSearches: boolean;
  braveKey: string | null;
  transparencyKey: string | null;
  datajudKey: string | null;
  /** Bases adicionadas pela pessoa e ligadas no chat. */
  bases: { names: string[]; search: (query: string) => Promise<ToolResult[]> } | null;
  image?: { read: () => Promise<string>; share: boolean };
}
export type ToolPlan =
  | { tool: 'phone' | 'domain' | 'ip' | 'cnpj' | 'cve' | 'web' | 'profile' | 'sanctions' | 'contracts' | 'tenders' | 'gazette' | 'court' | 'certs' | 'breach' | 'base'; target: string }
  | { tool: 'privacy' | 'ocr'; target: '' };

const TENDER = /\b(?:licita(?:c|ç)(?:a|ã)o|licita(?:c|ç)(?:o|õ)es|edital|editais|preg(?:a|ã)o|preg(?:o|õ)es|tenders?)\b/giu;
const GAZETTE = /\b(?:di(?:a|á)rios?\s+ofici(?:al|ais)(?:\s+d[aeo]s?\s+munic(?:i|í)pios?)?|official\s+gazettes?)\b/giu;
const LEAK = /\b(?:vazamentos?|vaz(?:ou|aram|ad[ao]s?)|breach(?:es|ed)?|(?:data\s+)?leaks?)\b/giu;
const FILLER = /(?<![\p{L}\p{N}])(?:a|as|o|os|um|uma|de|do|da|dos|das|em|no|na|nos|nas|sobre|com|para|por|que|qual|quais|houve|teve|tem|já|ja|foi|algum|empresa|há|ha|existe|existem|alguma?|abert[ao]s?|recentes?|dados|mostre|liste|quero|ver|veja|me|e|the|of|in|on|for|about|any|open|show|list|data|was|there|is|are|has|had)(?![\p{L}\p{N}])/giu;
/** O assunto que sobra depois de tirar a expressão que indicou a base e as palavras de ligação. */
const topicOf = (query: string, intent: RegExp): string => query.replace(intent, ' ').replace(FILLER, ' ').replace(/[?!:;,"“”]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
const mentions = (text: string, re: RegExp): boolean => new RegExp(re.source, 'iu').test(text);

/** O que consultar, decidido por regras e não pelo modelo: funciona igual com qualquer modelo, ou sem nenhum. */
export function plan(text: string, c: Pick<ToolContext, 'lang' | 'web' | 'onlyTools' | 'image'> & { bases?: { names: string[] } | null }): ToolPlan[] {
  const d: Detected = detect(text, c.lang);
  const out: ToolPlan[] = [
    ...(c.image ? [{ tool: 'ocr' as const, target: '' as const }] : []),
    ...d.phones.slice(0, 3).map((target) => ({ tool: 'phone' as const, target })),
    ...d.cnpjs.slice(0, 2).flatMap((target) => [{ tool: 'cnpj' as const, target }, { tool: 'sanctions' as const, target }, { tool: 'contracts' as const, target }]),
    ...d.courts.slice(0, 2).map((target) => ({ tool: 'court' as const, target })),
    ...d.domains.slice(0, 2).flatMap((target) => [{ tool: 'domain' as const, target }, { tool: 'certs' as const, target }, { tool: 'breach' as const, target }]),
    ...d.ips.slice(0, 2).map((target) => ({ tool: 'ip' as const, target })),
    ...d.cves.slice(0, 2).map((target) => ({ tool: 'cve' as const, target })),
    ...d.handles.slice(0, 2).map((target) => ({ tool: 'profile' as const, target })),
  ];
  const found = out.some((x) => x.tool !== 'ocr');
  const personal = d.emails.length > 0 || d.cpfs > 0;
  const query = (d.search ?? text).trim();
  const hidden = maskIdentifiers(query, c.lang) !== query;
  // Pedidos que citam licitação, diário oficial ou vazamento vão à base certa em vez da busca geral.
  const topics: ToolPlan[] = hidden ? [] : ([['tenders', TENDER], ['gazette', GAZETTE], ['breach', LEAK]] as const)
    .filter(([tool, re]) => mentions(query, re) && !(tool === 'tenders' && d.cnpjs.length) && !(tool === 'breach' && d.domains.length))
    .map(([tool, re]) => ({ tool, target: topicOf(query, re) })).filter((x) => x.target.length >= 2);
  out.push(...topics);
  const wanted = (d.search !== null && !topics.length) || c.web || (c.onlyTools && !found && !topics.length && !personal && !c.image);
  if (wanted && query.length >= 2) {
    // Telefone, CPF e e-mail nunca viram busca. Um pedido que só repete o alvo já consultado também não.
    if (hidden) out.push({ tool: 'privacy', target: '' });
    else if (!onlyTargets(query, d)) out.push({ tool: 'web', target: query.slice(0, 300) });
  }
  // As bases da pessoa entram quando ela pede uma pesquisa, cita um alvo ou chama a base pelo nome.
  const named = c.bases?.names.some((n) => text.toLowerCase().includes(n.toLowerCase())) || /\b(?:minhas?|nas?)\s+bases?\b|\bmy databases?\b/i.test(text);
  if (c.bases?.names.length && !hidden && (found || wanted || topics.length || named)) out.push({ tool: 'base', target: query.slice(0, 300) });
  if (personal && !out.some((x) => x.tool === 'privacy')) out.push({ tool: 'privacy', target: '' });
  return out;
}

function onlyTargets(query: string, d: Detected): boolean {
  let rest = query.toLowerCase().replace(/^https?:\/\/(www\.)?/, '');
  for (const x of [...d.domains, ...d.ips, ...d.cves, ...d.courts, ...d.handles.map((h) => `@${h}`)]) rest = rest.split(x.toLowerCase()).join(' ');
  if (d.cnpjs.length) rest = rest.replace(/[a-z0-9]{2}\.?[a-z0-9]{3}\.?[a-z0-9]{3}\/?[a-z0-9]{4}-?\d{2}/g, ' ');
  return rest.replace(/\b(cnpj|dom[ií]nio|domain|site|ip|cve|perfil|profile|empresa|company|o|a|the|do|da|de|of)\b/g, ' ').replace(/[^\p{L}\p{N}]/gu, '').length < 3;
}

async function web(query: string, c: ToolContext): Promise<ToolResult> {
  const note = c.t.tools.webNote;
  let reason: string | undefined;
  if (c.braveKey) {
    try {
      const sources = await tracked('brave', undefined, () => braveWeb(c.braveKey!, query, c.lang));
      return { tool: 'web', target: query, origin: 'Brave Search', status: sources.length ? 'ok' : 'empty', rows: [], sources, note };
    } catch (e) {
      reason = `Brave: ${c.t.apis.reasons[e instanceof ProviderError ? e.code : 'UNKNOWN']}`;
    }
  }
  try {
    const sources = await wikipedia(query, c.lang);
    return { tool: 'web', target: query, origin: c.t.tools.wikipedia, status: sources.length ? 'ok' : 'empty', rows: [], sources, note: reason ?? c.t.tools.wikipediaNote };
  } catch (e) {
    return failed('web', query, c.t.tools.wikipedia, [reason, `${c.t.tools.wikipedia}: ${c.t.apis.reasons[e instanceof ProviderError ? e.code : 'UNKNOWN']}`].filter(Boolean).join(' '));
  }
}

async function run(p: ToolPlan, c: ToolContext): Promise<ToolResult> {
  const { t } = c;
  if (p.tool === 'phone') return phoneTool(p.target, c);
  if (p.tool === 'cnpj') return cnpjTool(p.target, c);
  if (p.tool === 'sanctions') return sanctionsTool(p.target, c.transparencyKey, c);
  if (p.tool === 'contracts') return contractsTool(p.target, c);
  if (p.tool === 'tenders') return tendersTool(p.target, c);
  if (p.tool === 'gazette') return gazetteTool(p.target, c);
  if (p.tool === 'court') return courtTool(p.target, c.datajudKey, c);
  if (p.tool === 'certs') return certsTool(p.target, c);
  if (p.tool === 'breach') return breachTool(p.target, c);
  if (p.tool === 'base') return failed('base', p.target, t.tools.device, t.tools.baseFailed);
  if (p.tool === 'domain') return domainTool(p.target, c);
  if (p.tool === 'ip') return ipTool(p.target, c);
  if (p.tool === 'cve') return cveTool(p.target, c);
  if (p.tool === 'web') return web(p.target, c);
  if (p.tool === 'profile') return { tool: 'profile', target: `@${p.target}`, origin: t.tools.device, status: 'blocked', rows: [], sources: [], note: t.tools.profileNote };
  if (p.tool === 'privacy') return { tool: 'privacy', target: '', origin: t.tools.device, status: 'blocked', rows: [], sources: [], note: t.tools.privacyNote };
  const local = !c.image!.share;
  try {
    const text = (await c.image!.read()).trim().slice(0, 12_000);
    return { tool: 'ocr', target: '', origin: t.tools.device, status: text ? 'ok' : 'empty', rows: text ? [[t.result.text, text]] : [], sources: [], local };
  } catch {
    return { ...failed('ocr', '', t.tools.device, t.stepReason.LOCAL_OCR_FAILED), local };
  }
}

/** Devolve os resultados na ordem do pedido e avisa a cada um que chega. */
export async function runTools(text: string, c: ToolContext, onResult: (done: ToolResult[]) => void): Promise<{ tools: ToolResult[]; engineSearch: boolean }> {
  const steps = plan(text, c);
  // Com o Gemini e sem chave da Brave, a busca acontece dentro da própria resposta.
  const engineSearch = c.engineSearches && !c.braveKey && steps.some((s) => s.tool === 'web');
  const slots: (ToolResult[] | undefined)[] = [];
  const list = steps.filter((s) => !(engineSearch && s.tool === 'web'));
  await Promise.all(list.map(async (s, i) => {
    slots[i] = (s.tool === 'base' ? await c.bases!.search(s.target).catch(() => run(s, c).then((x) => [x])) : [await run(s, c)]).filter(useful);
    onResult(slots.flatMap((x) => x ?? []));
  }));
  return { tools: slots.flatMap((x) => x ?? []), engineSearch };
}

/** Em um domínio ou CNPJ, as consultas extras só aparecem quando trazem algo, para não encher a tela de "nada encontrado". */
const useful = (r: ToolResult): boolean => r.status === 'ok' || r.status === 'blocked' || !(['certs', 'breach'].includes(r.tool) && /^[\w.-]+\.[a-z]{2,}$/i.test(r.target));
