import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { TERMS_VERSION } from '@/i18n/legal';
import { useSettings } from '@/store/settings';
import { localReport, phoneMetadata } from './local';
import { localOCR } from './ocr';
import {
  braveReferences, catalog, googleReferences, ProviderError, states, summarize, tracked, vision,
  type Provider, type ProviderState, type ReferenceTopic, type References,
} from './providers';
import { datajud, emailBreaches, transparency } from './public-data';
import { secure } from './secure';
import { TEST_IMAGE } from './test-image';
import { PURPOSES, type AnalysisResult, type Depth, type Purpose, type Source, type Step } from './types';

export type { ReferenceTopic } from './providers';
export const PROVIDERS: Provider[] = ['gemini', 'search', 'vision', 'brave', 'transparency', 'datajud', 'hibp'];
export const keyFor = { gemini: 'geminiKey', search: 'geminiKey', vision: 'visionKey', brave: 'braveKey', transparency: 'transparencyKey', datajud: 'datajudKey', hibp: 'hibpKey' } as const;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export async function getStatus() {
  const entries = await Promise.all(PROVIDERS.map(async (name): Promise<[Provider, ProviderState]> =>
    [name, (await secure.get(keyFor[name])) ? states[name] ?? { state: 'untested' } : { state: 'not_configured' }]));
  return { count: useSettings.getState().analysisCount, apis: Object.fromEntries(entries) as Record<Provider, ProviderState> };
}

/** Faz uma chamada real com dados sintéticos. */
export async function testProvider(name: Provider): Promise<void> {
  const key = await secure.get(keyFor[name]);
  if (!key) throw new Error('MISSING_KEY');
  const { fastModel, fallbackModel } = useSettings.getState();
  if (name === 'gemini') await summarize(key, fastModel, fallbackModel, 'Reply only: OK');
  if (name === 'search') await googleReferences(key, fastModel, fallbackModel, 'docker');
  if (name === 'brave') await braveReferences(key, 'docker');
  if (name === 'vision') await vision(key, TEST_IMAGE);
  if (name === 'transparency') await tracked(name, undefined, () => transparency(key, 'ceis?codigoSancionado=00000000000191&pagina=1'));
  if (name === 'datajud') await tracked(name, undefined, () => datajud(key, 'tst', { size: 0 }));
  // Endereço de teste do próprio serviço.
  if (name === 'hibp') await emailBreaches('account-exists@hibp-integration-tests.com', key);
}

/** Google, depois Brave, depois o catálogo do próprio app. A tela informa qual deles respondeu. */
export async function getReferences(topic: ReferenceTopic): Promise<References> {
  const { fastModel, fallbackModel } = useSettings.getState();
  const google = await secure.get('geminiKey');
  if (google) {
    try {
      const r = await googleReferences(google, fastModel, fallbackModel, topic);
      if (r.sources.length) return { provider: 'google', ...r };
    } catch { /* a falha fica registrada na situação da API */ }
  }
  const brave = await secure.get('braveKey');
  if (brave) {
    try {
      const sources = await braveReferences(brave, topic);
      if (sources.length) return { provider: 'brave', sources };
    } catch { /* idem */ }
  }
  return { provider: 'catalog', sources: [catalog[topic]] };
}

export type AnalysisInput =
  | { kind: 'phone'; phone: string }
  | { kind: 'username'; username: string; authorized: boolean }
  | { kind: 'image'; uri: string; cloud: boolean };
export interface AnalysisOptions { purposes: Purpose[]; depth: Depth; ai: boolean }

async function cloudOCR(uri: string): Promise<string> {
  const key = await secure.get('visionKey');
  if (!key) throw new Error('MISSING_KEY');
  const file = new File(uri);
  if (file.size > MAX_IMAGE_BYTES) throw new Error('IMAGE_TOO_LARGE');
  return vision(key, await file.base64());
}

async function readImage(uri: string, cloud: boolean, steps: Step[]): Promise<string> {
  if (cloud) {
    try {
      const text = await cloudOCR(uri);
      steps.push({ name: 'vision', status: 'ok', reason: 'CLOUD_OCR' });
      return text;
    } catch { /* continua no aparelho */ }
  }
  try {
    const text = await localOCR(uri);
    steps.push({ name: 'vision', status: 'ok', reason: cloud ? 'CLOUD_FALLBACK_LOCAL' : 'LOCAL_OCR' });
    return text;
  } catch {
    steps.push({ name: 'vision', status: 'failed', reason: cloud ? 'CLOUD_OCR_FAILED' : 'LOCAL_OCR_FAILED' });
    return '';
  }
}

/** Único conteúdo que chega ao Gemini: nenhum número, nome de usuário ou texto lido da imagem. */
export function aiFacts(r: AnalysisResult): Record<string, unknown> {
  if (r.kind === 'phone') return { valid: r.data.valid, country: r.data.countryCode, callingCode: r.data.callingCode, lineType: r.data.lineType };
  if (r.kind === 'image') return { kind: 'document OCR', textDetected: Boolean(r.data.extractedText) };
  return { kind: 'authorized profile links', verification: 'manual' };
}

export async function analyze(input: AnalysisInput, options: AnalysisOptions): Promise<AnalysisResult> {
  const settings = useSettings.getState();
  if (settings.acceptedTerms !== TERMS_VERSION || !options.purposes.length || !options.purposes.every((p) => PURPOSES.includes(p))) throw new Error('CONSENT');
  const steps: Step[] = [];
  const sources: Source[] = [];
  const base = {
    id: Crypto.randomUUID(), createdAt: new Date().toISOString(), purposes: options.purposes, steps, sources,
    report: { markdown: '', generatedBy: 'rules' as const },
  };
  let result: AnalysisResult;

  if (input.kind === 'phone') {
    result = { ...base, kind: 'phone', data: phoneMetadata(input.phone, settings.lang) };
    steps.push({ name: 'metadata', status: 'ok' });
  } else if (input.kind === 'username') {
    const handle = input.username.trim();
    if (!input.authorized || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,38}$/.test(handle)) throw new Error('AUTHORIZATION');
    const path = encodeURIComponent(handle);
    result = {
      ...base, kind: 'username',
      data: { username: handle, platforms: [
        { id: 'github', name: 'GitHub', status: 'manual', profileUrl: `https://github.com/${path}` },
        { id: 'gitlab', name: 'GitLab', status: 'manual', profileUrl: `https://gitlab.com/${path}` },
      ] },
    };
    steps.push({ name: 'platforms', status: 'skipped', reason: 'MANUAL_LINKS' });
  } else {
    const text = await readImage(input.uri, input.cloud, steps);
    result = { ...base, kind: 'image', data: { extractedText: text.slice(0, 30_000) } };
  }
  result.report.markdown = localReport(result, settings.lang);

  if (!options.ai) steps.push({ name: 'synthesis', status: 'skipped' });
  else {
    const key = await secure.get('geminiKey');
    if (!key) steps.push({ name: 'synthesis', status: 'not_configured', reason: 'AI_FALLBACK' });
    else {
      const language = settings.lang === 'pt' ? 'Brazilian Portuguese' : 'English';
      const prompt = `Write concise technical notes in ${language} on only these non-identifying facts. No identity, locations, ownership claims or invented sources. Data: ${JSON.stringify(aiFacts(result))}`;
      try {
        const r = await summarize(key, options.depth === 'deep' ? settings.deepModel : settings.fastModel, settings.fallbackModel, prompt);
        const title = settings.lang === 'pt' ? 'Notas da IA' : 'AI notes';
        result.report = { markdown: `${result.report.markdown}\n\n## ${title}\n${r.text.slice(0, 6000)}`, generatedBy: 'gemini', model: r.model };
        steps.push({ name: 'synthesis', status: 'ok' });
      } catch (e) {
        steps.push({ name: 'synthesis', status: 'failed', reason: e instanceof ProviderError && e.code === 'QUOTA' ? 'AI_QUOTA' : 'AI_FALLBACK' });
      }
    }
  }
  settings.set({ analysisCount: useSettings.getState().analysisCount + 1 });
  return result;
}
