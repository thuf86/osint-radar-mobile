export type Purpose = 'JOURNALISM' | 'RESEARCH' | 'COMPLIANCE' | 'SECURITY';
export const PURPOSES: Purpose[] = ['JOURNALISM', 'RESEARCH', 'COMPLIANCE', 'SECURITY'];
export type Depth = 'fast' | 'deep';
export type Kind = 'phone' | 'username' | 'image';

export type ApiState = 'operational' | 'degraded' | 'untested' | 'not_configured';

export interface Source { title: string; url: string; domain: string }
export type StepName = 'metadata' | 'platforms' | 'vision' | 'synthesis';
export type StepStatus = 'ok' | 'failed' | 'not_configured' | 'skipped';
export type StepReason =
  | 'MANUAL_LINKS' | 'LOCAL_OCR' | 'CLOUD_OCR' | 'LOCAL_OCR_FAILED' | 'CLOUD_OCR_FAILED' | 'CLOUD_FALLBACK_LOCAL' | 'AI_FALLBACK' | 'AI_QUOTA';
export interface Step { name: StepName; status: StepStatus; reason?: StepReason }

export interface PhoneData {
  e164: string; international: string; national: string; valid: boolean; countryCode?: string; countryName?: string;
  callingCode: string;
  lineType: 'mobile' | 'fixed' | 'fixed_or_mobile' | 'voip' | 'toll_free' | 'premium' | 'other' | 'unknown';
}
export interface UsernameData { username: string; platforms: { id: string; name: string; status: 'manual'; profileUrl?: string }[] }
export interface ImageData { extractedText: string }

interface Base<K extends Kind, D> {
  id: string; kind: K; createdAt: string; purposes?: Purpose[]; data: D;
  report: { markdown: string; generatedBy: 'gemini' | 'rules'; model?: string };
  sources: Source[]; steps: Step[];
}
export type AnalysisResult = Base<'phone', PhoneData> | Base<'username', UsernameData> | Base<'image', ImageData>;

export type ToolName = 'phone' | 'domain' | 'ip' | 'cnpj' | 'cve' | 'web' | 'ocr' | 'profile' | 'privacy'
  | 'sanctions' | 'contracts' | 'gazette' | 'court' | 'certs' | 'breach' | 'base';
/** Resultado de uma consulta feita dentro da conversa. Só fatos do aparelho ou de fontes identificadas. */
export interface ToolResult {
  tool: ToolName;
  target: string;
  status: 'ok' | 'empty' | 'failed' | 'blocked';
  /** Quem respondeu: "Aparelho", "RDAP", "Brave Search"… */
  origin: string;
  rows: [string, string][];
  sources: (Source & { snippet?: string })[];
  note?: string;
  error?: string;
  /** Conteúdo que fica no aparelho: nunca segue para um modelo na nuvem. */
  local?: boolean;
  /** Falta cadastrar uma chave em Ajustes. */
  setup?: boolean;
}
