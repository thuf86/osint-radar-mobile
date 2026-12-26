import { Pressable, View } from 'react-native';
import { Txt } from './Txt';

interface Props<T extends string> {
  label: string;
  hideLabel?: boolean;
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}

/** Escolha única com áreas de toque de 48 px. */
export function Choice<T extends string>({ label, hideLabel, value, options, onChange }: Props<T>) {
  return (
    <View className="gap-2" accessibilityRole="radiogroup" accessibilityLabel={label}>
      {hideLabel ? null : <Txt size="caption" weight="medium" tone="muted">{label}</Txt>}
      <View className="flex-row flex-wrap gap-2">
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={o.label}
              onPress={() => onChange(o.value)}
              className={`min-h-[48px] grow items-center justify-center rounded-xl border px-4 ${options.length === 4 ? 'basis-[45%]' : ''} ${selected ? 'border-accent bg-raised' : 'border-line bg-surface'}`}
            >
              <Txt weight={selected ? 'semibold' : 'regular'} tone={selected ? 'accent' : 'ink'}>{o.label}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
