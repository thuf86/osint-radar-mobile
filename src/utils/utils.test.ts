import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMarkdown } from './markdown.ts';
import { buildReportHtml } from './report-html.ts';
import { isWebUrl } from './web-url.ts';
import { pt } from '../i18n/pt.ts';
import { en } from '../i18n/en.ts';

test('só abre links HTTPS sem credenciais', () => {
  assert.equal(isWebUrl('https://a.com'), true);
  assert.equal(isWebUrl('http://a.com'), false);
  assert.equal(isWebUrl('https://user:pass@a.com'), false);
  assert.equal(isWebUrl('intent://a#Intent;end'), false);
  assert.equal(isWebUrl('javascript:alert(1)'), false);
});

test('markdown do relatório', () => {
  assert.deepEqual(parseMarkdown('## Resumo\nlinha um\nlinha **dois** [1, 2]\n\n- item `x`\n1. passo'), [
    { type: 'heading', content: [{ type: 'text', text: 'Resumo' }] },
    { type: 'paragraph', content: [
      { type: 'text', text: 'linha um linha ' }, { type: 'bold', text: 'dois' }, { type: 'text', text: ' ' }, { type: 'cite', n: 1 }, { type: 'cite', n: 2 },
    ] },
    { type: 'item', marker: '•', content: [{ type: 'text', text: 'item ' }, { type: 'code', text: 'x' }] },
    { type: 'item', marker: '1.', content: [{ type: 'text', text: 'passo' }] },
  ]);
});

test('PDF escapa HTML vindo de terceiros', () => {
  const x = '<script>alert(1)</script>';
  const html = buildReportHtml({
    title: x, target: x, meta: [x], facts: [[x, x]], markdown: `## ${x}\n${x}\n- **${x}**`,
    sourcesTitle: x, sources: [{ title: x, url: `https://a.com/"${x}`, domain: x }], footer: x, lang: 'pt',
  });
  assert.equal(html.includes('<script'), false);
});

test('traduções têm os mesmos marcadores {x}', () => {
  const walk = (a: unknown, b: unknown, path: string): void => {
    if (typeof a === 'string') {
      assert.deepEqual((a.match(/\{\w+\}/g) ?? []).sort(), (String(b).match(/\{\w+\}/g) ?? []).sort(), path);
      assert.ok(String(b).length > 0, path);
    } else for (const k of Object.keys(a as object)) walk((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`);
  };
  walk(pt, en, 'i18n');
});

test('Markdown de modelos: código, tabela, divisória e link', () => {
  assert.deepEqual(parseMarkdown('---\n```js\n**a** [1]\n```\n|A|B|\n|--|--|\n|1|2|\n[x](https://a.com) e [y](http://b.com)').map((b) => b.type), ['code', 'table', 'paragraph']);
  assert.deepEqual(parseMarkdown('[x](https://a.com)'), [{ type: 'paragraph', content: [{ type: 'link', text: 'x', url: 'https://a.com' }] }]);
  assert.deepEqual(parseMarkdown('```\naberto'), [{ type: 'code', text: 'aberto' }]);
});
