import { useMutation } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from '@/components/Button';
import { Card, Section } from '@/components/Card';
import { Checkbox } from '@/components/Checkbox';
import { ExternalLink, KeyRound } from '@/components/icons';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { useStatus } from '@/hooks/queries';
import { fill, useLocale, useT } from '@/i18n';
import { ProviderError } from '@/services/providers';
import { breachLink, emailBreaches, findBreaches, pwnedCount, type Breach } from '@/services/public-data';
import { secure } from '@/services/secure';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { openUrl } from '@/utils/open-url';

export default function BreachesScreen() {
  const t = useT();
  const locale = useLocale();
  const [password, setPassword] = useState('');
  const [service, setService] = useState('');
  const [email, setEmail] = useState('');
  const [own, setOwn] = useState(false);
  const hasKey = useStatus().data?.apis.hibp.state !== 'not_configured';
  const why = (e: unknown) => t.apis.reasons[e instanceof ProviderError ? e.code : 'UNKNOWN'];

  const pass = useMutation({ mutationFn: pwnedCount });
  // A senha sai da memória da tela antes da consulta: só o código segue adiante.
  const checkPassword = async () => {
    const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA1, password);
    setPassword('');
    pass.mutate(hash);
  };
  const find = useMutation({ mutationFn: findBreaches });
  const mine = useMutation({ mutationFn: async (address: string) => {
    const key = await secure.get('hibpKey');
    if (!key) throw new ProviderError(401, 'AUTH_INVALID');
    return emailBreaches(address, key);
  } });
  const validEmail = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email.trim());

  return (
    <Screen back title={t.breaches.title}>
      <Section title={t.breaches.password}>
        <Txt tone="muted">{t.breaches.passwordNote}</Txt>
        <Input label={t.breaches.passwordLabel} value={password} onChangeText={(v) => { setPassword(v); if (v) pass.reset(); }} secureTextEntry autoComplete="off" importantForAutofill="no" maxLength={200} />
        <Button label={t.breaches.check} loading={pass.isPending} disabled={!password} onPress={() => void checkPassword()} />
        {pass.data === undefined ? null : pass.data
          ? <Txt tone="danger" accessibilityLiveRegion="polite">{fill(t.breaches.pwned, { n: pass.data.toLocaleString(locale) })}</Txt>
          : <Txt tone="ok" accessibilityLiveRegion="polite">{t.breaches.safe}</Txt>}
        {pass.isError ? <Txt tone="danger">{why(pass.error)}</Txt> : null}
      </Section>

      <Section title={t.breaches.service}>
        <Txt tone="muted">{t.breaches.serviceNote}</Txt>
        <Input label={t.breaches.serviceLabel} hint={t.breaches.serviceHint} value={service} onChangeText={setService} returnKeyType="search" onSubmitEditing={() => { if (service.trim()) find.mutate(service); }} maxLength={100} />
        <Button label={t.bases.search} loading={find.isPending} disabled={!service.trim()} onPress={() => find.mutate(service)} />
        {find.isError ? <Txt tone="danger">{why(find.error)}</Txt> : null}
        {find.data ? find.data.length ? <List items={find.data} /> : <Txt tone="muted">{t.breaches.none}</Txt> : null}
      </Section>

      <Section title={t.breaches.email}>
        {hasKey ? (
          <>
            <Input label={t.breaches.emailLabel} value={email} onChangeText={(v) => { setEmail(v); setOwn(false); mine.reset(); }} keyboardType="email-address" maxLength={200} />
            <Checkbox label={t.breaches.own} checked={own} onChange={setOwn} />
            <Button label={t.breaches.check} loading={mine.isPending} disabled={!own || !validEmail} onPress={() => mine.mutate(email.trim())} />
            {mine.isError ? <Txt tone="danger">{why(mine.error)}</Txt> : null}
            {mine.data ? mine.data.length ? <><Txt tone="danger">{fill(t.breaches.emailFound, { n: mine.data.length })}</Txt><List items={mine.data} /></> : <Txt tone="ok">{t.breaches.emailSafe}</Txt> : null}
          </>
        ) : (
          <>
            <Txt tone="muted">{t.breaches.emailKey}</Txt>
            <Button variant="secondary" icon={KeyRound} label={t.tools.openSettings} onPress={() => router.navigate('/settings')} />
          </>
        )}
      </Section>
      <Txt size="caption" tone="muted">{t.breaches.credit}</Txt>
    </Screen>
  );
}

function List({ items }: { items: Breach[] }) {
  const t = useT();
  const locale = useLocale();
  const { colors } = useTheme();
  const lang = useSettings((s) => s.lang);
  return (
    <Card className="gap-1">
      {items.slice(0, 30).map((b) => {
        const l = breachLink(b, { t, lang, locale });
        return (
          <Pressable key={b.Name} accessibilityRole="link" accessibilityLabel={`${l.title}. ${l.snippet ?? ''}`} onPress={() => void openUrl(l.url)} className="min-h-[52px] flex-row items-center gap-3 py-2 active:opacity-60">
            <View className="flex-1"><Txt weight="medium">{l.title}</Txt><Txt size="caption" tone="muted">{l.snippet}</Txt></View>
            <ExternalLink size={16} color={colors.muted} />
          </Pressable>
        );
      })}
    </Card>
  );
}
