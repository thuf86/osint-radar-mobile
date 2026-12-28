import type { Dictionary } from '../i18n/pt';
import { detect, maskIdentifiers, type Detected } from './detect.ts';
import { braveWeb, cnpjTool, cveTool, domainTool, failed, ipTool, phoneTool, wikipedia } from './lookups.ts';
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
  image?: { read: () => Promise<string>; share: boolean };
}
export type ToolPlan =
  | { tool: 'phone' | 'domain' | 'ip' | 'cnpj' | 'cve' | 'web' | 'profile'; target: string }
  | { tool: 'privacy' | 'ocr'; target: '' };

/** O que consultar, decidido por regras e não pelo modelo: funciona igual com qualquer modelo, ou sem nenhum. */
export function plan(text: string, c: Pick<ToolContext, 'lang' | 'web' | 'onlyTools' | 'image'>): ToolPlan[] {
  const d: Detected = detect(text, c.lang);
  const out: ToolPlan[] = [
    ...(c.image ? [{ tool: 'ocr' as const, target: '' as const }] : []),
    ...d.phones.slice(0, 3).map((target) => ({ tool: 'phone' as const, target })),
    ...d.cnpjs.slice(0, 2).map((target) => ({ tool: 'cnpj' as const, target })),
    ...d.domains.slice(0, 2).map((target) => ({ tool: 'domain' as const, target })),
    ...d.ips.slice(0, 2).map((target) => ({ tool: 'ip' as const, target })),
    ...d.cves.slice(0, 2).map((target) => ({ tool: 'cve' as const, target })),
    ...d.handles.slice(0, 2).map((target) => ({ tool: 'profile' as const, target })),
  ];
  const found = out.some((x) => x.tool !== 'ocr');
  const personal = d.emails.length > 0 || d.cpfs > 0;
  const query = (d.search ?? text).trim();
  const wanted = d.search !== null || c.web || (c.onlyTools && !found && !personal && !c.image);
  if (wanted && query.length >= 2) {
    // Telefone, CPF e e-mail nunca viram busca. Um pedido que só repete o alvo já consultado também não.
    if (maskIdentifiers(query, c.lang) !== query) out.push({ tool: 'privacy', target: '' });
    else if (!onlyTargets(query, d)) out.push({ tool: 'web', target: query.slice(0, 300) });
  }
  if (personal && !out.some((x) => x.tool === 'privacy')) out.push({ tool: 'privacy', target: '' });
  return out;
}

function onlyTargets(query: string, d: Detected): boolean {
  let rest = query.toLowerCase().replace(/^https?:\/\/(www\.)?/, '');
  for (const x of [...d.domains, ...d.ips, ...d.cves, ...d.handles.map((h) => `@${h}`)]) rest = rest.split(x.toLowerCase()).join(' ');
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
  const slots: (ToolResult | undefined)[] = [];
  const list = steps.filter((s) => !(engineSearch && s.tool === 'web'));
  await Promise.all(list.map(async (s, i) => {
    slots[i] = await run(s, c);
    onResult(slots.filter((x): x is ToolResult => x !== undefined));
  }));
  return { tools: slots as ToolResult[], engineSearch };
}
