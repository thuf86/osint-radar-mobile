import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/Button';
import { Checkbox } from '@/components/Checkbox';
import { Choice } from '@/components/Choice';
import { MultiChoice } from '@/components/MultiChoice';
import { Radar } from '@/components/Radar';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { useT } from '@/i18n';
import { TERMS_VERSION } from '@/i18n/legal';
import { PURPOSES, type Purpose } from '@/services/types';
import { useSettings, type Lang } from '@/store/settings';

export default function WelcomeScreen() {
  const t = useT();
  const { lang, set, purposes: saved } = useSettings();
  const [accepted, setAccepted] = useState(false);
  const [purposes, setPurposes] = useState<Purpose[]>(saved);
  const ready = accepted && purposes.length > 0;

  return (
    <Screen compact
      footer={
        <>
          {ready ? null : <Txt size="caption" tone="muted" className="text-center">{t.welcome.mustAccept}</Txt>}
          <Button label={t.common.continue} disabled={!ready} onPress={() => set({ acceptedTerms: TERMS_VERSION, purposes })} />
        </>
      }
    >
      <View className="flex-row items-start justify-between pt-3">
        <Radar size={116} active />
        <View className="w-32">
          <Choice<Lang> hideLabel label={t.settings.language} value={lang} onChange={(v) => set({ lang: v })} options={[{ value: 'pt', label: 'PT' }, { value: 'en', label: 'EN' }]} />
        </View>
      </View>
      <View className="gap-3">
        <Txt heading size="display" weight="bold">{t.welcome.title}</Txt>
        <Txt tone="muted">{t.welcome.intro}</Txt>
      </View>
      <View className="gap-3 border-l-2 border-warn pl-4">
        {t.welcome.rules.map((rule) => <Txt key={rule}>{rule}</Txt>)}
      </View>
      <View className="-ml-5 items-start">
        <Button variant="ghost" label={t.welcome.readMore} onPress={() => router.push('/ethics')} />
        <Button variant="ghost" label={t.welcome.readPrivacy} onPress={() => router.push('/privacy')} />
      </View>
      <MultiChoice label={t.welcome.purpose} value={purposes} onChange={setPurposes} options={PURPOSES.map((p) => ({ value: p, label: t.purpose[p] }))} />
      <Checkbox label={t.welcome.accept} checked={accepted} onChange={setAccepted} />
    </Screen>
  );
}
