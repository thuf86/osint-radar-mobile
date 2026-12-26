import { Check } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Txt } from './Txt';

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      className="min-h-[48px] flex-row items-center gap-3 py-1"
    >
      <View className={`h-7 w-7 items-center justify-center rounded-md border-2 ${checked ? 'border-accent bg-accent' : 'border-muted'}`}>
        {checked ? <Check size={18} strokeWidth={3} color={colors['on-accent']} /> : null}
      </View>
      <Txt className="flex-1">{label}</Txt>
    </Pressable>
  );
}
