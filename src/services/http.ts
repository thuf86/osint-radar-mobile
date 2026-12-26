export class ApiError extends Error {
  constructor(readonly code: string, readonly status = 0) {
    super(code);
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  json?: unknown;
  form?: FormData;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export async function fetchJson<T = unknown>(url: string, o: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, o.timeoutMs ?? 20_000);
  try {
    const res = await fetch(url, {
      method: o.method ?? 'GET',
      headers: { accept: 'application/json', ...(o.json ? { 'content-type': 'application/json' } : {}), ...o.headers },
      body: o.form ?? (o.json ? JSON.stringify(o.json) : undefined),
      signal: controller.signal,
    });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      throw new ApiError(res.ok ? 'UNKNOWN' : 'NETWORK', res.status);
    }
    if (!res.ok) throw new ApiError(String((body as { code?: unknown } | null)?.code ?? 'UNKNOWN'), res.status);
    return body as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(timedOut ? 'TIMEOUT' : 'NETWORK');
  } finally {
    clearTimeout(timer);
  }
}

export const errorCode = (err: unknown): string => (err instanceof ApiError ? err.code : 'UNKNOWN');
