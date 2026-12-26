import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { countryName } from '../i18n/countries.ts';
import type { AnalysisResult, PhoneData } from './types';

export function phoneMetadata(input: string, lang: 'pt'|'en'): PhoneData {
  if (!/^\+[\d\s().-]{7,24}$/.test(input.trim())) throw new Error('INVALID_PHONE');
  const p = parsePhoneNumberFromString(input.trim());
  if (!p) throw new Error('INVALID_PHONE');
  const types: Record<string, PhoneData['lineType']> = {SHARED_COST:'other',PERSONAL_NUMBER:'other',PAGER:'other',UAN:'other',VOICEMAIL:'other',MOBILE:'mobile',FIXED_LINE:'fixed',FIXED_LINE_OR_MOBILE:'fixed_or_mobile',VOIP:'voip',TOLL_FREE:'toll_free',PREMIUM_RATE:'premium'};
  return {e164:p.number,international:p.formatInternational(),national:p.formatNational(),valid:p.isValid(),countryCode:p.country,countryName:countryName(p.country,lang),callingCode:p.countryCallingCode,lineType:types[p.getType()??'']??'unknown'};
}

export function localReport(r: Pick<AnalysisResult,'kind'|'data'>, lang: 'pt'|'en'): string {
  const pt = lang==='pt';
  if(r.kind==='phone'){
    const d=r.data as PhoneData;
    return pt ? `## Metadados do plano numérico\n- Formato: ${d.valid?'válido':'não validado'}\n- País/região do plano: ${d.countryName??'indeterminado'}\n- Código internacional: +${d.callingCode}\n\nA classificação é inferida do plano numérico. Não comprova titularidade, atividade, operadora atual nem localização.` : `## Numbering-plan metadata\n- Format: ${d.valid?'valid':'not validated'}\n- Plan country/region: ${d.countryName??'unknown'}\n- Calling code: +${d.callingCode}\n\nThis does not establish ownership, activity, current carrier or location.`;
  }
  if(r.kind==='username') return pt ? '## Verificação de perfil autorizado\nConsulte os links oficiais de contas próprias ou institucionais autorizadas. Um nome de usuário não comprova identidade. O aplicativo não correlaciona pessoas entre plataformas.' : '## Authorized profile check\nOpen the official links for your own or authorized institutional accounts. A username does not establish identity. The app does not correlate people across platforms.';
  return pt ? '## Reconhecimento de texto\nO texto reconhecido aparece nos dados técnicos. Confira-o com o documento original: o OCR pode omitir ou interpretar caracteres incorretamente. Não há identificação facial nem busca reversa de pessoas.' : '## Text recognition\nRecognized text appears in technical details. Check it against the original document: OCR can omit or misread characters. No facial identification or reverse person search.';
}
/** Versão que pode ir para o banco cifrado: sem número, nome de usuário, links nem texto lido da imagem. */
export function redact(r: AnalysisResult, lang: 'pt' | 'en'): AnalysisResult {
  const hidden = lang === 'pt' ? '[oculto]' : '[hidden]';
  const base = { ...r, sources: [], report: { markdown: localReport(r, lang), generatedBy: 'rules' as const } };
  if (r.kind === 'phone') return { ...base, kind: 'phone', data: { ...r.data, e164: hidden, international: hidden, national: hidden } };
  if (r.kind === 'username') return { ...base, kind: 'username', data: { username: hidden, platforms: r.data.platforms.map(({ profileUrl, ...p }) => p) } };
  return { ...base, kind: 'image', data: { extractedText: '' } };
}
