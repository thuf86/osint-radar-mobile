import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Txt, type Tone } from './Txt';

const variants: Record<string, { box: string; tone: Tone }> = {
  primary: { box: 'bg-accent active:opacity-80', tone: 'on-accent' },
  secondary: { box: 'bg-raised active:opacity-70', tone: 'ink' },
  ghost: { box: 'active:bg-raised', tone: 'accent' },
  danger: { box: 'border border-danger active:bg-raised', tone: 'danger' },
};

interface Props {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

export function Button({ label, onPress, variant = 'primary', icon: Icon, loading, disabled, className = '' }: Props) {
  const { colors } = useTheme();
  const { box, tone } = variants[variant]!;
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      className={`min-h-[52px] flex-row items-center justify-center gap-2 rounded-xl px-5 py-3 ${box} ${disabled ? 'opacity-50' : ''} ${className}`}
    >
      {loading ? <ActivityIndicator color={colors[tone]} /> : Icon ? <Icon size={20} color={colors[tone]} /> : null}
      <Txt weight="semibold" tone={tone} className="shrink text-center">{label}</Txt>
    </Pressable>
  );
}
