import { Pressable, View } from 'react-native';
import { Check } from '@/components/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { Txt } from './Txt';

interface Props { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }

export function Checkbox({ label, hint, checked, disabled = false, onChange }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      className="min-h-[48px] flex-row items-center gap-3 py-1"
    >
      <View className={`h-7 w-7 items-center justify-center rounded-md border-2 ${checked ? 'border-accent bg-accent' : disabled ? 'border-line' : 'border-muted'}`}>
        {checked ? <Check size={18} strokeWidth={3} color={colors['on-accent']} /> : null}
      </View>
      <View className="flex-1">
        <Txt tone={disabled ? 'muted' : 'ink'}>{label}</Txt>
        {hint ? <Txt size="caption" tone="muted">{hint}</Txt> : null}
      </View>
    </Pressable>
  );
}
