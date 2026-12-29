import { findPhoneNumbersInText } from 'libphonenumber-js/max';

export interface Detected {
  phones: string[]; emails: string[]; cpfs: number; cnpjs: string[]; ips: string[]; domains: string[]; cves: string[]; handles: string[];
  /** Números únicos de processo judicial, só dígitos. */
  courts: string[];
  /** Pedido explícito de pesquisa, já sem o verbo. */
  search: string | null;
}

const digits = (s: string): number[] => [...s].map(Number);

export function validCpf(text: string): boolean {
  const d = text.replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const n = digits(d);
  const check = (len: number): number => { const r = (n.slice(0, len).reduce((a, x, i) => a + x * (len + 1 - i), 0) * 10) % 11; return r === 10 ? 0 : r; };
  return check(9) === n[9] && check(10) === n[10];
}

/** Aceita o CNPJ numérico e o alfanumérico, em uso desde julho de 2026: cada caractere vale o código ASCII menos 48. */
export function validCnpj(text: string): boolean {
  const s = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{12}\d{2}$/.test(s) || /^(.)\1+$/.test(s)) return false;
  const v = [...s].map((c) => c.charCodeAt(0) - 48);
  const check = (len: number): number => {
    let weight = 2, sum = 0;
    for (let i = len - 1; i >= 0; i--) { sum += v[i]! * weight; weight = weight === 9 ? 2 : weight + 1; }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return check(12) === v[12] && check(13) === v[13];
}

/** Número único do CNJ: os dois dígitos verificadores fecham o resto 1 da divisão por 97. */
export function validCourt(text: string): boolean {
  const d = text.replace(/\D/g, '');
  if (d.length !== 20) return false;
  let r = 0;
  for (const c of d.slice(0, 7) + d.slice(9) + d.slice(7, 9)) r = (r * 10 + Number(c)) % 97;
  return r === 1;
}

const COURT = /(?<!\d)\d{7}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}(?!\d)/g;
const EMAIL = /[A-Z0-9._%+-]+@(?:[A-Z0-9-]+\.)+[A-Z]{2,24}/gi;
const CPF = /(?<![\d.])\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
const CNPJ = /(?<![A-Z0-9])[A-Z0-9]{2}\.?[A-Z0-9]{3}\.?[A-Z0-9]{3}\/?[A-Z0-9]{4}-?\d{2}(?![A-Z0-9])/gi;
const CVE = /\bCVE-\d{4}-\d{4,7}\b/gi;
const IPV4 = /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])/g;
const DOMAIN = /(?<![@\w.-])(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})(?=[/:?#\s,;)!"']|\.?(?:\s|$))/gi;
const HANDLE = /(?<![\w.@/])@([A-Za-z0-9][A-Za-z0-9._-]{0,37}[A-Za-z0-9_-])/g;
const SEARCH = /^\s*(?:por favor[, ]+)?(?:pesquis(?:e|ar|a)|busque|buscar?|procure|procurar?|search(?: for)?|look up|find)(?:\s*:)?\s+(?:(?:na|a) (?:web|internet)|no google|on the web|online)?\s*(?:por|sobre|about|for)?\s*[:,-]?\s*(.+)$/is;
/** Extensões de arquivo que parecem domínio. */
const FILE_ENDINGS = /\.(?:pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|gif|zip|rar|exe|apk|js|ts|py|sh|md|json|html?|gguf)$/i;

const unique = <T>(list: T[]): T[] => [...new Set(list)];
const all = (re: RegExp, text: string, group = 0): string[] => [...text.matchAll(re)].map((m) => m[group]!);

/** O país padrão só serve para números escritos sem código, e apenas os válidos contam. */
function phonesIn(text: string, country: 'BR' | 'US'): { number: string; start: number; end: number }[] {
  return findPhoneNumbersInText(text, { defaultCountry: country, extended: false } as never)
    .filter((m) => {
      const raw = text.slice(m.startsAt, m.endsAt);
      return raw.includes('+') || (m.number.isValid() && /^\d{10,11}$/.test(raw.replace(/\D/g, '')) && !validCpf(raw));
    })
    .map((m) => ({ number: m.number.number, start: m.startsAt, end: m.endsAt }));
}

const blank = (text: string, re: RegExp, accept: (s: string) => boolean = () => true): string =>
  text.replace(re, (m) => (accept(m) ? ' '.repeat(m.length) : m));

export function detect(text: string, lang: 'pt' | 'en' = 'pt'): Detected {
  const emails = unique(all(EMAIL, text).map((e) => e.toLowerCase()));
  let rest = blank(text, EMAIL);
  const courts = unique(all(COURT, rest).filter(validCourt).map((c) => c.replace(/\D/g, '')));
  rest = blank(rest, COURT, validCourt);
  const cves = unique(all(CVE, rest).map((c) => c.toUpperCase()));
  rest = blank(rest, CVE);
  const cnpjs = unique(all(CNPJ, rest).filter(validCnpj).map((c) => c.toUpperCase().replace(/[^A-Z0-9]/g, '')));
  rest = blank(rest, CNPJ, validCnpj);
  const cpfs = all(CPF, rest).filter(validCpf).length;
  rest = blank(rest, CPF, validCpf);
  const ips = unique(all(IPV4, rest));
  rest = blank(rest, IPV4);
  const phones = unique(phonesIn(rest, lang === 'pt' ? 'BR' : 'US').map((p) => p.number));
  const domains = unique(all(DOMAIN, rest, 1).map((d) => d.toLowerCase().replace(/^www\./, '')).filter((d) => !FILE_ENDINGS.test(d)));
  const handles = unique(all(HANDLE, rest, 1));
  return { emails, courts, cves, cnpjs, cpfs, ips, phones, domains, handles, search: SEARCH.exec(text)?.[1]?.trim() ?? null };
}

/** Texto que pode sair do aparelho: telefone, CPF e e-mail viram rótulos. */
export function maskIdentifiers(text: string, lang: 'pt' | 'en' = 'pt'): string {
  const label = lang === 'pt' ? { phone: '[telefone]', email: '[e-mail]' } : { phone: '[phone]', email: '[email]' };
  let out = text.replace(EMAIL, label.email);
  const keep = blank(blank(out, COURT, validCourt), CNPJ, validCnpj);
  // Troca de trás para a frente, para as posições continuarem valendo.
  for (const m of [...keep.matchAll(CPF)].filter((x) => validCpf(x[0])).reverse()) out = `${out.slice(0, m.index)}[CPF]${out.slice(m.index + m[0].length)}`;
  const safe = blank(blank(blank(out, COURT, validCourt), CNPJ, validCnpj), IPV4);
  for (const p of phonesIn(safe, lang === 'pt' ? 'BR' : 'US').reverse()) out = out.slice(0, p.start) + label.phone + out.slice(p.end);
  return out;
}

export const isPrivateIp = (ip: string): boolean => /^(?:0|10|127)\.|^169\.254\.|^192\.168\.|^172\.(?:1[6-9]|2\d|3[01])\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^(?:22[4-9]|2[3-5]\d)\./.test(ip);
