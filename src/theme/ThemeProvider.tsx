import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { vars } from 'nativewind';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Appearance, Platform, useColorScheme, View } from 'react-native';
import { useSettings } from '@/store/settings';
import { cssVariables, palette, type ColorToken, type ThemeName } from './tokens';

const styles = { dark: vars(cssVariables('dark')), light: vars(cssVariables('light')) };
const Context = createContext<{ name: ThemeName; colors: Record<ColorToken, string> }>({ name: 'dark', colors: palette.dark });

/** Cores em valor bruto, para ícones e SVG, que não aceitam classes. */
export const useTheme = () => useContext(Context);

/** Reaplica as variáveis de cor; necessário dentro de Modal, que tem árvore nativa própria. */
export function ThemeScope({ children, className = 'flex-1' }: { children: ReactNode; className?: string }) {
  const { name } = useTheme();
  return <View style={styles[name]} className={className}>{children}</View>;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const choice = useSettings((s) => s.theme);
  const device = useColorScheme();
  const name: ThemeName = choice === 'system' ? (device === 'light' ? 'light' : 'dark') : choice;
  // Barra de navegação, teclado e avisos do Android seguem o tema do app, não só o do aparelho.
  useEffect(() => { if (Platform.OS !== 'web') Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice); }, [choice]);
  useEffect(() => { void SystemUI.setBackgroundColorAsync(palette[name].bg); }, [name]);
  return (
    <Context.Provider value={{ name, colors: palette[name] }}>
      <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
      <ThemeScope className="flex-1 bg-bg">{children}</ThemeScope>
    </Context.Provider>
  );
}
