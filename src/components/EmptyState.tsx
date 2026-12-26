import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Radar } from './Radar';
import { Txt } from './Txt';

export const EmptyState = ({ title, text, action }: { title: string; text: string; action?: ReactNode }) => (
  <View className="flex-1 items-center justify-center gap-3 px-6 py-10">
    <Radar size={132} blips={false} />
    <Txt heading size="lead" weight="semibold" className="mt-3 text-center">{title}</Txt>
    <Txt tone="muted" className="text-center">{text}</Txt>
    {action ? <View className="mt-3">{action}</View> : null}
  </View>
);
