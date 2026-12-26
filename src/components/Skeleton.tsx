import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export function Skeleton({ height = 20, width = '100%' }: { height?: number; width?: number | `${number}%` }) {
  const t = useT();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0.9);
  useEffect(() => {
    if (!reduced) opacity.value = withRepeat(withTiming(0.4, { duration: 800 }), -1, true);
  }, [reduced, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      accessibilityLabel={t.common.loading}
      style={[{ height, width, borderRadius: 8, backgroundColor: colors.raised }, style]}
    />
  );
}
