import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, View, Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { Txt } from './Txt';

interface Props {
  title?: string;
  compact?: boolean;
  back?: boolean;
  /** Telas dentro das abas: a barra de abas já cuida da margem inferior. */
  tab?: boolean;
  footer?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  children: ReactNode;
}

export function Screen({ title, compact = false, back, tab, footer, onRefresh, refreshing = false, children }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = tab ? 24 : insets.bottom + 24;
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 900;
  const contentWidth = { width: '100%' as const, maxWidth: desktop ? (compact ? 660 : 1180) : undefined, alignSelf: 'center' as const };
  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      {title ? (
        <View className="min-h-[60px] flex-row items-center gap-1 px-4" style={contentWidth}>
          {back ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.back}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              className="-ml-2 h-12 w-12 items-center justify-center rounded-full active:bg-raised"
            >
              <ArrowLeft size={24} color={colors.ink} />
            </Pressable>
          ) : null}
          <Txt heading size="title" weight="semibold" className="shrink" numberOfLines={2}>{title}</Txt>
        </View>
      ) : null}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...contentWidth, flexGrow: 1, paddingHorizontal: desktop ? 28 : 16, paddingTop: desktop ? 24 : 8, paddingBottom: footer ? 16 : bottom, gap: 24 }}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} colors={[colors.accent]} progressBackgroundColor={colors.surface} /> : undefined}
      >
        {children}
      </ScrollView>
      {footer ? <View className="gap-2 border-t border-line px-4 pt-3" style={{ ...contentWidth, paddingBottom: bottom - 12 }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}
