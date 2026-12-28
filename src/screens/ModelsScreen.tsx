import { useMutation, useQuery } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Switch, View } from 'react-native';
import { Badge, type BadgeTone } from '@/components/Badge';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card, Section } from '@/components/Card';
import { Checkbox } from '@/components/Checkbox';
import { Choice } from '@/components/Choice';
import { Check, Cpu, Download, ExternalLink, FolderInput, Search } from '@/components/icons';
import { Input } from '@/components/Input';
import { Row, Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { fill, useLocale, useT } from '@/i18n';
import { localModels } from '@/services/device';
import { withExternalActivity } from '@/services/external-activity';
import { canInstall, CATALOG, fitFor, formatSize, listFiles, localName, modelInfo, recommend, repoFrom, searchModels, type Fit, type ModelFile } from '@/services/hub';
import { ProviderError } from '@/services/providers';
import { limits, useModels, type InstalledModel } from '@/store/models';
import { useSettings } from '@/store/settings';
import { toast } from '@/store/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { openUrl } from '@/utils/open-url';

const fitTones: Record<Fit, BadgeTone> = { good: 'ok', tight: 'warn', memory: 'danger', storage: 'danger', format: 'danger' };
interface Picked { repo: string; name: string; uncensored: boolean }

export default function ModelsScreen() {
  const t = useT();
  const locale = useLocale();
  const { colors } = useTheme();
  const { installed, downloads, engine, setEngine, cancel, importFile, remove, sync } = useModels();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [managed, setManaged] = useState<InstalledModel | null>(null);
  const [query, setQuery] = useState('');
  const [importing, setImporting] = useState(false);
  // O espaço livre muda a cada download, importação ou exclusão.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const device = useMemo(limits, [installed, downloads.length, picked]);
  useEffect(() => { void sync().catch(() => undefined); }, [sync]);

  const search = useMutation({ mutationFn: async (text: string) => {
    const repo = /[/]/.test(text) ? repoFrom(text) : null;
    if (!repo) return searchModels(text);
    const info = await modelInfo(repo);
    return [{ repo, downloads: 0, ...info }];
  } });
  const find = () => { if (query.trim()) search.mutate(query); };

  const pickFile = async () => {
    try {
      const result = await withExternalActivity(() => File.pickFileAsync({ mimeTypes: ['*/*'] }));
      if (result.canceled) return;
      if (!/\.gguf$/i.test(result.result.name)) return toast(t.models.importFailed, 'error');
      setImporting(true);
      await importFile(result.result.uri, result.result.name);
      toast(t.models.imported, 'ok');
    } catch {
      toast(t.models.importFailed, 'error');
    } finally {
      setImporting(false);
    }
  };
  const erase = async (m: InstalledModel) => {
    setManaged(null);
    try { await remove(m.file); toast(t.models.removed, 'ok'); } catch { toast(t.settings.failed, 'error'); }
  };

  return (
    <Screen back title={t.models.title}>
      <Card className="gap-3">
        <Txt tone="muted">{localModels ? t.models.intro : t.models.web}</Txt>
        <View className="flex-row gap-6">
          <View><Txt size="caption" tone="muted">{t.models.memory}</Txt><Txt weight="semibold">{formatSize(device.memory, locale)}</Txt></View>
          <View><Txt size="caption" tone="muted">{t.models.free}</Txt><Txt weight="semibold">{formatSize(device.free, locale)}</Txt></View>
        </View>
      </Card>

      {downloads.length ? (
        <Section title={t.models.downloads}>
          {downloads.map((d) => (
            <Card key={d.file} className="gap-2.5">
              <View className="flex-row items-center justify-between gap-3">
                <Txt weight="semibold" className="shrink">{d.name} {d.source.quant}</Txt>
                <Txt size="caption" tone={d.state === 'failed' ? 'danger' : 'muted'}>{t.models.states[d.state]}</Txt>
              </View>
              {d.state === 'failed' ? <Txt tone="danger">{t.models.errors[d.error ?? 'FAILED']}</Txt> : (
                <>
                  <View className="h-2 overflow-hidden rounded-full bg-raised" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round((d.bytes / d.source.size) * 100) }}>
                    <View className="h-2 bg-accent" style={{ width: `${Math.min(100, (d.bytes / d.source.size) * 100)}%` }} />
                  </View>
                  <Txt size="caption" tone="muted">{fill(t.models.progress, { done: formatSize(d.bytes, locale), total: formatSize(d.source.size, locale) })}</Txt>
                </>
              )}
              {d.state === 'checking' ? null : <Button variant="secondary" label={d.state === 'failed' ? t.models.dismiss : t.models.cancel} onPress={() => void cancel(d.file)} />}
            </Card>
          ))}
        </Section>
      ) : null}

      <Section title={t.models.installed}>
        {installed.length ? (
          <Rows>
            {installed.map((m) => (
              <Row
                key={m.file} icon={Cpu} title={m.name} detail={[m.quant, formatSize(m.size, locale), m.uncensored ? t.models.uncensored : ''].filter(Boolean).join(', ')}
                right={engine === m.file ? <Badge tone="ok" label={t.models.inUse} /> : undefined} onPress={() => setManaged(m)}
              />
            ))}
          </Rows>
        ) : <Txt tone="muted">{t.models.noneInstalled}</Txt>}
        <Button variant="secondary" icon={FolderInput} label={importing ? t.models.importing : t.models.import} loading={importing} disabled={!localModels} onPress={() => void pickFile()} />
      </Section>

      <Section title={t.models.recommended}>
        <Rows>
          {CATALOG.map((c) => {
            const fit = fitFor(c.approxSize, device);
            return (
              <Row
                key={c.repo} title={c.name} detail={[formatSize(c.approxSize, locale), c.uncensored ? t.models.uncensored : ''].filter(Boolean).join(', ')}
                right={<View className="max-w-[46%]"><Badge tone={fitTones[fit]} label={t.models.fit[fit]} /></View>} onPress={() => setPicked(c)}
              />
            );
          })}
        </Rows>
      </Section>

      <Section title={t.models.search}>
        <Input label={t.models.searchLabel} hint={t.models.searchHint} value={query} onChangeText={setQuery} returnKeyType="search" onSubmitEditing={find} maxLength={200} />
        <Button icon={Search} label={t.models.searchButton} loading={search.isPending} disabled={!query.trim()} onPress={find} />
        {search.isError ? <Txt tone="danger">{search.error instanceof ProviderError && search.error.status === 404 ? t.models.noResults : t.models.searchFailed}</Txt> : null}
        {search.data?.length === 0 ? <Txt tone="muted">{t.models.noResults}</Txt> : null}
        {search.data?.length ? (
          <Rows>
            {search.data.map((m) => (
              <Row
                key={m.repo} title={m.repo} onPress={() => setPicked({ repo: m.repo, name: m.repo.split('/')[1]!.replace(/-GGUF$/i, '').replace(/[-_]/g, ' '), uncensored: m.uncensored })}
                detail={[m.downloads ? fill(t.models.downloadsCount, { n: m.downloads.toLocaleString(locale) }) : '', m.uncensored ? t.models.uncensored : ''].filter(Boolean).join(', ') || undefined}
              />
            ))}
          </Rows>
        ) : null}
      </Section>

      <AnswerSettings />

      <BottomSheet visible={picked !== null} title={picked?.name ?? ''} onClose={() => setPicked(null)}>
        {picked ? <Versions key={picked.repo} picked={picked} onDone={() => setPicked(null)} /> : null}
      </BottomSheet>
      <BottomSheet visible={managed !== null} title={managed?.name ?? ''} onClose={() => setManaged(null)}>
        {managed ? (
          <>
            <Txt tone="muted">{[managed.repo, managed.quant, formatSize(managed.size, locale)].filter(Boolean).join(', ')}</Txt>
            {engine === managed.file
              ? <View className="flex-row items-center gap-2"><Check size={20} color={colors.ok} /><Txt tone="ok">{t.models.inUse}</Txt></View>
              : <Button label={t.models.use} onPress={() => { setEngine(managed.file); setManaged(null); }} />}
            <Txt size="caption" tone="muted">{t.models.removeNote}</Txt>
            <Button variant="danger" label={t.models.remove} onPress={() => void erase(managed)} />
          </>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

/** Versões reais do repositório, cada uma com o veredito para este aparelho antes de baixar. */
function Versions({ picked, onDone }: { picked: Picked; onDone: () => void }) {
  const t = useT();
  const locale = useLocale();
  const { colors } = useTheme();
  const { meteredDownloads, set } = useSettings();
  const { installed, downloads, start } = useModels();
  const [chosen, setChosen] = useState<ModelFile | null>(null);
  const [busy, setBusy] = useState(false);
  const device = useMemo(limits, []);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['model', picked.repo], staleTime: 10 * 60_000,
    queryFn: async () => {
      const [info, files] = await Promise.all([modelInfo(picked.repo), listFiles(picked.repo)]);
      return { info, files };
    },
  });
  const page = <Button variant="ghost" icon={ExternalLink} label={t.models.openPage} onPress={() => void openUrl(`https://huggingface.co/${picked.repo}`)} />;
  if (isPending) return <View className="items-center py-8"><ActivityIndicator color={colors.accent} /></View>;
  if (isError) return <><Txt tone="danger">{t.models.searchFailed}</Txt><Button variant="secondary" label={t.common.tryAgain} onPress={() => void refetch()} /></>;
  if (data.info.gated) return <><Txt>{t.models.gated}</Txt>{page}</>;
  if (!data.files.length) return <><Txt>{t.models.noVersions}</Txt>{page}</>;

  const architecture = data.info.architecture;
  const best = recommend(data.files, device, architecture);
  const selected = chosen ?? best;
  const have = (f: ModelFile) => installed.some((m) => m.file === localName(f));
  const active = selected && downloads.some((d) => d.file === localName(selected) && d.state !== 'failed');
  const download = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await start(selected, picked.name, picked.uncensored || data.info.uncensored, meteredDownloads);
      onDone();
      toast(t.models.started, 'ok');
    } catch {
      toast(localModels ? t.models.errors.FAILED : t.models.web, 'error');
      onDone();
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Txt size="caption" tone="muted" selectable>{picked.repo}</Txt>
      {picked.uncensored || data.info.uncensored ? <Txt tone="warn">{t.models.uncensored}. {t.models.uncensoredNote}</Txt> : null}
      {best ? null : <Txt tone="danger">{t.models.noneFits}</Txt>}
      <Txt size="caption" tone="muted">{t.models.versionsNote}</Txt>
      <View className="gap-2" accessibilityRole="radiogroup" accessibilityLabel={t.models.versions}>
        {data.files.map((f) => {
          const owned = have(f);
          const fit = fitFor(f.size, device, { architecture, installed: owned });
          const enabled = canInstall(fit) && !owned;
          const on = selected?.path === f.path;
          const verdict = owned ? t.models.alreadyInstalled : t.models.fit[fit];
          return (
            <Pressable
              key={f.path} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !enabled }} accessibilityLabel={`${f.quant}, ${formatSize(f.size, locale)}. ${verdict}`}
              disabled={!enabled} onPress={() => setChosen(f)} className={`min-h-[56px] gap-1 rounded-xl border px-4 py-2.5 ${on ? 'border-accent bg-raised' : 'border-line bg-surface'} ${enabled || owned ? '' : 'opacity-60'}`}
            >
              <View className="flex-row items-center justify-between gap-3">
                <Txt weight="semibold" className="shrink">{f.quant}</Txt>
                <Txt tone="muted">{formatSize(f.size, locale)}</Txt>
              </View>
              <View className="flex-row flex-wrap gap-x-4 gap-y-1">
                <Badge tone={owned ? 'ok' : fitTones[fit]} label={verdict} />
                {f.path === best?.path ? <Txt size="caption" weight="medium" tone="accent">{t.models.best}</Txt> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Checkbox label={t.models.metered} checked={meteredDownloads} onChange={(v) => set({ meteredDownloads: v })} />
      <Button icon={Download} loading={busy} disabled={!selected || active || have(selected)} label={selected ? fill(t.models.download, { size: formatSize(selected.size, locale) }) : t.models.noneFits} onPress={() => void download()} />
      {page}
    </>
  );
}

function AnswerSettings() {
  const t = useT();
  const { colors } = useTheme();
  const { temperature, maxTokens, contextSize, thinking, set } = useSettings();
  return (
    <Section title={t.models.answer}>
      <Choice label={t.models.temperature} value={String(temperature)} onChange={(v) => set({ temperature: Number(v) })} options={[{ value: '0.2', label: t.models.precise }, { value: '0.7', label: t.models.balanced }, { value: '1', label: t.models.creative }]} />
      <Choice label={t.models.length} value={String(maxTokens)} onChange={(v) => set({ maxTokens: Number(v) })} options={[{ value: '512', label: t.models.short }, { value: '1024', label: t.models.medium }, { value: '2048', label: t.models.long }]} />
      <View className="gap-2">
        <Choice label={t.models.context} value={String(contextSize)} onChange={(v) => set({ contextSize: Number(v) })} options={[{ value: '2048', label: '2K' }, { value: '4096', label: '4K' }, { value: '8192', label: '8K' }]} />
        <Txt size="caption" tone="muted">{t.models.contextNote}</Txt>
      </View>
      <Rows>
        <Row title={t.models.reasoning} detail={t.models.reasoningNote} right={<Switch accessibilityLabel={t.models.reasoning} value={thinking} trackColor={{ true: colors.accent, false: colors.line }} thumbColor={colors.ink} onValueChange={(v) => set({ thinking: v })} />} />
      </Rows>
    </Section>
  );
}
