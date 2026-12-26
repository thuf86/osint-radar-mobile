import { File } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { Dictionary } from '@/i18n/pt';
import { targetOf } from '@/store/history';
import { buildReportHtml } from '@/utils/report-html';
import type { AnalysisResult } from './types';

/** Mesmos fatos na tela e no PDF. */
export function phoneFacts(t: Dictionary, r: Extract<AnalysisResult, { kind: 'phone' }>): [string, string][] {
  const d = r.data;
  return [
    [t.result.valid, d.valid ? t.result.yes : t.result.no],
    [t.result.country, d.countryName ? `${d.countryName} (${d.callingCode})` : d.callingCode],
    [t.result.line, t.lineType[d.lineType]],
  ];
}

function facts(t: Dictionary, r: AnalysisResult): [string, string][] {
  if (r.kind === 'phone') return phoneFacts(t, r);
  if (r.kind === 'username') return r.data.platforms.map((p) => [p.name, p.profileUrl ?? t.presence[p.status]]);
  return [[t.result.text, r.data.extractedText || t.result.noText]];
}

export async function exportPdf(r: AnalysisResult, t: Dictionary, locale: string): Promise<void> {
  const html = buildReportHtml({
    title: `OSINT Radar: ${t.kinds[r.kind].short}`,
    target: targetOf(r) ?? '',
    meta: [new Date(r.createdAt).toLocaleString(locale), ...(r.purpose?[t.purpose[r.purpose]]:[]), r.report.generatedBy === 'gemini' ? t.result.byAi : t.result.byRules],
    facts: facts(t, r),
    markdown: r.report.markdown,
    sourcesTitle: t.result.sources,
    sources: r.sources,
    footer: t.result.aiNote,
    lang: locale,
  });
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  const file = new File(uri);
  const stamp = r.createdAt.slice(0, 19).replace(/[:T]/g, '-');
  file.rename(`osint-radar-${r.kind}-${stamp}.pdf`);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}
