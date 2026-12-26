import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCountries } from 'libphonenumber-js/max';
import { countryName } from '../i18n/countries.ts';
import { localReport, phoneMetadata, redact } from './local.ts';
import type { AnalysisResult } from './types.ts';

// Só números fictícios ou reservados para testes.
test('telefone: metadados de número reservado, sem internet', () => {
  const r = phoneMetadata('+1 212 555 0100', 'en');
  assert.equal(r.callingCode, '1');
  assert.equal(r.countryCode, 'US');
  assert.equal(r.countryName, 'United States');
  assert.equal(r.e164, '+12125550100');
});

test('telefone: tipo de linha no plano brasileiro', () => {
  const mobile = phoneMetadata('+55 (65) 99999-9999', 'pt');
  assert.deepEqual([mobile.valid, mobile.lineType, mobile.countryName], [true, 'mobile', 'Brasil']);
  assert.equal(phoneMetadata('+55 65 3333-3333', 'pt').lineType, 'fixed');
  assert.equal(phoneMetadata('+55 800 123 4567', 'pt').lineType, 'toll_free');
});

test('telefone: entrada inválida é recusada', () => {
  for (const bad of ['12345', '65 99999-9999', '+999 123 456 789', '+55 abc', '']) assert.throws(() => phoneMetadata(bad, 'pt'), /INVALID_PHONE/, bad);
  assert.equal(phoneMetadata('+55 65 12345', 'pt').valid, false);
});

test('países: todos os planos têm nome sem depender de Intl.DisplayNames', () => {
  const original = Intl.DisplayNames;
  try {
    // O Hermes do Android não implementa esta classe.
    (Intl as { DisplayNames?: unknown }).DisplayNames = undefined;
    for (const code of getCountries()) for (const lang of ['pt', 'en'] as const) assert.notEqual(countryName(code, lang), code, code);
    assert.equal(phoneMetadata('+351 912 345 678', 'pt').countryName, 'Portugal');
  } finally {
    (Intl as { DisplayNames?: unknown }).DisplayNames = original;
  }
});

const base = { createdAt: '2026-12-25', steps: [], sources: [{ title: 'x', url: 'https://example.org/+12125550100', domain: 'example.org' }] };

test('histórico cifrado não recebe número, links nem relatório da IA', () => {
  const r: AnalysisResult = { ...base, id: 'p', kind: 'phone', data: phoneMetadata('+1 212 555 0100', 'en'), report: { markdown: '+12125550100', generatedBy: 'gemini' } };
  const saved = JSON.stringify(redact(r, 'en'));
  for (const secret of ['12125550100', '212 555', '(212)', 'example.org']) assert.ok(!saved.includes(secret), secret);
  assert.match(localReport(r, 'en'), /does not establish ownership/);
});

test('histórico cifrado não recebe texto da imagem nem nome de usuário', () => {
  const image: AnalysisResult = { ...base, id: 'i', kind: 'image', data: { extractedText: 'TEXTO PRIVADO' }, report: { generatedBy: 'gemini', markdown: 'TEXTO PRIVADO' } };
  assert.ok(!JSON.stringify(redact(image, 'pt')).includes('TEXTO PRIVADO'));
  const user: AnalysisResult = {
    ...base, id: 'u', kind: 'username', report: { generatedBy: 'rules', markdown: 'conta-teste' },
    data: { username: 'conta-teste', platforms: [{ id: 'github', name: 'GitHub', status: 'manual', profileUrl: 'https://github.com/conta-teste' }] },
  };
  assert.ok(!JSON.stringify(redact(user, 'pt')).includes('conta-teste'));
});
