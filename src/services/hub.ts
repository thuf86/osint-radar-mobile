import { ARCHITECTURES } from './architectures.ts';
import { ProviderError, request } from './providers.ts';

const HUB = 'https://huggingface.co';

export interface HubModel { repo: string; downloads: number; uncensored: boolean; gated: boolean; architecture?: string }
export interface ModelFile { repo: string; path: string; quant: string; size: number; sha256?: string }
export interface CatalogEntry { repo: string; name: string; uncensored: boolean; approxSize: number }

/** Pontos de partida. A lista completa vem da busca; tamanhos e arquivos são lidos do Hugging Face na hora. */
export const CATALOG: CatalogEntry[] = [
  { repo: 'unsloth/Qwen3.5-0.8B-GGUF', name: 'Qwen 3.5 0.8B', uncensored: false, approxSize: 0.53e9 },
  { repo: 'unsloth/Qwen3.5-2B-GGUF', name: 'Qwen 3.5 2B', uncensored: false, approxSize: 1.28e9 },
  { repo: 'unsloth/Qwen3.5-4B-GGUF', name: 'Qwen 3.5 4B', uncensored: false, approxSize: 2.74e9 },
  { repo: 'mradermacher/Huihui-Qwen3.5-0.8B-abliterated-GGUF', name: 'Qwen 3.5 0.8B Huihui', uncensored: true, approxSize: 0.6e9 },
  { repo: 'mradermacher/Huihui-Qwen3.5-2B-abliterated-GGUF', name: 'Qwen 3.5 2B Huihui', uncensored: true, approxSize: 1.27e9 },
  { repo: 'mradermacher/Huihui-Qwen3.5-4B-abliterated-GGUF', name: 'Qwen 3.5 4B Huihui', uncensored: true, approxSize: 2.71e9 },
  { repo: 'mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF', name: 'Qwen 3.5 9B Huihui', uncensored: true, approxSize: 5.7e9 },
];

const isUncensored = (text: string): boolean => /uncensored|abliterat|heretic|unfiltered/i.test(text);

export const validRepo = (repo: string): boolean => /^[A-Za-z0-9][\w.-]{0,95}\/[A-Za-z0-9][\w.-]{0,95}$/.test(repo) && !repo.includes('..');

/** Aceita "dono/modelo" ou o endereço da página no Hugging Face. */
export function repoFrom(text: string): string | null {
  const clean = text.trim().replace(/^https?:\/\/(?:www\.)?huggingface\.co\//i, '').split(/[?#]/)[0]!.split('/').slice(0, 2).join('/');
  return validRepo(clean) ? clean : null;
}

interface ApiModel { id: string; downloads?: number; tags?: string[]; gated?: boolean | string; gguf?: { architecture?: string } }

export async function searchModels(query: string): Promise<HubModel[]> {
  const q = new URLSearchParams({ search: query.trim(), filter: 'gguf', sort: 'downloads', direction: '-1', limit: '40' });
  for (const field of ['downloads', 'tags', 'gated', 'gguf']) q.append('expand[]', field);
  const list = await request<ApiModel[]>(`${HUB}/api/models?${q.toString()}`, {});
  return list.filter((m) => validRepo(m.id)).map((m) => ({
    repo: m.id, downloads: m.downloads ?? 0, gated: Boolean(m.gated), architecture: m.gguf?.architecture,
    uncensored: isUncensored(`${m.id} ${(m.tags ?? []).join(' ')}`),
  }));
}

export async function modelInfo(repo: string): Promise<{ gated: boolean; architecture?: string; uncensored: boolean }> {
  if (!validRepo(repo)) throw new ProviderError(0, 'BAD_REQUEST');
  const m = await request<ApiModel>(`${HUB}/api/models/${repo}`, {});
  return { gated: Boolean(m.gated), architecture: m.gguf?.architecture, uncensored: isUncensored(`${m.id} ${(m.tags ?? []).join(' ')}`) };
}

const QUANT = /(?:^|[-_.])((?:UD-)?(?:I?Q\d(?:_[A-Z0-9]+)*|BF16|F16|F32|FP16|TQ\d_\d))(?=[-_.]|$)/i;
export const quantOf = (path: string): string => QUANT.exec(path.split('/').pop()!.replace(/\.gguf$/i, ''))?.[1]?.toUpperCase() ?? 'GGUF';

interface TreeItem { type: string; path: string; size: number; lfs?: { oid?: string; size?: number } }

/** Só arquivos completos de modelo: ficam de fora visão (mmproj), calibragem (imatrix), rascunho (mtp) e modelos divididos. */
export function usableFiles(repo: string, tree: TreeItem[]): ModelFile[] {
  return tree
    .filter((f) => f.type === 'file' && /\.gguf$/i.test(f.path) && !/mmproj|imatrix|(^|[-_./])mtp([-_./]|$)|-\d{5}-of-\d{5}/i.test(f.path))
    .map((f) => ({
      repo, path: f.path, quant: quantOf(f.path), size: f.lfs?.size ?? f.size,
      sha256: /^[a-f0-9]{64}$/i.test(f.lfs?.oid ?? '') ? f.lfs!.oid : undefined,
    }))
    .sort((a, b) => a.size - b.size);
}

export async function listFiles(repo: string): Promise<ModelFile[]> {
  if (!validRepo(repo)) throw new ProviderError(0, 'BAD_REQUEST');
  return usableFiles(repo, await request<TreeItem[]>(`${HUB}/api/models/${repo}/tree/main?recursive=true`, {}));
}

export const downloadUrl = (f: ModelFile): string => `${HUB}/${f.repo}/resolve/main/${f.path.split('/').map(encodeURIComponent).join('/')}`;

/** O dono entra no nome: repositórios diferentes costumam ter arquivos com nomes iguais. */
export const localName = (f: Pick<ModelFile, 'repo' | 'path'>): string =>
  `${f.repo.split('/')[0]}__${f.path.split('/').pop()!}`.replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[^A-Za-z0-9]+/, '').replace(/\.gguf$/i, '').slice(0, 170) + '.gguf';

export type Fit = 'good' | 'tight' | 'memory' | 'storage' | 'format';
export interface DeviceLimits { memory: number; free: number }

/** Memória que o modelo ocupa em uso: o arquivo, o contexto da conversa e o próprio aplicativo. */
export const memoryNeeded = (size: number): number => size * 1.12 + 0.55e9;
const FREE_MARGIN = 1e9;

/** Diz, antes de baixar, se o aparelho aguenta. O Android e os outros apps ocupam de 40% a 50% da memória. */
export function fitFor(size: number, limits: DeviceLimits, options: { architecture?: string; installed?: boolean } = {}): Fit {
  if (options.architecture && !ARCHITECTURES.has(options.architecture)) return 'format';
  const share = memoryNeeded(size) / limits.memory;
  if (share > 0.68) return 'memory';
  if (!options.installed && size + FREE_MARGIN > limits.free) return 'storage';
  // Acima de uns 3,5 GB a memória pode até sobrar, mas o processador do celular demora a responder.
  return share <= 0.45 && size <= 3.5e9 ? 'good' : 'tight';
}
export const canInstall = (fit: Fit): boolean => fit === 'good' || fit === 'tight';

const PREFERENCE = ['Q4_K_M', 'Q4_K_S', 'IQ4_XS', 'Q4_0', 'Q5_K_M', 'Q3_K_M', 'Q8_0'];
/** A versão equilibrada primeiro; se não couber, a maior que couber. */
export function recommend(files: ModelFile[], limits: DeviceLimits, architecture?: string): ModelFile | undefined {
  const ok = files.filter((f) => canInstall(fitFor(f.size, limits, { architecture })));
  for (const q of PREFERENCE) {
    const hit = ok.find((f) => f.quant === q);
    if (hit) return hit;
  }
  return ok.at(-1);
}

export function formatSize(bytes: number, locale: string): string {
  const gb = bytes / 1e9;
  return gb >= 1 ? `${gb.toLocaleString(locale, { maximumFractionDigits: 1 })} GB` : `${Math.round(bytes / 1e6)} MB`;
}
