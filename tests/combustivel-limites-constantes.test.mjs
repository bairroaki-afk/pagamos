import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseNumero, dividirCombustivel } from '../src/lib/combustivel.js';

const GIGANTE = '9'.repeat(20);
const base = { distanciaCent: 10000, consumoCent: 1000, precoLitroCentavos: 600, pessoas: 2 };

function erro(fn) {
  try { fn(); } catch (e) { return e.message; }
  assert.fail('deveria ter lançado erro');
}

test('limite de distância: mensagem de dividirCombustivel cita o mesmo número da mensagem de entrada', () => {
  const entrada = erro(() => parseNumero(GIGANTE, 'Distância'));
  const calc = erro(() => dividirCombustivel({ ...base, distanciaCent: 100000 * 100 + 1 }));
  const numEntrada = entrada.match(/limite de ([\d.]+) km/)?.[1];
  assert.ok(numEntrada, entrada);
  assert.equal(calc.match(/limite de ([\d.]+) km/)?.[1], numEntrada);
});

test('limite de consumo: mensagem de dividirCombustivel cita o mesmo número da mensagem de entrada', () => {
  const entrada = erro(() => parseNumero(GIGANTE, 'Consumo do carro'));
  const calc = erro(() => dividirCombustivel({ ...base, consumoCent: 100 * 100 + 1 }));
  const numEntrada = entrada.match(/limite de ([\d.]+) km\/l/)?.[1];
  assert.ok(numEntrada, entrada);
  assert.equal(calc.match(/limite de ([\d.]+) km\/l/)?.[1], numEntrada);
});

test('combustivel.js não escreve "100.000 km" nem "100 km/l" à mão em string literal', () => {
  const src = readFileSync(new URL('../src/lib/combustivel.js', import.meta.url), 'utf8');
  const codigo = src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/100\.000 km/.test(codigo), 'use MAX_KM em vez de "100.000 km"');
  assert.ok(!/\b100 km\/l/.test(codigo), 'use MAX_CONSUMO em vez de "100 km/l"');
});
