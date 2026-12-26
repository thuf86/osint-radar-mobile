import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, type BadgeTone } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card, Section } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { ExternalLink, FileDown } from '@/components/icons';
import { Markdown } from '@/components/Markdown';
import { Row, Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { useLocale, useT } from '@/i18n';
import { exportPdf, phoneFacts, SharingUnavailable } from '@/services/pdf';
import type { AnalysisResult, StepStatus } from '@/services/types';
import { targetOf, useHistory } from '@/store/history';
import { toast } from '@/store/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { openUrl } from '@/utils/open-url';

const stepTones: Record<StepStatus, BadgeTone> = { ok: 'ok', failed: 'danger', not_configured: 'muted', skipped: 'muted' };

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
    } catch (e) {
      toast(e instanceof SharingUnavailable ? t.result.shareUnavailable : t.result.exportFailed, 'error');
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
        <Txt size="caption" tone="muted">
          {[new Date(result.createdAt).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' }), result.purposes?.map((p) => t.purpose[p]).join(', ')].filter(Boolean).join(' · ')}
        </Txt>
      </View>

      <Details result={result} />

      <Section title={t.result.report} action={<Txt size="caption" weight="medium" tone={ai ? 'accent' : 'muted'}>{ai ? t.result.byAi : t.result.byRules}</Txt>}>
        <Card className="gap-4">
          <Markdown text={result.report.markdown} sources={result.sources} />
          {ai ? <Txt size="caption" tone="warn">{[t.result.aiNote, result.report.model].filter(Boolean).join(' ')}</Txt> : null}
        </Card>
      </Section>

      <Section title={t.result.steps}>
        <Rows>
          {result.steps.map((s) => (
            <Row key={s.name} title={t.steps[s.name]} detail={s.reason && t.stepReason[s.reason]} right={<Badge tone={stepTones[s.status]} label={t.stepStatus[s.status]} />} />
          ))}
        </Rows>
      </Section>
    </Screen>
  );
}

function Details({ result }: { result: AnalysisResult }) {
  const t = useT();
  const { colors } = useTheme();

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
      </Section>
    );
  }
  if (result.kind === 'username') {
    return (
      <Section title={t.result.platforms}>
        <Rows>
          {result.data.platforms.map(({ id, name, profileUrl }) => (
            <Row
              key={id} title={name} detail={profileUrl?.replace('https://', '')}
              onPress={profileUrl ? () => void openUrl(profileUrl) : undefined}
              right={(
                <View className="flex-row items-center gap-3">
                  <Txt size="caption" tone="muted">{profileUrl ? t.presence.manual : t.presence.hidden}</Txt>
                  {profileUrl ? <ExternalLink size={18} color={colors.muted} /> : null}
                </View>
              )}
            />
          ))}
        </Rows>
      </Section>
    );
  }
  return (
    <Section title={t.result.text}>
      <Card>
        <Txt weight={result.data.extractedText ? 'mono' : 'regular'} tone={result.data.extractedText ? 'ink' : 'muted'} selectable>
          {result.data.extractedText || t.result.noText}
        </Txt>
      </Card>
    </Section>
  );
}
