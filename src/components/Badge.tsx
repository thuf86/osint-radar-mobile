import { Check, CircleAlert, CircleDashed, Minus, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Txt } from './Txt';

export type BadgeTone = 'ok' | 'warn' | 'danger' | 'muted';
const icons: Record<BadgeTone, LucideIcon> = { ok: Check, warn: CircleAlert, danger: CircleAlert, muted: Minus };

/** O ícone acompanha a cor, para a situação não depender só dela. */
export function Badge({ label, tone, pending }: { label: string; tone: BadgeTone; pending?: boolean }) {
  const { colors } = useTheme();
  const Icon = pending ? CircleDashed : icons[tone];
  return (
    <View className="shrink flex-row items-center gap-1.5">
      <Icon size={15} color={colors[tone]} />
      <Txt size="caption" weight="medium" tone={tone} className="shrink">{label}</Txt>
    </View>
  );
}
