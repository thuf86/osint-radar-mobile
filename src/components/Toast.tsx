import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/store/toast';
import { Txt } from './Txt';

const borders = { info: 'border-line', ok: 'border-ok', error: 'border-danger' };

export function ToastHost() {
  const { current, hide } = useToast();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(hide, Math.max(3500, current.text.length * 70));
    return () => clearTimeout(timer);
  }, [current, hide]);
  if (!current) return null;
  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 px-4" style={{ bottom: insets.bottom + 76 }}>
      <Animated.View key={current.id} entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(150)}>
        <Pressable
          onPress={hide}
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          className={`rounded-xl border bg-raised px-4 py-3.5 ${borders[current.tone]}`}
        >
          <Txt>{current.text}</Txt>
        </Pressable>
      </Animated.View>
    </View>
  );
}
