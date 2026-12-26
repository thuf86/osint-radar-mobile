import { Pressable, View } from 'react-native';
import { Check } from '@/components/icons';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { Txt } from './Txt';

interface Props<T extends string> {
  label: string;
  value: T[];
  options: { value: T; label: string }[];
  /** Mantém ao menos uma opção marcada. */
  required?: boolean;
  onChange: (v: T[]) => void;
}

/** Uma, várias ou todas as opções, sempre na ordem da lista. */
export function MultiChoice<T extends string>({ label, value, options, required = false, onChange }: Props<T>) {
  const t = useT();
  const { colors } = useTheme();
  const all = options.map((o) => o.value);
  const everything = all.every((v) => value.includes(v));
  const commit = (next: T[]) => { if (next.length || !required) onChange(all.filter((v) => next.includes(v))); };
  const chip = (key: string, text: string, selected: boolean, onPress: () => void, wide = false) => (
    <Pressable
      key={key}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={text}
      onPress={onPress}
      className={`min-h-[48px] flex-row items-center justify-center gap-2 rounded-xl border px-3 ${wide ? 'basis-full' : 'grow basis-[45%]'} ${selected ? 'border-accent bg-raised' : 'border-line bg-surface'}`}
    >
      {selected ? <Check size={17} strokeWidth={3} color={colors.accent} /> : null}
      <Txt weight={selected ? 'semibold' : 'regular'} tone={selected ? 'accent' : 'ink'}>{text}</Txt>
    </Pressable>
  );
  return (
    <View className="gap-2" accessibilityLabel={label}>
      <Txt size="caption" weight="medium" tone="muted">{label}</Txt>
      <View className="flex-row flex-wrap gap-2">
        {options.map((o) => {
          const selected = value.includes(o.value);
          return chip(o.value, o.label, selected, () => commit(selected ? value.filter((v) => v !== o.value) : [...value, o.value]));
        })}
        {chip('all', t.common.all, everything, () => commit(everything ? (required ? all.slice(0, 1) : []) : all), true)}
      </View>
    </View>
  );
}
