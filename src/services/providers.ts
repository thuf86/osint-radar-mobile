import type { ApiState, Source } from './types';

export type Provider = 'gemini' | 'search' | 'vision' | 'brave' | 'transparency' | 'datajud' | 'hibp';
export type ProviderCode =
  | 'AUTH_INVALID' | 'AUTH_FORBIDDEN' | 'MODEL_NOT_FOUND' | 'QUOTA' | 'UNAVAILABLE' | 'SERVER_ERROR' | 'BAD_REQUEST'
  | 'TIMEOUT' | 'NETWORK' | 'EMPTY_RESPONSE' | 'NO_GROUNDING' | 'VISION_ERROR' | 'INVALID_MODEL' | 'UNKNOWN';
export interface ProviderState { state: ApiState; reason?: ProviderCode; model?: string; retryAt?: string }

/** Situação de cada API nesta sessão. Só muda depois de uma chamada real. */
export const states: Partial<Record<Provider, ProviderState>> = {};

export class ProviderError extends Error {
  readonly status: number;
  readonly code: ProviderCode;
  readonly retryAfterMs: number;
  constructor(status: number, code: ProviderCode, retryAfterMs = 0) {
    super(code);
    this.status = status;
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

const COOLDOWN_MS = 5 * 60_000;
const MAX_COOLDOWN_MS = 60 * 60_000;

/** O Google responde 400 e a Brave 422 para chave inválida; só o corpo da resposta diferencia de um pedido malformado. */
export function codeFor(status: number, body: string): ProviderCode {
  if (status === 401 || /API_KEY_INVALID|SUBSCRIPTION_TOKEN_INVALID/.test(body)) return 'AUTH_INVALID';
  if (status === 403) return 'AUTH_FORBIDDEN';
  if (status === 404) return 'MODEL_NOT_FOUND';
  if (status === 429) return 'QUOTA';
  if (status === 503) return 'UNAVAILABLE';
  return status >= 500 ? 'SERVER_ERROR' : 'BAD_REQUEST';
}

export function retryAfter(header: string | null, body: string): number {
  const seconds = Number(header ?? /"retryDelay"\s*:\s*"(\d+)(?:\.\d+)?s"/.exec(body)?.[1]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 0;
}

export async function request<T>(url: string, init: RequestInit, timeoutMs = 30_000): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new ProviderError(res.status, codeFor(res.status, body), retryAfter(res.headers.get('retry-after'), body));
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError(0, timedOut ? 'TIMEOUT' : 'NETWORK');
  } finally {
    clearTimeout(timer);
  }
}

/** Registra o resultado real da chamada e, depois de um 429, não chama de novo antes do prazo. */
export async function tracked<T>(name: Provider, model: string | undefined, fn: (used: (model: string) => void) => Promise<T>): Promise<T> {
  const old = states[name];
  if (old?.retryAt && Date.parse(old.retryAt) > Date.now()) throw new ProviderError(429, 'QUOTA');
  let current = model;
  try {
    const value = await fn((m) => { current = m; });
    states[name] = { state: 'operational', model: current };
    return value;
  } catch (e) {
    const reason: ProviderCode = e instanceof ProviderError ? e.code : 'UNKNOWN';
    states[name] = { state: 'degraded', reason, model: current };
    if (e instanceof ProviderError && reason === 'QUOTA') {
      const wait = Math.min(Math.max(e.retryAfterMs, COOLDOWN_MS), MAX_COOLDOWN_MS);
      states[name]!.retryAt = new Date(Date.now() + wait).toISOString();
    }
    throw e;
  }
}

export const DEFAULT_MODEL = 'gemini-2.5-flash';
export const DEFAULT_FALLBACK = 'gemini-3.5-flash-lite';
/** Sugestões da tela de ajustes; qualquer outro nome gemini-* pode ser digitado. */
export const SUGGESTED_MODELS = [DEFAULT_MODEL, DEFAULT_FALLBACK, 'gemini-3.8-flash'];

export function modelName(value: string): string {
  if (!/^gemini-[a-z0-9.-]{1,70}$/.test(value)) throw new ProviderError(0, 'INVALID_MODEL');
  return value;
}

interface GeminiResponse {
  modelVersion?: string;
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    groundingMetadata?: {
      groundingChunks?: { web?: { uri?: string; title?: string } }[];
      searchEntryPoint?: { renderedContent?: string };
    };
  }[];
}
export interface GeminiResult { text: string; model: string; grounded: boolean; links: { url: string; title: string }[]; suggestionsHtml?: string }

export async function gemini(key: string, model: string, prompt: string, grounding = false): Promise<GeminiResult> {
  const r = await request<GeminiResponse>(`https://generativelanguage.googleapis.com/v1beta/models/${modelName(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      // O raciocínio interno conta neste limite: com pouco espaço a resposta volta vazia.
      generationConfig: { maxOutputTokens: 4096 },
      ...(grounding ? { tools: [{ googleSearch: {} }] } : {}),
    }),
  }, 60_000);
  const c = r.candidates?.[0];
  const text = c?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
  if (!text) throw new ProviderError(0, 'EMPTY_RESPONSE');
  const chunks = c?.groundingMetadata?.groundingChunks ?? [];
  return {
    text,
    model: r.modelVersion ?? model,
    grounded: chunks.length > 0,
    links: chunks.flatMap(({ web }) => (web?.uri ? [{ url: web.uri, title: web.title ?? '' }] : [])),
    suggestionsHtml: c?.groundingMetadata?.searchEntryPoint?.renderedContent,
  };
}

/** Tenta o modelo reserva uma única vez, e só quando o principal não existe (404) ou está fora do ar (503). Nunca após 429. */
export async function withFallback<T extends { model: string }>(primary: string, fallback: string, used: (m: string) => void, call: (model: string) => Promise<T>): Promise<T> {
  const run = async (model: string) => {
    used(model);
    const result = await call(model);
    used(result.model);
    return result;
  };
  try {
    return await run(primary);
  } catch (e) {
    if (e instanceof ProviderError && (e.status === 503 || e.status === 404) && primary !== fallback) return run(fallback);
    throw e;
  }
}

export const summarize = (key: string, primary: string, fallback: string, prompt: string): Promise<GeminiResult> =>
  tracked('gemini', primary, (used) => withFallback(primary, fallback, used, (m) => gemini(key, m, prompt)));

interface VisionResponse {
  responses?: { error?: { code?: number }; fullTextAnnotation?: { text?: string }; textAnnotations?: { description?: string }[] }[];
}
export async function vision(key: string, base64: string): Promise<string> {
  return tracked('vision', undefined, async () => {
    const r = await request<VisionResponse>('https://vision.googleapis.com/v1/images:annotate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ requests: [{ image: { content: base64 }, features: [{ type: 'TEXT_DETECTION' }] }] }),
    }, 60_000);
    const result = r.responses?.[0];
    // Erros por imagem chegam com HTTP 200 e código gRPC: 7 sem permissão, 8 cota, 14 indisponível.
    const code = result?.error?.code;
    if (code === 7) throw new ProviderError(403, 'AUTH_FORBIDDEN');
    if (code === 8) throw new ProviderError(429, 'QUOTA');
    if (code === 14) throw new ProviderError(503, 'UNAVAILABLE');
    if (!result || result.error) throw new ProviderError(0, 'VISION_ERROR');
    return result.fullTextAnnotation?.text ?? result.textAnnotations?.[0]?.description ?? '';
  });
}

export const catalog = {
  docker: { title: 'Docker — documentação oficial', url: 'https://docs.docker.com/', domain: 'docs.docker.com' },
  owasp: { title: 'OWASP — projetos e referências', url: 'https://owasp.org/', domain: 'owasp.org' },
  nist: { title: 'NIST — Computer Security Resource Center', url: 'https://csrc.nist.gov/', domain: 'csrc.nist.gov' },
  github: { title: 'GitHub — documentação oficial', url: 'https://docs.github.com/', domain: 'docs.github.com' },
} satisfies Record<string, Source>;
export type ReferenceTopic = keyof typeof catalog;
export interface References { provider: 'google' | 'brave' | 'catalog'; sources: Source[]; suggestionsHtml?: string }

const GROUNDING_REDIRECT = 'vertexaisearch.cloud.google.com';

/**
 * Aceita só HTTPS no domínio oficial do tema. O Google entrega links próprios de redirecionamento e
 * informa o site de destino no título ("docker.com"), então nesses casos vale o título.
 */
export function officialLinks(items: { url: string; title: string }[], topic: ReferenceTopic): Source[] {
  const official = catalog[topic].domain;
  const seen = new Set<string>();
  return items.flatMap((item) => {
    let u: URL;
    try { u = new URL(item.url); } catch { return []; }
    if (u.protocol !== 'https:' || u.username || u.password || seen.has(u.href)) return [];
    const title = String(item.title ?? '').trim();
    if (u.hostname === GROUNDING_REDIRECT) {
      const site = title.toLowerCase();
      const matches = site === official || (site.includes('.') && official.endsWith(`.${site}`));
      if (!matches || !u.pathname.startsWith('/grounding-api-redirect/')) return [];
    } else if (u.hostname !== official) return [];
    seen.add(u.href);
    return [{ url: u.href, title: title.slice(0, 150) || official, domain: u.hostname === GROUNDING_REDIRECT ? title.toLowerCase() : u.hostname }];
  }).slice(0, 5);
}

export async function braveReferences(key: string, topic: ReferenceTopic): Promise<Source[]> {
  return tracked('brave', undefined, async () => {
    const query = encodeURIComponent(`${topic} official documentation site:${catalog[topic].domain}`);
    const r = await request<{ web?: { results?: { url: string; title: string }[] } }>(
      `https://api.search.brave.com/res/v1/web/search?q=${query}&count=5`,
      { headers: { 'X-Subscription-Token': key, Accept: 'application/json' } },
    );
    return officialLinks(r.web?.results ?? [], topic);
  });
}

export async function googleReferences(key: string, primary: string, fallback: string, topic: ReferenceTopic): Promise<{ sources: Source[]; suggestionsHtml?: string }> {
  return tracked('search', primary, async (used) => {
    const prompt = `Search for the official documentation of ${topic} on ${catalog[topic].domain}. Use official sources only.`;
    const r = await withFallback(primary, fallback, used, (m) => gemini(key, m, prompt, true));
    if (!r.grounded) throw new ProviderError(0, 'NO_GROUNDING');
    return { sources: officialLinks(r.links, topic), suggestionsHtml: r.suggestionsHtml };
  });
}
