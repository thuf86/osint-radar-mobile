import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { braveReferences, googleReferences, modelName, officialLinks, ProviderError, request, states, summarize, vision, type Provider } from './providers.ts';

// Respostas controladas: nenhuma chamada sai do computador.
const original = globalThis.fetch;
let calls: { url: string; init: RequestInit }[] = [];
const reply = (...responses: (() => Response)[]) => {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init: init ?? {} });
    return responses[Math.min(calls.length, responses.length) - 1]!();
  };
};
const status = (code: number, body = '{}', headers = {}) => () => new Response(body, { status: code, headers });
const ok = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200 });
const text = (t: string, extra = {}) => ok({ modelVersion: 'gemini-real', candidates: [{ content: { parts: [{ text: 'rascunho', thought: true }, { text: t }] }, ...extra }] });
const fails = async (p: Promise<unknown>, code: string) =>
  assert.rejects(p, (e) => { assert.ok(e instanceof ProviderError); assert.equal(e.code, code); return true; });
const ask = () => summarize('chave-falsa', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'teste sintético');

beforeEach(() => { calls = []; for (const k of Object.keys(states)) delete states[k as Provider]; });
afterEach(() => { globalThis.fetch = original; });

test('503 e 404 usam o modelo reserva uma única vez', async () => {
  for (const code of [503, 404]) {
    calls = [];
    reply(status(code), text('OK'));
    const r = await ask();
    assert.equal(r.text, 'OK');
    assert.equal(r.model, 'gemini-real');
    assert.deepEqual(calls.map((c) => /models\/([^:]+)/.exec(c.url)?.[1]), ['gemini-2.5-flash', 'gemini-3.5-flash-lite']);
  }
  calls = [];
  reply(status(503));
  await fails(ask(), 'UNAVAILABLE');
  assert.equal(calls.length, 2);
  assert.equal(states.gemini?.model, 'gemini-3.5-flash-lite');
});

test('429 não troca de modelo e bloqueia novas chamadas até o prazo', async () => {
  reply(status(429));
  await fails(ask(), 'QUOTA');
  await fails(ask(), 'QUOTA');
  assert.equal(calls.length, 1);
  const wait = Date.parse(states.gemini!.retryAt!) - Date.now();
  assert.ok(wait > 290_000 && wait <= 300_000);
});

test('429 respeita o prazo pedido pelo provedor, no cabeçalho ou no corpo', async () => {
  reply(status(429, '{}', { 'retry-after': '900' }));
  await fails(ask(), 'QUOTA');
  assert.ok(Date.parse(states.gemini!.retryAt!) - Date.now() > 890_000);
  delete states.gemini;
  reply(status(429, '{"error":{"details":[{"retryDelay":"1200s"}]}}'));
  await fails(ask(), 'QUOTA');
  assert.ok(Date.parse(states.gemini!.retryAt!) - Date.now() > 1_190_000);
});

test('cada erro HTTP vira um motivo próprio, sem usar o reserva', async () => {
  const cases: [number, string, string][] = [
    [401, '{}', 'AUTH_INVALID'], [403, '{}', 'AUTH_FORBIDDEN'], [500, '{}', 'SERVER_ERROR'], [400, '{}', 'BAD_REQUEST'],
    [400, '{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}', 'AUTH_INVALID'],
  ];
  for (const [code, body, reason] of cases) {
    calls = [];
    reply(status(code, body));
    await fails(ask(), reason);
    assert.equal(calls.length, 1);
    assert.deepEqual([states.gemini?.state, states.gemini?.reason], ['degraded', reason]);
  }
});

test('sem internet e tempo esgotado são distinguidos', async () => {
  globalThis.fetch = async () => { throw new TypeError('Network request failed'); };
  await fails(ask(), 'NETWORK');
  globalThis.fetch = (_u, init) => new Promise((_, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('aborted'))));
  await fails(request('https://example.org', {}, 10), 'TIMEOUT');
});

test('a chave vai só no cabeçalho, por HTTPS, e nunca no endereço', async () => {
  reply(text('OK'));
  await ask();
  reply(ok({ responses: [{ fullTextAnnotation: { text: 'lido' } }] }));
  assert.equal(await vision('chave-falsa', 'AAAA'), 'lido');
  reply(ok({ web: { results: [] } }));
  await braveReferences('chave-falsa', 'docker');
  assert.equal(calls.length, 3);
  for (const c of calls) {
    assert.ok(c.url.startsWith('https://'));
    assert.ok(!c.url.includes('chave-falsa') && !String(c.init.body ?? '').includes('chave-falsa'));
    assert.ok(JSON.stringify(c.init.headers).includes('chave-falsa'));
  }
});

test('resposta vazia e nome de modelo inválido são recusados', async () => {
  reply(ok({ candidates: [{ content: { parts: [] } }] }));
  await fails(ask(), 'EMPTY_RESPONSE');
  for (const bad of ['../x', 'gemini-2.5-flash:generateContent?', 'gpt', '']) assert.throws(() => modelName(bad), /INVALID_MODEL/);
});

test('Cloud Vision: erro por imagem com HTTP 200', async () => {
  for (const [code, reason] of [[7, 'AUTH_FORBIDDEN'], [8, 'QUOTA'], [3, 'VISION_ERROR']] as const) {
    delete states.vision;
    reply(ok({ responses: [{ error: { code } }] }));
    await fails(vision('chave-falsa', 'AAAA'), reason);
  }
});

test('só entram links HTTPS do domínio oficial', () => {
  const urls = ['https://docs.docker.com/engine/', 'https://docs.docker.com.evil.example/', 'http://docs.docker.com/', 'https://a:b@docs.docker.com/', 'lixo', 'https://docs.docker.com/engine/'];
  assert.deepEqual(officialLinks(urls.map((url) => ({ url, title: 'x' })), 'docker').map((s) => s.url), ['https://docs.docker.com/engine/']);
});

test('Busca do Google: links de redirecionamento valem pelo site informado no título', async () => {
  const redirect = (id: string, title: string) => ({ web: { uri: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/${id}`, title } });
  reply(text('fontes', { groundingMetadata: {
    groundingChunks: [redirect('a', 'docker.com'), redirect('b', 'docs.docker.com'), redirect('c', 'evil-docker.com'), redirect('d', 'com'), redirect('e', 'example.org')],
    searchEntryPoint: { renderedContent: '<div>sugestões</div>' },
  } }));
  const r = await googleReferences('chave-falsa', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'docker');
  assert.deepEqual(r.sources.map((s) => s.domain), ['docker.com', 'docs.docker.com']);
  assert.equal(r.suggestionsHtml, '<div>sugestões</div>');
  assert.equal(states.search?.state, 'operational');
  reply(text('sem busca'));
  await fails(googleReferences('chave-falsa', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'docker'), 'NO_GROUNDING');
});
