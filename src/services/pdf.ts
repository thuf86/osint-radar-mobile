import { File } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { Dictionary } from '@/i18n/pt';
import { targetOf } from '@/store/history';
import { buildReportHtml } from '@/utils/report-html';
import { withExternalActivity } from './external-activity';
import type { AnalysisResult } from './types';

/** Mesmos fatos na tela e no PDF. */
export function phoneFacts(t: Dictionary, r: Extract<AnalysisResult, { kind: 'phone' }>): [string, string][] {
  const d = r.data;
  return [
    [t.result.valid, d.valid ? t.result.yes : t.result.no],
    [t.result.country, d.countryName ?? t.result.unknown],
    [t.result.code, `+${d.callingCode}`],
    [t.result.line, t.lineType[d.lineType]],
    [t.result.national, d.national],
  ];
}

function facts(t: Dictionary, r: AnalysisResult): [string, string][] {
  if (r.kind === 'phone') return phoneFacts(t, r);
  if (r.kind === 'username') return r.data.platforms.map((p) => [p.name, p.profileUrl ?? t.presence.hidden]);
  return [[t.result.text, r.data.extractedText || t.result.noText]];
}

export class SharingUnavailable extends Error {}

export async function exportPdf(r: AnalysisResult, t: Dictionary, locale: string): Promise<void> {
  const ai = r.report.generatedBy === 'gemini';
  const html = buildReportHtml({
    title: `OSINT Radar: ${t.kinds[r.kind].short}`,
    target: targetOf(r) ?? '',
    meta: [
      new Date(r.createdAt).toLocaleString(locale),
      ...(r.purposes?.length ? [r.purposes.map((p) => t.purpose[p]).join(', ')] : []),
      ai ? [t.result.byAi, r.report.model].filter(Boolean).join(': ') : t.result.byRules,
    ],
    facts: facts(t, r),
    markdown: r.report.markdown,
    sourcesTitle: t.result.sources,
    sources: r.sources,
    footer: ai ? `${t.result.aiNote} ${t.result.note}` : t.result.note,
    lang: locale,
  });
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  if (!(await Sharing.isAvailableAsync())) throw new SharingUnavailable();
  const file = new File((await Print.printToFileAsync({ html })).uri);
  const name = `osint-radar-${r.kind}-${r.createdAt.slice(0, 19).replace(/[:T]/g, '-')}.pdf`;
  // Renomear por cima de um arquivo existente falha no Android: seria o caso ao exportar o mesmo resultado de novo.
  const previous = new File(file.parentDirectory, name);
  if (previous.exists) previous.delete();
  file.rename(name);
  await withExternalActivity(() => Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' }));
}
