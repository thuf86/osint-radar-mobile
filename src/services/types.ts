export type Purpose = 'JOURNALISM' | 'RESEARCH' | 'COMPLIANCE' | 'SECURITY';
export const PURPOSES: Purpose[] = ['JOURNALISM', 'RESEARCH', 'COMPLIANCE', 'SECURITY'];
export type Depth = 'fast' | 'deep';
export type Kind = 'phone' | 'username' | 'image';

export type ApiState = 'operational' | 'degraded' | 'untested' | 'not_configured';

export interface Source { title: string; url: string; domain: string }
export type StepName = 'metadata' | 'platforms' | 'web_search' | 'vision' | 'reverse_image' | 'description' | 'synthesis';
export type StepStatus = 'ok' | 'failed' | 'not_configured' | 'skipped';
export interface Step { name: StepName; status: StepStatus; reason?: string }

export interface PhoneData {
  e164: string; international: string; national: string; valid: boolean; countryCode?: string; countryName?: string;
  callingCode: string; region?: string; originalCarrier?: string;
  lineType: 'mobile' | 'fixed' | 'fixed_or_mobile' | 'voip' | 'toll_free' | 'premium' | 'other' | 'unknown';
}
export type Presence = 'found' | 'not_found' | 'unavailable' | 'not_configured';
export interface UsernameData { username: string; platforms: { id: string; name: string; status: Presence; profileUrl?: string }[] }
export interface ImageData {
  description?: string; extractedText: string; containsPeople: boolean | null; pages: Source[]; similarImages: string[];
}

interface Base<K extends Kind, D> {
  id: string; kind: K; createdAt: string; purpose?:Purpose; data: D;
  report: { markdown: string; generatedBy: 'gemini' | 'rules' };
  sources: Source[]; searchSuggestionsHtml?: string; steps: Step[];
}
export type AnalysisResult = Base<'phone', PhoneData> | Base<'username', UsernameData> | Base<'image', ImageData>;
