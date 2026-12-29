import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card, Section } from '@/components/Card';
import { Choice } from '@/components/Choice';
import { Cpu, Database, ExternalLink, FileText, Fingerprint, KeyRound, MessageSquare, ScrollText, ShieldCheck, SlidersHorizontal, Trash2 } from '@/components/icons';
import { Input } from '@/components/Input';
import { MultiChoice } from '@/components/MultiChoice';
import { Row, Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { Txt, type Tone } from '@/components/Txt';
import { useStatus } from '@/hooks/queries';
import { fill, useLocale, useT } from '@/i18n';
import { apiDetail } from '@/i18n/api-detail';
import { keyFor, PROVIDERS, testProvider } from '@/services/api';
import { authenticate, canLock } from '@/services/biometrics';
import { modelName, ProviderError, states, SUGGESTED_MODELS, type Provider } from '@/services/providers';
import { secure } from '@/services/secure';
import { PURPOSES } from '@/services/types';
import { useBases } from '@/store/bases';
import { useChat } from '@/store/chat';
import { useHistory } from '@/store/history';
import { useModels } from '@/store/models';
import { findPrompt, usePrompts } from '@/store/prompts';
import { useSettings, type Lang, type ThemeChoice } from '@/store/settings';
import { toast } from '@/store/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { openUrl } from '@/utils/open-url';

const links: Record<Provider, string> = {
  gemini: 'https://aistudio.google.com/apikey',
  search: 'https://aistudio.google.com/apikey',
  vision: 'https://console.cloud.google.com/apis/library/vision.googleapis.com',
  brave: 'https://api-dashboard.search.brave.com/',
  transparency: 'https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email',
  datajud: 'https://datajud-wiki.cnj.jus.br/api-publica/acesso/',
  hibp: 'https://haveibeenpwned.com/API/Key',
};
type Sheet = Provider | 'models' | 'wipe' | 'encryptedOff' | 'chatsOff' | null;

const forget = (p: Provider): void => {
  delete states[p];
  if (p === 'gemini') delete states.search;
};

export default function SettingsScreen() {
  const t = useT();
  const s = useSettings();
  const { colors } = useTheme();
  const historyFault = useHistory((h) => h.fault);
  const chatFault = useChat((c) => c.fault);
  const installed = useModels((m) => m.installed);
  const { defaultId } = usePrompts();
  const bases = useBases((b) => b.bases);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  const status = useStatus();
  const locale = useLocale();
  const client = useQueryClient();
  const close = () => { if (!busy) setSheet(null); };

  /** Uma ação por vez; a mensagem de erro é sempre a da própria ação. */
  const act = async (fn: () => Promise<void>, failed: string) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch { toast(failed, 'error'); } finally {
      setBusy(false);
      void client.invalidateQueries({ queryKey: ['status'] });
    }
  };

  const toggleLock = (value: boolean) => act(async () => {
    if (!(await canLock())) return toast(t.settings.biometricMissing, 'error');
    if (!(await authenticate(t.lock.prompt, t.common.cancel))) return toast(t.settings.authFailed, 'error');
    s.set({ biometricLock: value });
  }, t.settings.authFailed);

  const enableEncrypted = () => act(async () => {
    s.set({ persistHistory: true });
    await useHistory.getState().restore();
    if (useHistory.getState().fault) {
      s.set({ persistHistory: false });
      throw new Error('DATABASE');
    }
  }, t.settings.encryptedFailed);

  const disableEncrypted = () => act(async () => {
    setSheet(null);
    s.set({ persistHistory: false });
    await useHistory.getState().clear();
  }, t.history.clearFailed);

  const enableChats = () => act(async () => {
    s.set({ persistChats: true });
    await useChat.getState().restore();
    if (useChat.getState().fault) {
      s.set({ persistChats: false });
      throw new Error('DATABASE');
    }
  }, t.settings.encryptedFailed);

  const disableChats = () => act(async () => {
    setSheet(null);
    s.set({ persistChats: false });
    await useChat.getState().clear();
  }, t.history.clearFailed);

  /** Cada parte é apagada mesmo que outra falhe: uma chave nunca sobra por causa do banco. */
  const wipe = () => act(async () => {
    setSheet(null);
    s.set({ persistHistory: false, persistChats: false, analysisCount: 0 });
    const results = await Promise.allSettled([
      useHistory.getState().clear(), useChat.getState().clear(), secure.remove('geminiKey'), secure.remove('visionKey'), secure.remove('braveKey'),
      secure.remove('transparencyKey'), secure.remove('datajudKey'), secure.remove('hibpKey'),
    ]);
    PROVIDERS.forEach(forget);
    if (results.some((r) => r.status === 'rejected')) throw new Error('WIPE');
    toast(t.settings.wiped, 'ok');
  }, t.settings.wipeFailed);

  const provider = PROVIDERS.find((p) => p === sheet);
  return (
    <Screen tab title={t.settings.title}>
      <Card className="flex-row items-center gap-3">
        <ShieldCheck size={24} color={colors.accent} />
        <Txt tone="muted" className="flex-1">{t.settings.independent}</Txt>
      </Card>

      <Section title={t.settings.ai}>
        <Rows>
          <Row icon={Cpu} title={t.settings.localModels} detail={installed.length ? installed.map((m) => m.name).join(', ') : t.settings.localNone} onPress={() => router.push('/models')} />
          <Row icon={ScrollText} title={t.settings.prompts} detail={findPrompt(defaultId).name} onPress={() => router.push('/prompts')} />
        </Rows>
      </Section>

      <Section title={t.settings.data}>
        <Rows>
          <Row icon={Database} title={t.bases.title} detail={bases.length ? bases.map((b) => b.name).join(', ') : t.bases.none} onPress={() => router.push('/bases')} />
        </Rows>
      </Section>

      <Section title={t.settings.integrations}>
        <Txt tone="muted" size="caption">{t.settings.integrationsNote}</Txt>
        <Rows>
          {PROVIDERS.map((p) => {
            const api = status.data?.apis[p];
            return <Row key={p} icon={KeyRound} title={t.apis[p]} detail={api && [t.apis[api.state], apiDetail(t, api, locale)].filter(Boolean).join('. ')} onPress={() => setSheet(p)} />;
          })}
          <Row icon={SlidersHorizontal} title={t.settings.models} detail={s.fastModel === s.deepModel ? s.fastModel : `${s.fastModel}, ${s.deepModel}`} onPress={() => setSheet('models')} />
        </Rows>
      </Section>

      <Section title={t.settings.preferences}>
        <Choice<ThemeChoice> label={t.settings.theme} value={s.theme} onChange={(theme) => s.set({ theme })} options={[{ value: 'dark', label: t.settings.dark }, { value: 'light', label: t.settings.light }, { value: 'system', label: t.settings.system }]} />
        <Choice<Lang> label={t.settings.language} value={s.lang} onChange={(lang) => s.set({ lang })} options={[{ value: 'pt', label: 'Português' }, { value: 'en', label: 'English' }]} />
        <MultiChoice required label={t.settings.purpose} value={s.purposes} onChange={(purposes) => s.set({ purposes })} options={PURPOSES.map((p) => ({ value: p, label: t.purpose[p] }))} />
      </Section>

      <Section title={t.settings.security}>
        <Rows>
          {Platform.OS === 'web' ? <Row title={t.settings.web} detail={t.settings.webNote} /> : [
            <Row
              key="lock" icon={Fingerprint} title={t.settings.biometric} detail={t.settings.biometricNote}
              right={<Switch accessibilityLabel={t.settings.biometric} value={s.biometricLock} disabled={busy} trackColor={{ true: colors.accent, false: colors.line }} thumbColor={colors.ink} onValueChange={(v) => void toggleLock(v)} />}
            />,
            <Row
              key="db" icon={Database} title={t.settings.encrypted} detail={t.settings.encryptedNote}
              right={<Switch accessibilityLabel={t.settings.encrypted} value={s.persistHistory} disabled={busy} trackColor={{ true: colors.accent, false: colors.line }} thumbColor={colors.ink} onValueChange={(v) => (v ? void enableEncrypted() : setSheet('encryptedOff'))} />}
            />,
            <Row
              key="chats" icon={MessageSquare} title={t.settings.chats} detail={t.settings.chatsNote}
              right={<Switch accessibilityLabel={t.settings.chats} value={s.persistChats} disabled={busy} trackColor={{ true: colors.accent, false: colors.line }} thumbColor={colors.ink} onValueChange={(v) => (v ? void enableChats() : setSheet('chatsOff'))} />}
            />,
          ]}
          <Row icon={Trash2} title={t.settings.wipe} tone="danger" onPress={() => setSheet('wipe')} />
        </Rows>
        {historyFault || chatFault ? <Txt tone="danger">{t.history.fault}</Txt> : null}
      </Section>

      <Section title={t.settings.about}>
        <Rows>
          <Row icon={FileText} title={t.settings.ethics} onPress={() => router.push('/ethics')} />
          <Row icon={FileText} title={t.settings.privacy} onPress={() => router.push('/privacy')} />
        </Rows>
        <Txt tone="muted" size="caption">OSINT Radar Mobile {Constants.expoConfig?.version}</Txt>
      </Section>

      <BottomSheet visible={provider !== undefined} title={provider ? t.apis[provider] : ''} onClose={close}>
        {provider ? <ProviderForm key={provider} provider={provider} busy={busy} setBusy={setBusy} /> : null}
      </BottomSheet>
      <BottomSheet visible={sheet === 'models'} title={t.settings.models} onClose={close}>
        <ModelsForm onSaved={() => { setSheet(null); toast(t.settings.modelsSaved, 'ok'); }} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'wipe'} title={t.settings.wipeTitle} onClose={close}>
        <Txt tone="muted">{t.settings.wipeNote}</Txt>
        <Button variant="danger" label={t.settings.wipe} onPress={() => void wipe()} />
        <Button variant="ghost" label={t.common.cancel} onPress={close} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'encryptedOff'} title={t.settings.encryptedOffTitle} onClose={close}>
        <Txt tone="muted">{t.settings.encryptedOff}</Txt>
        <Button variant="danger" label={t.settings.turnOff} onPress={() => void disableEncrypted()} />
        <Button variant="ghost" label={t.common.cancel} onPress={close} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'chatsOff'} title={t.settings.chatsOffTitle} onClose={close}>
        <Txt tone="muted">{t.settings.chatsOff}</Txt>
        <Button variant="danger" label={t.settings.turnOff} onPress={() => void disableChats()} />
        <Button variant="ghost" label={t.common.cancel} onPress={close} />
      </BottomSheet>
    </Screen>
  );
}

/** As mensagens ficam dentro da folha: um aviso flutuante apareceria atrás dela. */
function ProviderForm({ provider, busy, setBusy }: { provider: Provider; busy: boolean; setBusy: (v: boolean) => void }) {
  const t = useT();
  const locale = useLocale();
  const client = useQueryClient();
  const api = useStatus().data?.apis[provider];
  const [key, setKey] = useState('');
  const [message, setMessage] = useState<{ text: string; tone: Tone } | null>(null);
  const hasKey = api !== undefined && api.state !== 'not_configured';

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ text: await fn(), tone: 'ok' });
    } catch (e) {
      setMessage({ text: e instanceof ProviderError ? t.apis.reasons[e.code] : t.settings.failed, tone: 'danger' });
    } finally {
      await client.invalidateQueries({ queryKey: ['status'] });
      setBusy(false);
    }
  };
  const save = () => {
    // A página do CNJ mostra a chave depois da palavra "APIKey".
    const value = key.trim().replace(/^(?:Authorization:\s*)?APIKey\s+/i, '');
    if (!/^[A-Za-z0-9._+/=-]{15,250}$/.test(value)) return setMessage({ text: t.settings.keyInvalid, tone: 'danger' });
    return run(async () => {
      await secure.set(keyFor[provider], value);
      forget(provider);
      // Quem cadastra o Gemini sem ter outro modelo em uso já pode conversar.
      if (provider === 'gemini' && useModels.getState().engine === 'none') useModels.getState().setEngine('gemini');
      setKey('');
      return t.settings.keySaved;
    });
  };

  return (
    <>
      {api ? <Txt tone="muted">{[t.apis[api.state], apiDetail(t, api, locale)].filter(Boolean).join('. ')}</Txt> : null}
      <View className="gap-2">
        <Button variant="secondary" icon={ExternalLink} label={t.settings.openSite} onPress={() => void openUrl(links[provider]).then((ok) => { if (!ok) setMessage({ text: fill(t.settings.siteFailed, { url: links[provider] }), tone: 'danger' }); })} />
        <Txt tone="muted" size="caption">{t.settings.siteHelp[provider]}</Txt>
      </View>
      {provider === 'search' ? null : (
        <>
          <Input label={t.settings.newKey} value={key} onChangeText={setKey} secureTextEntry autoComplete="off" importantForAutofill="no" mono />
          <Button label={t.common.save} disabled={!key.trim() || busy} onPress={() => void save()} />
        </>
      )}
      <Button variant="secondary" label={t.settings.test} disabled={!hasKey || busy} loading={busy} onPress={() => void run(async () => { await testProvider(provider); return t.settings.testOk; })} />
      {message ? <Txt tone={message.tone} accessibilityLiveRegion="polite">{message.text}</Txt> : <Txt tone="muted" size="caption">{hasKey ? t.settings.untestedNote : t.settings.missingKey}</Txt>}
      {provider !== 'search' && hasKey ? (
        <Button variant="danger" label={t.settings.removeKey} disabled={busy} onPress={() => void run(async () => { await secure.remove(keyFor[provider]); forget(provider); if (provider === 'gemini' && useModels.getState().engine === 'gemini') useModels.getState().setEngine('none'); return t.settings.keyRemoved; })} />
      ) : null}
    </>
  );
}

function ModelsForm({ onSaved }: { onSaved: () => void }) {
  const t = useT();
  const { fastModel, deepModel, fallbackModel, set } = useSettings();
  const [draft, setDraft] = useState({ fastModel, deepModel, fallbackModel });
  const [invalid, setInvalid] = useState<string | null>(null);
  const fields = [['fastModel', t.settings.modelFast], ['deepModel', t.settings.modelDeep], ['fallbackModel', t.settings.modelFallback]] as const;
  const save = () => {
    for (const [name] of fields) {
      try { modelName(draft[name].trim()); } catch { return setInvalid(name); }
    }
    set({ fastModel: draft.fastModel.trim(), deepModel: draft.deepModel.trim(), fallbackModel: draft.fallbackModel.trim() });
    onSaved();
  };
  return (
    <>
      {fields.map(([name, label]) => (
        <View key={name} className="gap-2">
          <Input label={label} value={draft[name]} error={invalid === name ? t.apis.reasons.INVALID_MODEL : undefined} onChangeText={(v) => setDraft({ ...draft, [name]: v })} mono />
          <Choice hideLabel label={label} value={draft[name]} onChange={(v) => setDraft({ ...draft, [name]: v })} options={SUGGESTED_MODELS.map((m) => ({ value: m, label: m.replace('gemini-', '') }))} />
        </View>
      ))}
      <Txt tone="muted" size="caption">{t.settings.modelsNote}</Txt>
      <Button label={t.common.save} onPress={save} />
    </>
  );
}
