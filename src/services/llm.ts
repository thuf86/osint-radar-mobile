import { initLlama, type LlamaContext } from 'llama.rn';
import type { Turn } from './prompting';

export interface GenerateOptions {
  path: string; system: string; turns: Turn[]; contextSize: number; maxTokens: number; temperature: number; thinking: boolean;
  onLoading?: (progress: number) => void;
  onText: (raw: string, thinking: string) => void;
}
export interface GenerateResult { text: string; thinking: string; stopped: boolean; full: boolean; speed: number }

let loaded: { path: string; contextSize: number; context: LlamaContext } | null = null;
/** Carregar, gerar e liberar nunca se cruzam: a memória nativa não aceita dois ao mesmo tempo. */
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const next = queue.then(fn, fn);
  queue = next.catch(() => undefined);
  return next;
};
let cancelled = false;

async function unload(): Promise<void> {
  const old = loaded;
  loaded = null;
  await old?.context.release().catch(() => undefined);
}

async function load(path: string, contextSize: number, onLoading?: (p: number) => void): Promise<LlamaContext> {
  if (loaded?.path === path && loaded.contextSize === contextSize) return loaded.context;
  await unload();
  const context = await initLlama({
    model: path, n_ctx: contextSize, n_batch: 512, n_parallel: 1, n_gpu_layers: 0, use_mmap: true, use_mlock: false,
  }, onLoading);
  loaded = { path, contextSize, context };
  return context;
}

export function generate(o: GenerateOptions): Promise<GenerateResult> {
  cancelled = false;
  return serial(async () => {
    const context = await load(o.path, o.contextSize, o.onLoading);
    if (cancelled) return { text: '', thinking: '', stopped: true, full: false, speed: 0 };
    const r = await context.completion({
      messages: [...(o.system ? [{ role: 'system', content: o.system }] : []), ...o.turns],
      jinja: true, enable_thinking: o.thinking, reasoning_format: 'auto',
      ...(o.thinking ? { thinking_budget_tokens: Math.floor(o.maxTokens / 2) } : {}),
      n_predict: o.maxTokens, temperature: o.temperature, top_p: 0.95, top_k: 40, min_p: 0.05, penalty_repeat: 1.05,
    }, (data) => o.onText(data.content ?? data.accumulated_text ?? '', data.reasoning_content ?? ''));
    return {
      text: r.content || r.text, thinking: r.reasoning_content ?? '', stopped: r.interrupted || cancelled,
      full: r.context_full || r.stopped_limit > 0, speed: r.timings?.predicted_per_second ?? 0,
    };
  });
}

export async function stopGeneration(): Promise<void> {
  cancelled = true;
  await loaded?.context.stopCompletion().catch(() => undefined);
}

/** Devolve a memória ao aparelho. Espera a resposta em andamento terminar. */
export const releaseModel = (): Promise<void> => serial(unload);
