import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, View, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/i18n';
import { ThemeScope } from '@/theme/ThemeProvider';
import { Txt } from './Txt';

interface Props {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Animação só a do próprio Modal: mover a folha por conta própria deslocava a área de toque dos botões. */
export function BottomSheet({ visible, title, onClose, children }: Props) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 900;
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      <ThemeScope>
        <KeyboardAvoidingView behavior="padding" className={desktop ? "flex-1 justify-center" : "flex-1 justify-end"}>
          <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(4,9,20,0.65)' }}>
            <Pressable className="flex-1" accessibilityRole="button" accessibilityLabel={t.common.close} onPress={onClose} />
          </View>
          <View style={{ maxHeight: '88%', width: '100%', maxWidth: desktop ? 600 : undefined, alignSelf: 'center' }} accessibilityViewIsModal>
            <View className={desktop ? "rounded-3xl bg-bg px-5 pt-6" : "rounded-t-3xl bg-bg px-5 pt-6"} style={{ paddingBottom: insets.bottom + 20 }}>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16 }}>
                <Txt heading size="title" weight="semibold">{title}</Txt>
                {children}
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </ThemeScope>
    </Modal>
  );
}
