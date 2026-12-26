const c = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    // As classes font-* escolhem só o arquivo da fonte. Com fontWeight junto, o Android troca a
    // família personalizada pela do sistema.
    fontWeight: {},
    extend: {
      // Os valores vêm de src/theme/tokens.ts, trocados em tempo de execução pelo ThemeProvider.
      colors: {
        bg: c('bg'), surface: c('surface'), raised: c('raised'), line: c('line'),
        ink: c('ink'), muted: c('muted'), accent: c('accent'), 'on-accent': c('on-accent'),
        ok: c('ok'), warn: c('warn'), danger: c('danger'),
      },
      fontFamily: {
        sans: ['Plex-Regular'], medium: ['Plex-Medium'], semibold: ['Plex-SemiBold'], bold: ['Plex-Bold'], mono: ['PlexMono-Regular'],
      },
      fontSize: {
        caption: ['13px', '18px'], body: ['16px', '24px'], lead: ['18px', '27px'],
        title: ['21px', '27px'], display: ['30px', '36px'],
      },
    },
  },
};
