import assert from 'node:assert/strict';
import { test } from 'node:test';
import { palette, toRgbTriplet, type ColorToken, type ThemeName } from './tokens.ts';

const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = toRgbTriplet(hex).split(' ').map((v) => {
    const c = Number(v) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const texts: ColorToken[] = ['ink', 'muted', 'accent', 'ok', 'warn', 'danger'];
const backgrounds: ColorToken[] = ['bg', 'surface', 'raised'];

for (const theme of ['dark', 'light'] as ThemeName[]) {
  test(`contraste AA (4,5:1) no tema ${theme}`, () => {
    const p = palette[theme];
    for (const t of texts) for (const b of backgrounds) {
      assert.ok(contrast(p[t], p[b]) >= 4.5, `${t} sobre ${b}: ${contrast(p[t], p[b]).toFixed(2)}`);
    }
    assert.ok(contrast(p['on-accent'], p.accent) >= 4.5, 'on-accent sobre accent');
  });
}
