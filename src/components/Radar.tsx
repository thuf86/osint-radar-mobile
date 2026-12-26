import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

const point = (deg: number, r: number): string => {
  const a = (deg * Math.PI) / 180;
  return `${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)}`;
};

/** Marca do app. A varredura gira só quando `active` e respeita "reduzir movimento". */
export function Radar({ size = 160, active = false, blips = true }: { size?: number; active?: boolean; blips?: boolean }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const angle = useSharedValue(0);
  useEffect(() => {
    if (active && !reduced) angle.value = withRepeat(withTiming(360, { duration: 3200, easing: Easing.linear }), -1);
    return () => cancelAnimation(angle);
  }, [active, reduced, angle]);
  const sweep = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));

  return (
    <View style={{ width: size, height: size }} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        {[16, 31, 46].map((r) => <Circle key={r} cx={50} cy={50} r={r} fill="none" stroke={colors.line} strokeWidth={1} />)}
        <Line x1={4} y1={50} x2={96} y2={50} stroke={colors.line} strokeWidth={0.6} />
        <Line x1={50} y1={4} x2={50} y2={96} stroke={colors.line} strokeWidth={0.6} />
        {blips ? (
          <>
            <Circle cx={66} cy={27} r={2.4} fill={colors.warn} />
            <Circle cx={29} cy={58} r={1.8} fill={colors.accent} />
            <Circle cx={60} cy={73} r={1.6} fill={colors.accent} />
          </>
        ) : null}
      </Svg>
      <Animated.View style={[{ width: size, height: size }, sweep]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          {[0, 1, 2, 3].map((i) => (
            <Path key={i} d={`M50 50 L${point(-90 + i * 16, 46)} A46 46 0 0 1 ${point(-25, 46)} Z`} fill={colors.accent} opacity={0.09} />
          ))}
          <Path d={`M50 50 L${point(-25, 46)}`} stroke={colors.accent} strokeWidth={2} strokeLinecap="round" />
          <Circle cx={50} cy={50} r={3} fill={colors.accent} />
        </Svg>
      </Animated.View>
    </View>
  );
}
