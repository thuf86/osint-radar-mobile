export type ThemeName = 'dark' | 'light';
export type ColorToken =
  | 'bg' | 'surface' | 'raised' | 'line' | 'ink' | 'muted' | 'accent' | 'on-accent' | 'ok' | 'warn' | 'danger';

/** Fonte única das cores. O contraste AA dos pares de texto é verificado em tokens.test.ts. */
export const palette: Record<ThemeName, Record<ColorToken, string>> = {
  dark: {
    bg: '#0F172A', surface: '#17213A', raised: '#202C49', line: '#33415F',
    ink: '#E6EDF6', muted: '#9FB0C6', accent: '#06B6D4', 'on-accent': '#06202A',
    ok: '#4ADE9B', warn: '#F5B544', danger: '#FF8A8A',
  },
  light: {
    bg: '#F3F6FA', surface: '#FFFFFF', raised: '#E8EEF5', line: '#C9D4E1',
    ink: '#0F172A', muted: '#4A5A70', accent: '#0B6E86', 'on-accent': '#FFFFFF',
    ok: '#0F7348', warn: '#8A5300', danger: '#B3261E',
  },
};

export const toRgbTriplet = (hex: string): string =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');

export const cssVariables = (theme: ThemeName): Record<string, string> =>
  Object.fromEntries(Object.entries(palette[theme]).map(([k, v]) => [`--${k}`, toRgbTriplet(v)]));
