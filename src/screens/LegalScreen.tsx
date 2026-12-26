import { View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import type { LegalDoc } from '@/i18n/legal';
import { useSettings, type Lang } from '@/store/settings';

export function LegalScreen({ doc }: { doc: Record<Lang, LegalDoc> }) {
  const { title, intro, sections } = doc[useSettings((s) => s.lang)];
  return (
    <Screen back title={title}>
      <Txt tone="muted">{intro}</Txt>
      {sections.map((s) => (
        <View key={s.heading} className="gap-2.5">
          <Txt heading size="lead" weight="semibold">{s.heading}</Txt>
          {s.items.map((item) => (
            <View key={item} className="flex-row gap-2.5">
              <Txt tone="accent">•</Txt>
              <Txt className="flex-1">{item}</Txt>
            </View>
          ))}
        </View>
      ))}
    </Screen>
  );
}
