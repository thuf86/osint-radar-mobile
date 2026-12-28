import { File } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { Dictionary } from '@/i18n/pt';
import { targetOf } from '@/store/history';
import { buildReportHtml } from '@/utils/report-html';
import { withExternalActivity } from './external-activity';
import type { Conversation } from './chat-types';
import { allSources } from './prompting';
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
  await sharePdf(html, `osint-radar-${r.kind}-${stamp(r.createdAt)}.pdf`);
}

const stamp = (date: string): string => date.slice(0, 19).replace(/[:T]/g, '-');

/** A conversa inteira: perguntas, dados de cada consulta com a origem, respostas e fontes. */
export async function exportChatPdf(chat: Conversation, t: Dictionary, locale: string): Promise<void> {
  const sources = chat.messages.flatMap((m) => [...allSources(m.tools ?? []), ...(m.links ?? [])]);
  let offset = 0;
  const markdown = chat.messages.map((m) => {
    if (m.role === 'user') return `## ${t.chat.you}\n${m.text || t.chat.imageSent}`;
    // Cada resposta numera as próprias fontes a partir de 1; no documento a numeração é contínua.
    const shift = offset;
    const count = allSources(m.tools ?? []).length + (m.links?.length ?? 0);
    offset += count;
    const text = m.text.replace(/\[(\d+(?:\s*,\s*\d+)*)\](?!\()/g, (_, list: string) => `[${list.split(',').map((n) => Number(n) + shift).join(', ')}]`);
    const facts = (m.tools ?? []).filter((r) => r.status !== 'blocked').map((r) => [
      `**${t.tools.names[r.tool]}${r.target ? `: ${r.target}` : ''}** (${r.origin})`, '',
      ...(r.error ? [r.error] : []), ...r.rows.map(([k, v]) => `- ${k}: ${v.replace(/\s+/g, ' ')}`),
    ].join('\n'));
    return [`## ${t.chat.assistant}${m.model ? ` (${m.model})` : ''}`, ...facts, text].filter(Boolean).join('\n\n');
  }).join('\n\n');
  const ai = chat.messages.some((m) => m.role === 'assistant' && m.text);
  const html = buildReportHtml({
    title: `OSINT Radar: ${t.tabs.chat}`, target: chat.title, meta: [new Date(chat.createdAt).toLocaleString(locale)], facts: [], markdown,
    sourcesTitle: t.result.sources, sources, footer: ai ? `${t.result.aiNote} ${t.result.note}` : t.result.note, lang: locale,
  });
  await sharePdf(html, `osint-radar-chat-${stamp(chat.createdAt)}.pdf`);
}

async function sharePdf(html: string, name: string): Promise<void> {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  if (!(await Sharing.isAvailableAsync())) throw new SharingUnavailable();
  const file = new File((await Print.printToFileAsync({ html })).uri);
  // Renomear por cima de um arquivo existente falha no Android: seria o caso ao exportar o mesmo resultado de novo.
  const previous = new File(file.parentDirectory, name);
  if (previous.exists) previous.delete();
  file.rename(name);
  await withExternalActivity(() => Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' }));
}
