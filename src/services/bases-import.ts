import { validCpf } from './detect.ts';

/**
 * Leitura e triagem das bases que a pessoa adiciona. A triagem existe para esta opção não virar buscador de dado
 * vazado: senha, cartão e cadastro de pessoas são recusados; CPF, telefone e e-mail saem antes de gravar.
 */
export const MAX_BYTES = 25 * 1024 * 1024;
export const MAX_ROWS = 100_000;
const MAX_COLUMNS = 60;
const MAX_CELL = 1000;

export type Personal = 'cpf' | 'document' | 'birth' | 'parents' | 'email' | 'phone';
export type Refusal = 'PASSWORDS' | 'CARDS' | 'PEOPLE' | 'EMPTY' | 'FORMAT' | 'TOO_BIG';
export interface Table { columns: string[]; rows: string[][]; truncated: boolean }
export interface Screened { columns: string[]; rows: string[][]; removed: { name: string; kind: Personal }[]; masked: number; truncated: boolean }
export class ImportError extends Error { readonly reason: Refusal; constructor(reason: Refusal) { super(reason); this.reason = reason; } }

/** Planilhas brasileiras ainda saem muito em Windows-1252; UTF-8 inválido é o sinal. */
export function decodeText(bytes: Uint8Array): string {
  const text = new TextDecoder('utf-8').decode(bytes);
  if (!text.includes('\uFFFD')) return text.replace(/^\uFEFF/, '');
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
}

function delimiterOf(text: string): string {
  const head = text.slice(0, 20_000).split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  const score = (d: string): number => {
    const counts = head.map((l) => l.replace(/"[^"]*"/g, '').split(d).length - 1);
    return Math.min(...counts) * 100 + counts.reduce((a, b) => a + b, 0) / (counts.length || 1);
  };
  return [';', '\t', '|', ','].map((d): [string, number] => [d, score(d)]).sort((a, b) => b[1] - a[1])[0]![0];
}

export function parseCsv(text: string): string[][] {
  const d = delimiterOf(text);
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const endRow = (): void => { row.push(cell); cell = ''; if (row.some((c) => c.trim())) rows.push(row); row = []; };
  for (let i = 0; i < text.length && rows.length <= MAX_ROWS + 1; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (ch === '"' && !cell) quoted = true;
    else if (ch === d) { row.push(cell); cell = ''; } else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) endRow();
  return rows;
}

const text = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export function parseTable(name: string, content: string): Table {
  const trimmed = content.trim();
  if (!trimmed) throw new ImportError('EMPTY');
  if (/\0/.test(trimmed.slice(0, 2000))) throw new ImportError('FORMAT');
  let columns: string[], rows: string[][];
  if (/\.(?:json|jsonl|ndjson)$/i.test(name) || /^[[{]/.test(trimmed)) {
    let list: unknown;
    try { list = JSON.parse(trimmed); } catch {
      try { list = trimmed.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l) as unknown); } catch { throw new ImportError('FORMAT'); }
    }
    // Muitos serviços embrulham a lista em um objeto: { "dados": [...] }.
    if (!Array.isArray(list) && list && typeof list === 'object') list = Object.values(list).find(Array.isArray) ?? [list];
    const items = (list as unknown[]).filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x));
    // Campos dentro de campos viram colunas próprias, para a triagem enxergar todos.
    const flat = items.slice(0, MAX_ROWS + 1).map((o) => {
      const out: Record<string, string> = {};
      const walk = (v: unknown, path: string, depth: number): void => {
        if (v && typeof v === 'object' && depth < 5) for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, depth + 1);
        else out[path] = text(v);
      };
      walk(o, '', 0);
      return out;
    });
    columns = [...new Set(flat.slice(0, 500).flatMap((o) => Object.keys(o)))];
    if (flat.some((o) => Object.keys(o).length > MAX_COLUMNS)) throw new ImportError('FORMAT');
    rows = flat.map((o) => columns.map((k) => o[k] ?? ''));
  } else {
    const all = parseCsv(content);
    // Com mais de uma coluna, a primeira linha é o cabeçalho, a menos que ela pareça um registro.
    const first = all[0] ?? [];
    const header = first.length > 1 && first.every((c) => c.trim() && !/^[\d.,/-]+$/.test(c.trim()) && !/@/.test(c));
    columns = header ? first.map((c) => c.trim()) : first.map((_, i) => `Coluna ${i + 1}`);
    rows = header ? all.slice(1) : all;
  }
  if (!rows.length || !columns.length) throw new ImportError('EMPTY');
  if (columns.length > MAX_COLUMNS) throw new ImportError('FORMAT');
  const truncated = rows.length > MAX_ROWS;
  return { columns, rows: rows.slice(0, MAX_ROWS).map((r) => columns.map((_, i) => (r[i] ?? '').trim().slice(0, MAX_CELL))), truncated };
}

const fold = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const EMAIL = /[A-Z0-9._%+-]+@(?:[A-Z0-9-]+\.)+[A-Z]{2,24}/i;
const PHONE = /(?<!\d)(?:\+?55[\s.-]?)?(?:\(\d{2}\)[\s.-]?|\d{2}[\s.-])9?\d{4}[\s.-]?\d{4}(?!\d)/;
const HEADERS: [Personal, RegExp][] = [
  ['cpf', /\bcpf\b|\bssn\b|social security/], ['document', /\brg\b|identidade|\bcnh\b|passaporte|passport|titulo (?:de )?eleitor|\b(?:pis|nis|cns)\b|cartao sus/],
  ['birth', /nascimento|\bnasc\b|birth|\bdob\b/], ['parents', /\bmae\b|\bpai\b|filiacao|mother|father/], ['email', /e ?mail/], ['phone', /telefone|celular|whats|\bfone\b|\btel\b|phone|mobile/],
];
const SECRET = /senha|passw|\bpwd\b|\bpin\b|\bcvv\b|\bcvc\b|token|secret|\bsalt\b/;
/** Lista de hashes de arquivos é base de segurança legítima; hash ao lado de um login é senha. */
const HASH = /\bhash(?:ed)?\b/;
const CARD = /numero (?:do )?cartao|card ?(?:number|num|no)\b|\bpan\b/;
const luhn = (s: string): boolean => {
  const d = s.replace(/[\s-]/g, '');
  if (!/^[3-6]\d{12,18}$/.test(d)) return false;
  let sum = 0;
  [...d].reverse().forEach((c, i) => { let n = Number(c); if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; });
  return sum % 10 === 0;
};
const cpfLike = (s: string): boolean => /^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(s) ? validCpf(s) : /^\d{9,10}$/.test(s) && validCpf(s.padStart(11, '0'));
const digest = (s: string): boolean => /^(?:[a-f0-9]{32}|[a-f0-9]{40}|[a-f0-9]{64}|\$2[aby]\$.{50,})$/i.test(s);

/** Tira o que identifica pessoas de um texto livre. Rápido de propósito: roda em cada célula. */
export function scrub(cell: string): string {
  if (!/@|\d[\d\s().+-]{6,}\d/.test(cell)) return cell;
  return cell.replace(new RegExp(EMAIL.source, 'gi'), '[e-mail]')
    .replace(/(?<![\d.])\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g, (m) => (validCpf(m) ? '[CPF]' : m))
    .replace(new RegExp(PHONE.source, 'g'), '[telefone]');
}

export function screen(t: Table): Screened {
  const sample = t.rows.length <= 1500 ? t.rows : [...t.rows.slice(0, 500), ...Array.from({ length: 1000 }, (_, i) => t.rows[Math.floor((i * t.rows.length) / 1000)]!)];
  const ratio = (i: number, test: (s: string) => boolean): number => {
    const filled = sample.map((r) => r[i]!).filter(Boolean);
    return filled.length ? filled.filter(test).length / filled.length : 0;
  };
  const names = t.columns.map(fold);
  const kinds = new Map<number, Personal>();
  t.columns.forEach((_, i) => {
    const byName = HEADERS.find(([, re]) => re.test(names[i]!))?.[0];
    const byValue: Personal | undefined = ratio(i, cpfLike) > 0.4 ? 'cpf' : ratio(i, (s) => s.length < 80 && !/\s/.test(s) && EMAIL.test(s)) > 0.4 ? 'email' : ratio(i, (s) => s.length < 30 && PHONE.test(s)) > 0.4 ? 'phone' : undefined;
    const kind = byName ?? byValue;
    if (kind) kinds.set(i, kind);
  });
  const has = (k: Personal): boolean => [...kinds.values()].includes(k);
  const login = has('email') || has('cpf') || has('phone') || names.some((n) => /\b(?:user|usuario|login|username|nick)\b/.test(n));
  // "email:senha" em uma coluna só, o formato mais comum de lista vazada.
  const combo = t.columns.some((_, i) => ratio(i, (s) => /^[^\s:;|,]+@[^\s:;|,]+\.[a-z]{2,}[:;|,]\S+$/i.test(s)) > 0.3)
    || t.columns.some((_, i) => kinds.get(i) === 'email' && !names[i]!.includes('mail') && t.columns.length === 2);
  if (combo || names.some((n, i) => (SECRET.test(n) || (login && HASH.test(n))) && ratio(i, Boolean) > 0) || (login && t.columns.some((_, i) => ratio(i, digest) > 0.4))) throw new ImportError('PASSWORDS');
  if (names.some((n) => CARD.test(n)) || t.columns.some((_, i) => ratio(i, luhn) > 0.4)) throw new ImportError('CARDS');
  // Contato de fornecedor (e-mail e telefone) é comum e só perde as colunas. Documento junto de dado de pessoa é cadastro.
  const strong = [...new Set(kinds.values())].filter((k) => k !== 'email' && k !== 'phone').length;
  const idCount = new Set(kinds.values()).size;
  const homes = names.some((n) => /endereco|logradouro|\bcep\b|address/.test(n));
  if (strong >= 2 || (has('cpf') && (idCount >= 2 || homes)) || (has('birth') && idCount >= 2) || has('parents')) throw new ImportError('PEOPLE');

  const kept = t.columns.map((_, i) => i).filter((i) => !kinds.has(i));
  if (!kept.length) throw new ImportError('PEOPLE');
  let masked = 0;
  const rows = t.rows.map((r) => kept.map((i) => { const s = scrub(r[i]!); if (s !== r[i]) masked++; return s; })).filter((r) => r.some(Boolean));
  if (!rows.length) throw new ImportError('EMPTY');
  return { columns: kept.map((i) => t.columns[i]!), rows, removed: [...kinds].map(([i, kind]) => ({ name: t.columns[i]!, kind })), masked, truncated: t.truncated };
}

/** Texto usado na busca: sem acento, sem pontuação dentro de códigos como o CNPJ. */
export const searchable = (cells: string[]): string => {
  const plain = cells.join(' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const codes = cells.filter((c) => /\d/.test(c) && c.length <= 40).map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, '')).filter((c) => c.length >= 6);
  return `${plain} ${codes.join(' ')}`;
};
const STOP = new Set('a o as os um uma de do da dos das e em no na nos nas por para com sem sobre que qual quais quem onde como tem ha existe consta me minha minhas meu meus base bases dados lista pesquise pesquisar busque buscar procure procurar mostre liste the of in on for and or is are what which who my database search find show list about'.split(' '));
export const termsOf = (query: string): string[] =>
  [...new Set(query.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9.@_/-]+/).map((w) => w.replace(/^[./-]+|[./-]+$/g, '')).filter((w) => w.length >= 2 && !STOP.has(w)))].slice(0, 6);
