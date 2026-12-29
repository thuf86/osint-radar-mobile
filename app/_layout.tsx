import '@/theme/global.css';
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexSans_400Regular } from '@expo-google-fonts/ibm-plex-sans/400Regular';
import { IBMPlexSans_500Medium } from '@expo-google-fonts/ibm-plex-sans/500Medium';
import { IBMPlexSans_600SemiBold } from '@expo-google-fonts/ibm-plex-sans/600SemiBold';
import { IBMPlexSans_700Bold } from '@expo-google-fonts/ibm-plex-sans/700Bold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LockGate } from '@/components/LockGate';
import { ToastHost } from '@/components/Toast';
import { TERMS_VERSION } from '@/i18n/legal';
import { useChat } from '@/store/chat';
import { useHistory } from '@/store/history';
import { useModels } from '@/store/models';
import { releaseModel } from '@/services/llm';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setKevStore } from '@/services/kev';
import { clearTempFiles } from '@/services/temp-files';
import { useSettings } from '@/store/settings';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync();
// 'always': tudo aqui funciona sem internet; quem depende de rede trata a própria falha.
setKevStore({ get: () => AsyncStorage.getItem('radar-kev-v1'), set: (v) => AsyncStorage.setItem('radar-kev-v1', v) });
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000, networkMode: 'always' }, mutations: { networkMode: 'always' } } });

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    'Plex-Regular': IBMPlexSans_400Regular,
    'Plex-Medium': IBMPlexSans_500Medium,
    'Plex-SemiBold': IBMPlexSans_600SemiBold,
    'Plex-Bold': IBMPlexSans_700Bold,
    'PlexMono-Regular': IBMPlexMono_400Regular,
  });
  const hydrated = useSettings((s) => s.hydrated);
  const ready = (fontsLoaded || fontError !== null) && hydrated;

  useEffect(() => {
    clearTempFiles();
  }, []);
  useEffect(() => { if (hydrated) { void useHistory.getState().restore(); void useChat.getState().restore(); } }, [hydrated]);
  useEffect(() => {
    // A lista de modelos é conferida com os arquivos do aparelho depois que o armazenamento é lido.
    const sync = () => { void useModels.getState().sync().catch(() => undefined); };
    if (useModels.persist.hasHydrated()) sync();
    const stop = useModels.persist.onFinishHydration(sync);
    const memory = AppState.addEventListener('memoryWarning', () => { if (!useChat.getState().busy) void releaseModel(); });
    return () => { stop(); memory.remove(); };
  }, []);
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <LockGate>
            <Navigator />
            <ToastHost />
          </LockGate>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

/** Aceite dos termos → acesso → app. Cada grupo só existe quando a condição é verdadeira. */
function Navigator() {
  const { colors } = useTheme();
  const accepted = useSettings((s) => s.acceptedTerms === TERMS_VERSION && s.purposes.length > 0);
  return (
    // Sem animação entre telas: no React Native 0.86 para Android ela pode travar a troca ou derrubar o app.
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'none' }}>
      <Stack.Protected guard={accepted}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="analysis/phone" />
        <Stack.Screen name="analysis/username" />
        <Stack.Screen name="analysis/image" />
        <Stack.Screen name="result/[id]" />
        <Stack.Screen name="models" />
        <Stack.Screen name="prompts" />
        <Stack.Screen name="bases" />
        <Stack.Screen name="breaches" />
      </Stack.Protected>
      <Stack.Protected guard={!accepted}>
        <Stack.Screen name="welcome" />
      </Stack.Protected>
      <Stack.Screen name="ethics" />
      <Stack.Screen name="privacy" />
    </Stack>
  );
}
