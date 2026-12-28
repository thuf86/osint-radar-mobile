import { Platform, useWindowDimensions } from 'react-native';
import { Tabs } from 'expo-router';
import { History, MessageSquare, Radar, SlidersHorizontal } from '@/components/icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export default function TabsLayout() {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 1000;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarPosition: desktop ? 'left' : 'bottom',
        tabBarVariant: desktop ? 'material' : 'uikit',
        tabBarLabelPosition: desktop ? 'beside-icon' : 'below-icon',
        tabBarStyle: desktop ? { backgroundColor: colors.surface, width: 230, minWidth: 230, maxWidth: 230, borderRightColor: colors.line, paddingTop: 28 } : { backgroundColor: colors.surface, borderTopColor: colors.line, height: 64 + insets.bottom, paddingTop: 6, paddingBottom: insets.bottom + 6 },
        tabBarLabelStyle: { fontFamily: 'Plex-Medium', fontSize: 12 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t.tabs.chat, tabBarIcon: ({ color }) => <MessageSquare size={23} color={color as string} /> }} />
      <Tabs.Screen name="tools" options={{ title: t.tabs.dashboard, tabBarIcon: ({ color }) => <Radar size={23} color={color as string} /> }} />
      <Tabs.Screen name="history" options={{ title: t.tabs.history, tabBarIcon: ({ color }) => <History size={23} color={color as string} /> }} />
      <Tabs.Screen name="settings" options={{ title: t.tabs.settings, tabBarIcon: ({ color }) => <SlidersHorizontal size={23} color={color as string} /> }} />
    </Tabs>
  );
}
