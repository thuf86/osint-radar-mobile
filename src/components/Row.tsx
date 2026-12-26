import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Txt, type Tone } from './Txt';

interface Props {
  title: string;
  detail?: string;
  icon?: LucideIcon;
  tone?: Tone;
  right?: ReactNode;
  mono?: boolean;
  onPress?: () => void;
}

export function Row({ title, detail, icon: Icon, tone = 'ink', right, mono, onPress }: Props) {
  const { colors } = useTheme();
  const content = (
    <>
      {Icon ? <Icon size={21} color={tone === 'ink' ? colors.accent : colors[tone]} /> : null}
      <View className="flex-1">
        <Txt weight={mono ? 'mono' : 'medium'} tone={tone} numberOfLines={2}>{title}</Txt>
        {detail ? <Txt size="caption" tone="muted" numberOfLines={3}>{detail}</Txt> : null}
      </View>
      {right ?? (onPress ? <ChevronRight size={20} color={colors.muted} /> : null)}
    </>
  );
  const box = 'min-h-[56px] flex-row items-center gap-3.5 py-2.5';
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${title}. ${detail}` : title} onPress={onPress} className={`${box} active:opacity-60`}>
      {content}
    </Pressable>
  ) : (
    <View className={box}>{content}</View>
  );
}

/** Lista de linhas em um cartão, com divisórias só entre os itens. */
export const Rows = ({ children }: { children: ReactNode[] | ReactNode }) => {
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <View className="rounded-2xl bg-surface px-4 py-1">
      {items.map((child, i) => (
        <View key={i} className={i ? 'border-t border-line' : ''}>{child}</View>
      ))}
    </View>
  );
};
