import { File } from 'expo-file-system';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card, Section } from '@/components/Card';
import { Database, FolderInput, Search } from '@/components/icons';
import { Input } from '@/components/Input';
import { Row, Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { fill, useLocale, useT } from '@/i18n';
import { searchBase, type Line } from '@/services/bases-db';
import { decodeText, ImportError, MAX_BYTES, parseTable, screen, termsOf, type Refusal, type Screened } from '@/services/bases-import';
import { withExternalActivity } from '@/services/external-activity';
import { describeLine, useBases, type Base } from '@/store/bases';
import { toast } from '@/store/toast';
import { useTheme } from '@/theme/ThemeProvider';

/** Deixa a tela mostrar o aviso antes de um trabalho que ocupa o JavaScript. */
const breathe = () => new Promise<void>((resolve) => { setTimeout(resolve, 60); });

export default function BasesScreen() {
  const t = useT();
  const locale = useLocale();
  const { bases, add, remove } = useBases();
  const [reading, setReading] = useState(false);
  const [refused, setRefused] = useState<{ file: string; reason: Refusal } | null>(null);
  const [draft, setDraft] = useState<{ name: string; data: Screened } | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = bases.find((b) => b.id === openId);
  const count = (n: number) => n.toLocaleString(locale);

  const pick = async () => {
    setRefused(null);
    let name = '';
    try {
      const picked = await withExternalActivity(() => File.pickFileAsync({ mimeTypes: ['*/*'] }));
      if (picked.canceled) return;
      const file = picked.result;
      name = file.name;
      setReading(true);
      await breathe();
      if ((file.size ?? 0) > MAX_BYTES) throw new ImportError('TOO_BIG');
      if (/\.(?:xlsx?|ods|pdf|docx?|zip|rar|7z|gz|db|sqlite)$/i.test(name)) throw new ImportError('FORMAT');
      const data = screen(parseTable(name, decodeText(await file.bytes())));
      setDraft({ name: name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 60), data });
    } catch (e) {
      if (e instanceof ImportError) setRefused({ file: name, reason: e.reason });
      else toast(t.bases.failed, 'error');
    } finally {
      setReading(false);
    }
  };
  const save = async () => {
    if (!draft || saving !== null) return;
    setSaving(0);
    try {
      await add(draft.name, draft.data, (done) => setSaving(Math.round(done * 100)));
      setDraft(null);
      toast(t.bases.saved, 'ok');
    } catch {
      toast(t.bases.failed, 'error');
    } finally {
      setSaving(null);
    }
  };
  const erase = async (b: Base) => {
    setOpenId(null);
    try { await remove(b.id); toast(t.bases.removedBase, 'ok'); } catch { toast(t.settings.failed, 'error'); }
  };

  return (
    <Screen back title={t.bases.title}>
      <Card className="gap-3">
        <Txt tone="muted">{t.bases.intro}</Txt>
        <Txt size="caption" tone="muted">{t.bases.rules}</Txt>
      </Card>
      <Button icon={FolderInput} label={reading ? t.bases.reading : t.bases.add} loading={reading} onPress={() => void pick()} />
      {refused ? (
        <Card className="gap-1">
          <Txt weight="semibold">{refused.file}</Txt>
          <Txt tone="danger" accessibilityLiveRegion="polite">{t.bases.refused[refused.reason]}</Txt>
        </Card>
      ) : null}
      {bases.length ? (
        <Rows>
          {bases.map((b) => <Row key={b.id} icon={Database} title={b.name} detail={fill(t.bases.size, { n: count(b.rows), c: b.columns.length })} onPress={() => setOpenId(b.id)} />)}
        </Rows>
      ) : <Txt tone="muted">{t.bases.none}</Txt>}

      <BottomSheet visible={draft !== null} title={t.bases.add} onClose={() => { if (saving === null) setDraft(null); }}>
        {draft ? (
          <>
            <Input label={t.bases.name} hint={t.bases.nameHint} value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} maxLength={60} autoCapitalize="sentences" />
            <Txt weight="semibold">{fill(t.bases.ready, { n: count(draft.data.rows.length) })}</Txt>
            <View><Txt size="caption" tone="muted">{t.bases.columns}</Txt><Txt>{draft.data.columns.join(', ')}</Txt></View>
            {draft.data.removed.length ? (
              <View><Txt size="caption" tone="muted">{t.bases.removed}</Txt><Txt tone="warn">{draft.data.removed.map((c) => `${c.name} (${t.bases.kinds[c.kind]})`).join(', ')}</Txt></View>
            ) : null}
            {draft.data.masked ? <Txt size="caption" tone="warn">{fill(t.bases.masked, { n: count(draft.data.masked) })}</Txt> : null}
            {draft.data.truncated ? <Txt size="caption" tone="warn">{t.bases.truncated}</Txt> : null}
            <Button label={saving === null ? t.common.save : fill(t.bases.saving, { n: saving })} loading={saving !== null} disabled={!draft.name.trim()} onPress={() => void save()} />
          </>
        ) : null}
      </BottomSheet>
      <BottomSheet visible={opened !== undefined} title={opened?.name ?? ''} onClose={() => setOpenId(null)}>
        {opened ? <Details key={opened.id} base={opened} onRemove={() => void erase(opened)} /> : null}
      </BottomSheet>
    </Screen>
  );
}

function Details({ base, onRemove }: { base: Base; onRemove: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const { update } = useBases();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<{ total: number; lines: Line[] } | null>(null);
  const track = { true: colors.accent, false: colors.line };
  const find = async () => {
    if (!query.trim() || busy) return;
    setBusy(true);
    try { setFound(await searchBase(base.id, termsOf(query), 10)); } catch { toast(t.tools.baseFailed, 'error'); } finally { setBusy(false); }
  };
  return (
    <>
      <Txt tone="muted">{base.columns.join(', ')}</Txt>
      <Rows>
        <Row title={t.bases.inChat} right={<Switch accessibilityLabel={t.bases.inChat} value={base.enabled} trackColor={track} thumbColor={colors.ink} onValueChange={(enabled) => update(base.id, { enabled })} />} />
        <Row title={t.bases.cloud} detail={t.bases.cloudNote} right={<Switch accessibilityLabel={t.bases.cloud} value={base.cloud} trackColor={track} thumbColor={colors.ink} onValueChange={(cloud) => update(base.id, { cloud })} />} />
      </Rows>
      <Input label={t.bases.test} value={query} onChangeText={setQuery} returnKeyType="search" onSubmitEditing={() => void find()} />
      <Button variant="secondary" icon={Search} label={t.bases.search} loading={busy} disabled={!query.trim()} onPress={() => void find()} />
      {found && !found.lines.length ? <Txt tone="muted">{t.bases.noHits}</Txt> : null}
      {found?.lines.map((l) => (
        <View key={l.n} className="rounded-xl bg-raised p-3">
          <Txt size="caption" tone="muted">{fill(t.bases.line, { n: l.n })}</Txt>
          <Txt selectable>{describeLine(base, l.cells)}</Txt>
        </View>
      ))}
      <Section title={t.bases.removeBase}>
        <Txt size="caption" tone="muted">{t.bases.removeNote}</Txt>
        <Button variant="danger" label={t.bases.removeBase} onPress={onRemove} />
      </Section>
    </>
  );
}
