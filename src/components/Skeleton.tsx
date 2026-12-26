import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/reduced-motion';

export function Skeleton({ height = 20, width = '100%' }: { height?: number; width?: number | `${number}%` }) {
  const t = useT();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(0.9)).current;
  useEffect(() => {
    if (reduced) return;
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.4, duration: 800, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.9, duration: 800, useNativeDriver: true }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [reduced, opacity]);
  return <Animated.View accessibilityLabel={t.common.loading} style={{ height, width, borderRadius: 8, backgroundColor: colors.raised, opacity }} />;
}
