import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comUtm, itensContador } from '../src/lib/parceiros-calculadora.js';

test('comUtm acrescenta os três parâmetros, preservando query e hash', () => {
  const u = new URL(comUtm('https://parceiro.com.br/oferta?ref=abc#topo', 'racha-conta'));
  assert.equal(u.searchParams.get('ref'), 'abc');
  assert.equal(u.searchParams.get('utm_source'), 'pagamos');
  assert.equal(u.searchParams.get('utm_medium'), 'parceiro');
  assert.equal(u.searchParams.get('utm_campaign'), 'racha-conta');
  assert.equal(u.hash, '#topo');
});

test('comUtm não duplica quando a URL já tem utm_*', () => {
  const orig = 'https://parceiro.com.br/?utm_source=outro&x=1';
  assert.equal(comUtm(orig, 'contador'), orig);
  assert.equal(comUtm('https://parceiro.com.br/?UTM_campaign=a', 'contador'), 'https://parceiro.com.br/?UTM_campaign=a');
  const duas = comUtm(comUtm('https://p.com.br/', 'contador'), 'contador');
  assert.equal([...new URL(duas).searchParams.keys()].filter((k) => k === 'utm_source').length, 1);
});

test('comUtm ignora URL inválida ou não https e normaliza a campanha', () => {
  assert.equal(comUtm('não é url', 'x'), 'não é url');
  assert.equal(comUtm('http://p.com.br/', 'x'), 'http://p.com.br/');
  assert.equal(new URL(comUtm('https://p.com.br/', 'Das Atrasado!')).searchParams.get('utm_campaign'), 'das-atrasado');
});

test('itensContador: aplica as categorias vedadas, https e validade', () => {
  const ok = { nome: 'Contador Z', url: 'https://z.com.br', ativo: true, ate: '2027-12-31' };
  assert.equal(itensContador([ok], '2026-12-03').length, 1);
  assert.equal(itensContador([{ ...ok, ate: '2026-01-01' }], '2026-12-03').length, 0);
  assert.equal(itensContador([{ ...ok, ativo: false }], '2026-12-03').length, 0);
  assert.equal(itensContador([{ ...ok, url: 'http://z.com.br' }], '2026-12-03').length, 0);
  assert.throws(() => itensContador([{ ...ok, descricao: 'Limpa nome rápido' }]), /vedada/);
  assert.throws(() => itensContador([{ ...ok, nome: 'Despachante Z' }]), /vedada/);
  assert.deepEqual(itensContador([]), []);
});
