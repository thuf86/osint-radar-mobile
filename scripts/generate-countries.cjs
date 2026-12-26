// Gera src/i18n/countries.ts com os nomes CLDR do Node. Rode após atualizar libphonenumber-js.
const fs = require('node:fs'), path = require('node:path');
const { getCountries } = require('libphonenumber-js/max');
const names = (locale) => new Intl.DisplayNames([locale], { type: 'region' });
const pt = names('pt-BR'), en = names('en');
const rows = getCountries().map((c) => `  ${c}: [${JSON.stringify(pt.of(c))}, ${JSON.stringify(en.of(c))}],`).join('\n');
fs.writeFileSync(path.join(__dirname, '../src/i18n/countries.ts'), `/** Nomes de países em arquivo próprio: o Hermes do Android não tem Intl.DisplayNames. Gerado por scripts/generate-countries.cjs. */
const names: Record<string, readonly [string, string]> = {
${rows}
};

export const countryName = (code: string | undefined, lang: 'pt' | 'en'): string | undefined =>
  code ? (names[code]?.[lang === 'pt' ? 0 : 1] ?? code) : undefined;
`);
