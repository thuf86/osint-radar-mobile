import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { pt } from '../i18n/pt.ts';
import { decodeText, ImportError, parseTable, screen, searchable, termsOf } from './bases-import.ts';
import { plan, runTools, type ToolContext } from './chat-tools.ts';
import { detect, maskIdentifiers, validCourt } from './detect.ts';
import { kevFor, setKevStore } from './kev.ts';
import { breachTool, certsTool, contractsTool, courtOf, courtTool, emailBreaches, gazetteTool, pwnedCount, sanctionsTool } from './public-data.ts';

const c = { t: pt, lang: 'pt' as const, locale: 'pt-BR' };
const ctx: ToolContext = { ...c, web: false, onlyTools: false, engineSearches: false, braveKey: null, transparencyKey: null, datajudKey: null, bases: null };
const names = (text: string, more: Partial<ToolContext> = {}) => plan(text, { ...ctx, ...more }).map((p) => `${p.tool}:${p.target}`);
interface Call { url: string; init?: RequestInit }
async function withFetch<T>(routes: Record<string, unknown>, fn: (calls: Call[]) => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  const calls: Call[] = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const hit = Object.entries(routes).find(([k]) => url.includes(k));
    return hit ? hit[1] instanceof Response ? hit[1].clone() : Response.json(hit[1]) : new Response('{}', { status: 404 });
  }) as typeof fetch;
  try { return await fn(calls); } finally { globalThis.fetch = real; }
}
/** Número sintético com dígitos verificadores certos. */
function court(seq: string, year: string, tail: string): string {
  const mod = [...`${seq}${year}${tail}00`].reduce((r, x) => (r * 10 + Number(x)) % 97, 0);
  return `${seq}${String(98 - mod).padStart(2, '0')}${year}${tail}`;
}
const CASE = court('0001234', '2024', '8110041');

test('processo: número validado, tribunal pelo número, sem confundir com CPF ou telefone', () => {
  const pretty = CASE.replace(/^(.{7})(.{2})(.{4})(.)(.{2})(.{4})$/, '$1-$2.$3.$4.$5.$6');
  assert.equal(validCourt(pretty), true);
  assert.equal(validCourt(CASE.replace(/.$/, (x) => String((Number(x) + 1) % 10))), false);
  const d = detect(`veja o processo ${pretty}`);
  assert.deepEqual([d.courts, d.phones, d.cpfs], [[CASE], [], 0]);
  assert.equal(maskIdentifiers(`${pretty} e 529.982.247-25`), `${pretty} e [CPF]`);
  assert.deepEqual([courtOf(CASE), courtOf(court('0000001', '2024', '5230001')), courtOf(court('0000001', '2024', '4010001')), courtOf(court('0000001', '2024', '6110001')), courtOf(court('0000001', '2024', '8990001'))], ['tjmt', 'trt23', 'trf1', 'tre-mt', null]);
});

test('pedido em linguagem comum vai para a base certa', () => {
  assert.deepEqual(names('Licitações abertas de drones em Cuiabá'), ['tenders:drones Cuiabá']);
  assert.deepEqual(names('pesquise editais de merenda escolar'), ['tenders:merenda escolar']);
  assert.deepEqual(names('Diários oficiais sobre concessão de rodovia'), ['gazette:concessão rodovia']);
  assert.deepEqual(names('Vazamentos da Adobe', { onlyTools: true }), ['breach:Adobe']);
  assert.deepEqual(names('o LinkedIn já teve vazamento?'), ['breach:LinkedIn']);
  assert.deepEqual(names('licitação'), []);
  assert.deepEqual(names('vazamento de fulano@exemplo.com', { onlyTools: true, web: true }), ['privacy:']);
  assert.deepEqual(names('diário oficial 65 99999-9999').filter((x) => x.startsWith('gazette')), []);
});

test('bases da pessoa entram em pesquisa, alvo ou citação pelo nome; nunca com dado pessoal', () => {
  const bases = { names: ['Fornecedores MT'], search: async () => [] };
  assert.deepEqual(names('Explique o que é DNS', { bases }), []);
  assert.deepEqual(names('pesquise parafuso', { bases }), ['web:parafuso', 'base:parafuso']);
  assert.deepEqual(names('quem vende parafuso na Fornecedores MT', { bases }), ['base:quem vende parafuso na Fornecedores MT']);
  assert.deepEqual(names('pesquise 529.982.247-25', { bases }), ['privacy:']);
});

test('sem chave: explica o que falta e não chama o serviço', async () => {
  await withFetch({}, async (calls) => {
    const s = await sanctionsTool('11222333000181', null, c), p = await courtTool(CASE, null, c);
    assert.deepEqual([s.status, s.setup, p.status, p.setup, calls.length], ['blocked', true, 'blocked', true, 0]);
  });
});

test('punições: mostra as quatro listas; chave no cabeçalho, nunca no endereço', async () => {
  await withFetch({ '/ceis': [{ tipoSancao: { descricaoResumida: 'Impedimento' }, orgaoSancionador: { nome: 'Órgão Teste', siglaUf: 'MT' }, dataInicioSancao: '01/01/2025', dataFimSancao: '01/01/2027' }], '/cnep': [], '/cepim': [], '/acordos': [] }, async (calls) => {
    const r = await sanctionsTool('11222333000181', 'CHAVE-TESTE', c);
    assert.deepEqual(r.rows[0], ['CEIS', 'Impedimento. Órgão Teste / MT. 01/01/2025 – 01/01/2027']);
    assert.equal(r.rows.length, 4);
    assert.ok(calls.every((x) => !x.url.includes('CHAVE') && (x.init?.headers as Record<string, string>)['chave-api-dados'] === 'CHAVE-TESTE'));
  });
});

test('contratos: só aqueles em que o CNPJ é o fornecedor', async () => {
  const item = { title: 'Contrato 1', orgao_nome: 'Prefeitura Teste', item_url: '/contratos/1/2026/2', description: 'Compra', valor_global: 1500, fornecedor_ni: '11222333000181' };
  await withFetch({ 'pncp.gov.br': { items: [item, { ...item, title: 'Outro', fornecedor_ni: '99999999000199' }] } }, async () => {
    const r = await contractsTool('11222333000181', c);
    assert.deepEqual([r.status, r.sources.length, r.sources[0]!.url], ['ok', 1, 'https://pncp.gov.br/app/contratos/1/2026/2']);
    assert.match(r.sources[0]!.snippet!, /R\$\s?1\.500,00/);
  });
});

test('processo: andamentos recentes primeiro; caso sigiloso não aparece', async () => {
  const base = { tribunal: 'TJMT', grau: 'G1', dataAjuizamento: '20240115000000', classe: { nome: 'Procedimento Comum' }, movimentos: [{ nome: 'Distribuição', dataHora: '2024-01-15T10:00:00Z' }, { nome: 'Sentença', dataHora: '2025-05-02T10:00:00Z' }] };
  await withFetch({ 'api_publica_tjmt/_search': { hits: { hits: [{ _source: { ...base, nivelSigilo: 0 } }, { _source: { ...base, nivelSigilo: 1, classe: { nome: 'SIGILOSO' } } }] } } }, async () => {
    const r = await courtTool(CASE, 'CHAVE', c), rows = Object.fromEntries(r.rows);
    assert.deepEqual([rows['Ajuizado em'], rows['Últimos andamentos']], ['15/01/2024', '02/05/2025: Sentença\n15/01/2024: Distribuição']);
    assert.doesNotMatch(JSON.stringify(r), /SIGILOSO/);
  });
});

test('diários e certificados', async () => {
  await withFetch({ queridodiario: { total_gazettes: 2, gazettes: [{ date: '2026-12-23', url: 'https://data.teste/x.pdf', territory_name: 'Areal', state_code: 'RJ', excerpts: ['a\n\n  b'] }, { date: '2026-01-01', url: 'javascript:1' }] }, certspotter: [{ dns_names: ['a.exemplo.com', 'exemplo.com', 'outro.com'], issuer: { friendly_name: 'CA' }, not_before: '2026-10-01T00:00:00Z', not_after: '2027-01-01T00:00:00Z' }] }, async (calls) => {
    const g = await gazetteTool('concessão rodovia', c);
    assert.deepEqual([g.sources.length, g.sources[0]!.title, g.sources[0]!.snippet], [1, 'Areal / RJ, 23/12/2026', 'a b']);
    assert.match(calls[0]!.url, /querystring=%22concess%C3%A3o\+rodovia%22%7E8/);
    assert.equal(Object.fromEntries((await certsTool('exemplo.com', c)).rows)['Nomes'], 'a.exemplo.com, exemplo.com');
  });
});

test('vazamentos: por nome no aparelho; senha só com 5 caracteres; e-mail ausente é boa notícia', async () => {
  const list = [{ Name: 'Adobe', Title: 'Adobe', Domain: 'adobe.com', BreachDate: '2013-10-04', PwnCount: 1000, DataClasses: ['Passwords'] }, { Name: 'Falso', Title: 'Adobe falso', IsFabricated: true }];
  const hash = createHash('sha1').update('senha-sintetica').digest('hex').toUpperCase();
  await withFetch({ '/breaches': list, '/range/': new Response(`${'A'.repeat(35)}:0\r\n${hash.slice(5)}:42\r\n`) }, async (calls) => {
    assert.deepEqual([(await breachTool('Adobe', c)).sources.length, (await breachTool('blog.adobe.com', c)).sources.length, (await breachTool('dobe', c)).sources.length], [1, 1, 0]);
    assert.ok(calls.every((x) => !/adobe/i.test(x.url)));
    assert.equal(await pwnedCount(hash), 42);
    assert.ok(calls.at(-1)!.url.endsWith(`/range/${hash.slice(0, 5)}`));
    assert.deepEqual(await emailBreaches('eu@exemplo.com', 'K'), []);
  });
});

test('lista da CISA continua respondendo sem internet', async () => {
  let saved: string | null = null;
  setKevStore({ get: async () => saved, set: async (v) => { saved = v; } });
  await withFetch({ 'cisa.gov': { dateReleased: '2026-12-28', vulnerabilities: [{ cveID: 'CVE-2021-44228', vendorProject: 'Apache', product: 'Log4j2', dateAdded: '2021-12-10', knownRansomwareCampaignUse: 'Known' }] } }, () => kevFor('CVE-2021-44228'));
  assert.ok(saved);
  const real = globalThis.fetch;
  globalThis.fetch = (() => Promise.reject(new TypeError('offline'))) as typeof fetch;
  try {
    const r = (await runTools('CVE-2021-44228', ctx, () => {})).tools[0]!;
    assert.deepEqual([r.status, Object.fromEntries(r.rows)['Produto']], ['ok', 'Apache Log4j2']);
  } finally { globalThis.fetch = real; }
});

// ---- bases da pessoa
const load = (name: string, content: string) => screen(parseTable(name, content));
const refusal = (name: string, content: string): string => { try { load(name, content); return 'aceito'; } catch (e) { return e instanceof ImportError ? e.reason : String(e); } };
const CPFS = ['529.982.247-25', '111.444.777-35', '123.456.789-09'];

test('recusa senhas, cartões e cadastro de pessoas, com ou sem cabeçalho', () => {
  assert.equal(refusal('a.csv', 'email;senha\na@b.com;123\nc@d.com;456'), 'PASSWORDS');
  assert.equal(refusal('a.txt', 'a@b.com:123456\nc@d.com:abc\ne@f.com:xyz'), 'PASSWORDS');
  assert.equal(refusal('a.txt', 'a@b.com;123456\nc@d.com;abc\ne@f.com;xyz'), 'PASSWORDS');
  assert.equal(refusal('a.csv', `usuario,valor\nana,${'a1'.repeat(16)}\nbia,${'b2'.repeat(16)}`), 'PASSWORDS');
  assert.equal(refusal('a.json', '{"dados":[{"login":{"email":"a@b.com","password":"x"}}]}'), 'PASSWORDS');
  assert.equal(refusal('a.csv', 'nome,x\nAna,4111 1111 1111 1111\nBia,5500 0000 0000 0004'), 'CARDS');
  assert.equal(refusal('a.csv', `nome;cpf;nascimento\nAna;${CPFS[0]};01/01/1990\nBia;${CPFS[1]};02/02/1991`), 'PEOPLE');
  assert.equal(refusal('a.csv', `nome;x;endereco\n${CPFS.map((x) => `Ana;${x};Rua A`).join('\n')}`), 'PEOPLE');
  assert.equal(refusal('a.csv', 'nome;nome da mae\nAna;Maria'), 'PEOPLE');
  assert.equal(refusal('a.csv', ''), 'EMPTY');
});

test('aceita bases comuns e tira só o que identifica pessoas', () => {
  const f = load('f.csv', 'Empresa;CNPJ;Telefone;E-mail;Observação\n"Parafusos; Ltda";11.222.333/0001-81;(65) 99999-9999;v@p.com;falar com ana@x.com\nAço SA;12.ABC.345/01DE-35;(65) 98888-7777;c@a.com;CPF 529.982.247-25');
  assert.deepEqual(f.columns, ['Empresa', 'CNPJ', 'Observação']);
  assert.deepEqual(f.removed.map((x) => x.kind), ['phone', 'email']);
  assert.deepEqual([f.rows[0], f.rows[1]![2], f.masked], [['Parafusos; Ltda', '11.222.333/0001-81', 'falar com [e-mail]'], 'CPF [CPF]', 2]);
  assert.equal(load('ioc.csv', `arquivo,hash\nx.exe,${'ab'.repeat(32)}\ny.dll,${'cd'.repeat(32)}`).rows.length, 2);
  assert.deepEqual(load('s.json', '[{"host":"srv1","rede":{"ip":"10.0.0.1"}}]').columns, ['host', 'rede.ip']);
  assert.equal(load('p.csv', 'produto,preco,data\nCabo,10,2026-01-02\nTubo,20,2026-01-03').removed.length, 0);
});

test('acentos de planilha antiga e busca por CNPJ sem pontuação', () => {
  assert.equal(decodeText(new Uint8Array([0x41, 0xe7, 0x6f])), 'Aço');
  assert.equal(decodeText(new TextEncoder().encode('\uFEFFAço')), 'Aço');
  const line = searchable(['Aço SA', '11.222.333/0001-81']);
  const hit = (q: string) => termsOf(q).every((w) => line.includes(w));
  assert.deepEqual([hit('aco'), hit('pesquise AÇO na minha base'), hit('11222333000181'), hit('11.222.333/0001-81'), hit('cobre')], [true, true, true, true, false]);
});

test('100 mil linhas são triadas em tempo razoável', () => {
  const big = `empresa;cidade;obs\n${Array.from({ length: 100_050 }, (_, i) => `Empresa ${i};Cuiabá;pedido ${i} em 2026-01-02`).join('\n')}`;
  const start = Date.now();
  const r = load('g.csv', big);
  assert.deepEqual([r.rows.length, r.truncated], [100_000, true]);
  assert.ok(Date.now() - start < 6000);
});
