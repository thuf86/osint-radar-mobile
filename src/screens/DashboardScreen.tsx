import { useMutation,useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { AtSign, ChevronRight, Image as ImageIcon, Phone, type LucideIcon } from 'lucide-react-native';
import { Pressable, View, Platform, useWindowDimensions } from 'react-native';
import { Badge, type BadgeTone } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card, Section } from '@/components/Card';
import { HistoryRow } from '@/components/HistoryRow';
import { Row, Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { Skeleton } from '@/components/Skeleton';
import { Txt } from '@/components/Txt';
import { getReferences, type ReferenceTopic } from '@/services/api';
import { openUrl } from '@/utils/open-url';
import { useStatus } from '@/hooks/queries';
import { errorText, useT } from '@/i18n';
import { errorCode } from '@/services/http';
import { useSettings } from '@/store/settings';
import type { ApiState, Kind } from '@/services/types';
import { useHistory } from '@/store/history';
import { useTheme } from '@/theme/ThemeProvider';

const kindIcons: Record<Kind, LucideIcon> = { phone: Phone, username: AtSign, image: ImageIcon };
const kinds: Kind[] = ['phone', 'username', 'image'];
const apiTones: Record<ApiState, BadgeTone> = { operational: 'ok', degraded: 'warn', untested: 'muted', not_configured: 'muted' };

export default function DashboardScreen() {
  const t = useT();
  const pt=useSettings(s=>s.lang==='pt');
  const { colors } = useTheme();
  const status = useStatus();
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 1100;
  const recent = useHistory((s) => s.items).slice(0, 3);

  return (
    <Screen tab title="OSINT Radar Mobile" onRefresh={() => void status.refetch()} refreshing={status.isRefetching}>
      <Card className="gap-2"><View className="flex-row items-center justify-between"><Txt weight="semibold">{pt?'Modo independente':'Independent mode'}</Txt><Badge tone="ok" label={pt?'Local':'Local'}/></View><Txt tone="muted" size="caption">{pt?'Análises no aparelho. APIs opcionais em Configurações.':'On-device analysis. Optional APIs in Settings.'}</Txt></Card>
      <Section title={t.dashboard.newAnalysis}>
        <View className={desktop ? "flex-row gap-3" : "gap-2.5"}>
          {kinds.map((k) => {
            const Icon = kindIcons[k];
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityLabel={`${t.kinds[k].title}. ${k==='phone'?(pt?'Metadados do plano numérico':'Numbering-plan metadata'):k==='username'?(pt?'Links de perfis autorizados':'Authorized profile links'):(pt?'Reconhecimento de texto (OCR)':'Text recognition (OCR)')}`}
                onPress={() => router.push(`/analysis/${k}`)}
                className={desktop ? "flex-1 min-h-[150px] gap-3 rounded-2xl bg-surface p-5 active:bg-raised" : "min-h-[84px] flex-row items-center gap-4 rounded-2xl bg-surface p-4 active:bg-raised"}
              >
                <View className="h-12 w-12 items-center justify-center rounded-xl bg-raised">
                  <Icon size={24} color={colors.accent} />
                </View>
                <View className="flex-1">
                  <Txt size="lead" weight="semibold">{t.kinds[k].title}</Txt>
                  <Txt size="caption" tone="muted">{k==='phone'?(pt?'Metadados do plano numérico':'Numbering-plan metadata'):k==='username'?(pt?'Links de perfis autorizados':'Authorized profile links'):(pt?'Reconhecimento de texto (OCR)':'Text recognition (OCR)')}</Txt>
                </View>
                {!desktop ? <ChevronRight size={22} color={colors.muted} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Section>

      {status.isError && !status.data ? (
        <Card className="gap-3">
          <Txt>{errorText(t, errorCode(status.error))}</Txt>
          <Button variant="secondary" label={t.common.tryAgain} loading={status.isFetching} onPress={() => void status.refetch()} />
        </Card>
      ) : (
        <>
          <Card className="flex-row items-center justify-between"><Txt tone="muted">{pt?'Análises neste dispositivo':'Analyses on this device'}</Txt><Txt heading size="title" weight="mono">{status.data?.count??0}</Txt></Card>
          <Section title={t.dashboard.apis} action={<Button variant="ghost" label={t.dashboard.refreshStatus} loading={status.isRefetching} onPress={() => void status.refetch()} />}>
            <Rows>
              {(['gemini', 'search', 'vision','brave'] as const).map((name) => {
                const api = status.data?.apis[name];
                const state = api?.state;
                const detail = [api?.model, api?.reason ? t.apis.reasons[api.reason.toLowerCase() as keyof typeof t.apis.reasons] ?? api.reason : undefined, api?.retryAt && Date.parse(api.retryAt) > Date.now() ? t.apis.cooldown : undefined].filter(Boolean).join(" · ");
                return (
                  <Row key={name} title={name==='brave'?'Brave Search':t.apis[name]} detail={detail || undefined} right={state ? <Badge tone={apiTones[state]} pending={state === 'untested'} label={t.apis[state]} /> : <Skeleton height={16} width={90} />} />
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

function ReferencePanel() {
  const t = useT();
  const pt=useSettings(s=>s.lang==='pt');
  const client=useQueryClient();
  const search = useMutation({ mutationFn: getReferences,onSettled:()=>client.invalidateQueries({queryKey:['status']}) });
  const topics: ReferenceTopic[] = ['docker', 'owasp', 'nist', 'github'];
  const { colors } = useTheme();
  return (
    <Section title={t.references.title}>
      <Card className="gap-3">
        <Txt size="caption" tone="muted">{pt?'Documentação oficial. Com chave configurada, tenta Google Search, depois Brave; caso contrário, abre o catálogo local. Pode consumir cota.':'Official docs. If configured, tries Google Search then Brave; otherwise uses the local catalog. May consume quota.'}</Txt>
        <View className="flex-row flex-wrap gap-2">
          {topics.map(topic => <Button key={topic} label={topic.toUpperCase()} variant="secondary" loading={search.isPending && search.variables === topic} disabled={search.isPending} onPress={() => search.mutate(topic)} className="min-h-[44px]" />)}
        </View>
        {search.isError ? <Txt tone="warn">{t.references.failed}</Txt> : null}
        {search.data ? <>
          <Txt size="caption" tone="muted">{search.data.provider === 'google' ? 'Google Search · official domains' : search.data.provider === 'brave' ? t.references.brave : t.references.catalog}</Txt>
          <View className="gap-2">
            {search.data.sources.map(source => <Pressable key={source.url} onPress={() => openUrl(source.url)} accessibilityRole="link" className="flex-row items-center justify-between gap-2 rounded-lg bg-raised px-3 py-3"><View className="flex-1"><Txt weight="medium">{source.title}</Txt><Txt size="caption" tone="muted">{source.domain}</Txt></View><ChevronRight size={18} color={colors.accent}/></Pressable>)}
          </View>
        </> : null}
      </Card>
    </Section>
  );
}
