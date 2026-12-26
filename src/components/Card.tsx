import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Txt } from './Txt';

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <View className={`rounded-2xl bg-surface p-4 ${className}`}>{children}</View>
);

export const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <View className="gap-3">
    <View className="min-h-[32px] flex-row items-center justify-between gap-3">
      <Txt heading size="lead" weight="semibold" className="shrink">{title}</Txt>
      {action}
    </View>
    {children}
  </View>
);
