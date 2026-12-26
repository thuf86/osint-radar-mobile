import { router, useLocalSearchParams } from 'expo-router';
import { ExternalLink, FileDown } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, type BadgeTone } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card, Section } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Markdown } from '@/components/Markdown';
import { Row, Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { SearchSuggestions } from '@/components/SearchSuggestions';
import { Txt } from '@/components/Txt';
import { useLocale, useT } from '@/i18n';
import { exportPdf, phoneFacts } from '@/services/pdf';
import type { AnalysisResult, Presence, Source, StepStatus } from '@/services/types';
import { targetOf, useHistory } from '@/store/history';
import { toast } from '@/store/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { openUrl } from '@/utils/open-url';

const stepTones: Record<StepStatus, BadgeTone> = { ok: 'ok', failed: 'danger', not_configured: 'muted', skipped: 'warn' };
const presenceTones: Record<Presence, BadgeTone> = { found: 'ok', not_found: 'muted', unavailable: 'warn', not_configured: 'muted' };

export default function ResultScreen() {
  const t = useT();
  const locale = useLocale();
  const { id } = useLocalSearchParams<{ id: string }>();
  const result = useHistory((s) => s.items.find((r) => r.id === id));
  const [exporting, setExporting] = useState(false);

  if (!result) {
    return (
      <Screen back title={t.result.report}>
        <EmptyState title={t.result.missingTitle} text={t.result.missing} action={<Button variant="secondary" label={t.history.start} onPress={() => router.replace('/')} />} />
      </Screen>
    );
  }

  const share = async () => {
    setExporting(true);
    try {
      await exportPdf(result, t, locale);
    } catch {
      toast(t.result.exportFailed, 'error');
    } finally {
      setExporting(false);
    }
  };
  const target = targetOf(result);
  const ai = result.report.generatedBy === 'gemini';

  return (
    <Screen back title={t.kinds[result.kind].short} footer={<Button icon={FileDown} label={t.result.export} loading={exporting} onPress={() => void share()} />}>
      <View className="gap-1">
        {target ? <Txt heading size="title" weight="mono" selectable>{target}</Txt> : null}
        <Txt size="caption" tone="muted">{new Date(result.createdAt).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' })}{result.purpose?' · '+t.purpose[result.purpose]:''}</Txt>
      </View>

      <Section title={t.result.report} action={<Txt size="caption" weight="medium" tone={ai ? 'accent' : 'muted'}>{ai ? t.result.byAi : t.result.byRules}</Txt>}>
        <Card className="gap-4">
          <Markdown text={result.report.markdown} sources={result.sources} />
          {ai ? <Txt size="caption" tone="warn">{t.result.aiNote}</Txt> : null}
        </Card>
      </Section>

      <Details result={result} />

      {result.kind === 'image' ? null : (
        <Section title={t.result.sources}>
          <Sources items={result.sources} empty={t.result.noSources} />
        </Section>
      )}
      {result.searchSuggestionsHtml ? (
        <Section title={t.result.suggestions}><SearchSuggestions html={result.searchSuggestionsHtml} label={t.result.suggestions} /></Section>
      ) : null}

      <Section title={t.result.steps}>
        <Rows>
          {result.steps.map((s) => (
            <Row
              key={s.name}
              title={t.steps[s.name]}
              detail={s.reason ? (t.stepReason as Record<string, string>)[s.reason] ?? ({MANUAL_LINKS:'Verificação manual / Manual check',LOCAL_OCR:'OCR local',CLOUD_OCR:'Cloud Vision OCR',LOCAL_OCR_FAILED:'OCR local indisponível / unavailable',CLOUD_OCR_FAILED:'Cloud Vision falhou / failed',CLOUD_FALLBACK_LOCAL:'Cloud Vision → OCR local',AI_FALLBACK:'Relatório local / Local report'} as Record<string,string>)[s.reason]??s.reason : undefined}
              right={<Badge tone={stepTones[s.status]} label={t.stepStatus[s.status]} />}
            />
          ))}
        </Rows>
      </Section>
    </Screen>
  );
}

function Details({ result }: { result: AnalysisResult }) {
  const t = useT();
  const { colors } = useTheme();
  const linkIcon = <ExternalLink size={18} color={colors.muted} />;

  if (result.kind === 'phone') {
    return (
      <Section title={t.result.data}>
        <Rows>
          {phoneFacts(t, result).map(([label, value]) => (
            <View key={label} className="min-h-[48px] flex-row items-center justify-between gap-4 py-2.5">
              <Txt tone="muted" className="shrink">{label}</Txt>
              <Txt weight="medium" className="max-w-[60%] text-right">{value}</Txt>
            </View>
          ))}
        </Rows>
        {result.data.originalCarrier ? <Txt size="caption" tone="muted">{t.result.portability}</Txt> : null}
      </Section>
    );
  }
  if (result.kind === 'username') {
    return (
      <Section title={t.result.platforms}>
        <Rows>
          {result.data.platforms.map((p) => (
            <Row
              key={p.id}
              title={p.name}
              onPress={p.profileUrl ? () => openUrl(p.profileUrl!) : undefined}
              right={<View className="flex-row items-center gap-3"><Badge tone={presenceTones[p.status]} label={p.status==='not_configured'&&p.profileUrl?'Manual':t.presence[p.status]} />{p.profileUrl ? linkIcon : null}</View>}
            />
          ))}
        </Rows>
      </Section>
    );
  }
  return (
    <>
      <Section title={t.result.text}>
        <Card><Txt weight={result.data.extractedText ? 'mono' : 'regular'} tone={result.data.extractedText ? 'ink' : 'muted'} selectable>{result.data.extractedText || t.result.noText}</Txt></Card>
      </Section>
      {result.data.pages.length>0?<Section title={t.result.pages}><Sources items={result.data.pages} empty={t.result.noPages} /></Section>:null}
      {result.data.similarImages.length ? (
        <Section title={t.result.similar}>
          <Rows>{result.data.similarImages.map((url) => <Row key={url} mono title={hostOf(url)} detail={url} onPress={() => openUrl(url)} right={linkIcon} />)}</Rows>
        </Section>
      ) : null}
    </>
  );
}

const hostOf = (url: string): string => /^https?:\/\/([^/?#]+)/i.exec(url)?.[1] ?? url;

function Sources({ items, empty }: { items: Source[]; empty: string }) {
  const { colors } = useTheme();
  if (!items.length) return <Card><Txt tone="muted">{empty}</Txt></Card>;
  return (
    <Rows>
      {items.map((s, i) => (
        <Row
          key={s.url}
          title={`${i + 1}. ${s.title}`}
          detail={s.domain === s.title ? undefined : s.domain}
          onPress={() => openUrl(s.url)}
          right={<ExternalLink size={18} color={colors.muted} />}
        />
      ))}
    </Rows>
  );
}
