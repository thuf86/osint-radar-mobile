import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { Badge, type BadgeTone } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card, Section } from '@/components/Card';
import { HistoryRow } from '@/components/HistoryRow';
import { AtSign, ChevronRight, Database, ImageIcon, Phone, Unlock, type LucideIcon } from '@/components/icons';
import { Row, Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { SearchSuggestions } from '@/components/SearchSuggestions';
import { Skeleton } from '@/components/Skeleton';
import { Txt } from '@/components/Txt';
import { useStatus } from '@/hooks/queries';
import { useLocale, useT } from '@/i18n';
import { apiDetail } from '@/i18n/api-detail';
import { getReferences, PROVIDERS, type ReferenceTopic } from '@/services/api';
import type { ApiState, Kind } from '@/services/types';
import { useHistory } from '@/store/history';
import { useTheme } from '@/theme/ThemeProvider';
import { openUrl } from '@/utils/open-url';

const kindIcons: Record<Kind, LucideIcon> = { phone: Phone, username: AtSign, image: ImageIcon };
const kinds: Kind[] = ['phone', 'username', 'image'];
const apiTones: Record<ApiState, BadgeTone> = { operational: 'ok', degraded: 'warn', untested: 'muted', not_configured: 'muted' };

export default function DashboardScreen() {
  const t = useT();
  const locale = useLocale();
  const { colors } = useTheme();
  const status = useStatus();
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 1100;
  const recent = useHistory((s) => s.items).slice(0, 3);

  return (
    <Screen tab title={t.tabs.dashboard} onRefresh={() => void status.refetch()} refreshing={status.isRefetching}>
      <Card className="gap-2">
        <View className="flex-row items-center justify-between">
          <Txt weight="semibold">{t.dashboard.mode}</Txt>
          <Badge tone="ok" label={t.dashboard.modeBadge} />
        </View>
        <Txt tone="muted" size="caption">{t.dashboard.modeNote}</Txt>
      </Card>

      <Section title={t.dashboard.newAnalysis}>
        <View className={desktop ? 'flex-row gap-3' : 'gap-2.5'}>
          {kinds.map((k) => {
            const Icon = kindIcons[k];
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityLabel={`${t.kinds[k].title}. ${t.kinds[k].desc}`}
                onPress={() => router.push(`/analysis/${k}`)}
                className={desktop ? 'flex-1 min-h-[150px] gap-3 rounded-2xl bg-surface p-5 active:bg-raised' : 'min-h-[84px] flex-row items-center gap-4 rounded-2xl bg-surface p-4 active:bg-raised'}
              >
                <View className="h-12 w-12 items-center justify-center rounded-xl bg-raised">
                  <Icon size={24} color={colors.accent} />
                </View>
                <View className="flex-1">
                  <Txt size="lead" weight="semibold">{t.kinds[k].title}</Txt>
                  <Txt size="caption" tone="muted">{t.kinds[k].desc}</Txt>
                </View>
                {desktop ? null : <ChevronRight size={22} color={colors.muted} />}
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section title={t.dashboard.more}>
        <Rows>
          <Row icon={Unlock} title={t.breaches.title} detail={t.breaches.short} onPress={() => router.push('/breaches')} />
          <Row icon={Database} title={t.bases.title} detail={t.bases.short} onPress={() => router.push('/bases')} />
        </Rows>
      </Section>

      {status.isError && !status.data ? (
        <Card className="gap-3">
          <Txt>{t.dashboard.statusFailed}</Txt>
          <Button variant="secondary" label={t.common.tryAgain} loading={status.isFetching} onPress={() => void status.refetch()} />
        </Card>
      ) : (
        <>
          <Card className="flex-row items-center justify-between">
            <Txt tone="muted">{t.dashboard.count}</Txt>
            <Txt size="title" weight="mono">{status.data?.count ?? 0}</Txt>
          </Card>
          <Section title={t.dashboard.apis} action={<Button variant="ghost" className="min-h-[44px] px-1 py-1" label={t.dashboard.refreshStatus} loading={status.isRefetching} onPress={() => void status.refetch()} />}>
            <Rows>
              {PROVIDERS.map((name) => {
                const api = status.data?.apis[name];
                return (
                  <Row
                    key={name} title={t.apis[name]} detail={api ? apiDetail(t, api, locale) : undefined}
                    right={api ? <Badge tone={apiTones[api.state]} pending={api.state === 'untested'} label={t.apis[api.state]} /> : <Skeleton height={16} width={90} />}
                  />
                );
              })}
            </Rows>
          </Section>
        </>
      )}

      <ReferencePanel />

      {recent.length ? (
        <Section title={t.dashboard.recent} action={<Button variant="ghost" className="min-h-[44px] px-1 py-1" label={t.common.seeAll} onPress={() => router.navigate('/history')} />}>
          <Rows>{recent.map((r) => <HistoryRow key={r.id} item={r} />)}</Rows>
        </Section>
      ) : null}
    </Screen>
  );
}

const topics: ReferenceTopic[] = ['docker', 'owasp', 'nist', 'github'];

function ReferencePanel() {
  const t = useT();
  const { colors } = useTheme();
  const client = useQueryClient();
  const search = useMutation({ mutationFn: getReferences, onSettled: () => client.invalidateQueries({ queryKey: ['status'] }) });
  return (
    <Section title={t.references.title}>
      <Card className="gap-3">
        <Txt size="caption" tone="muted">{t.references.intro}</Txt>
        <View className="flex-row flex-wrap gap-2">
          {topics.map((topic) => (
            <Button
              key={topic} label={topic.toUpperCase()} variant="secondary" className="min-h-[48px]"
              loading={search.isPending && search.variables === topic} disabled={search.isPending} onPress={() => search.mutate(topic)}
            />
          ))}
        </View>
        {search.isError ? <Txt tone="warn">{t.references.failed}</Txt> : null}
        {search.data ? (
          <>
            <Txt size="caption" tone="muted" accessibilityLiveRegion="polite">{t.references[search.data.provider]}</Txt>
            <View className="gap-2">
              {search.data.sources.map((source) => (
                <Pressable
                  key={source.url} onPress={() => void openUrl(source.url)} accessibilityRole="link" accessibilityLabel={`${source.title}. ${source.domain}`}
                  className="flex-row items-center justify-between gap-2 rounded-lg bg-raised px-3 py-3 active:opacity-70"
                >
                  <View className="flex-1">
                    <Txt weight="medium">{source.title}</Txt>
                    <Txt size="caption" tone="muted">{source.domain}</Txt>
                  </View>
                  <ChevronRight size={18} color={colors.accent} />
                </Pressable>
              ))}
            </View>
            {search.data.suggestionsHtml ? <SearchSuggestions html={search.data.suggestionsHtml} label={t.result.suggestions} /> : null}
          </>
        ) : null}
      </Card>
    </Section>
  );
}
