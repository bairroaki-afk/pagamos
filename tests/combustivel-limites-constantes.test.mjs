import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseNumero, dividirCombustivel, formatarReais, MAX_KM, MAX_CONSUMO, MAX_PRECO_LITRO } from '../src/lib/combustivel.js';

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

test('mensagens de erro citam o valor formatado das constantes exportadas', () => {
  const dist = erro(() => dividirCombustivel({ ...base, distanciaCent: MAX_KM * 100 + 1 }));
  assert.ok(dist.includes(MAX_KM.toLocaleString('pt-BR') + ' km'), dist);
  assert.ok(erro(() => parseNumero(GIGANTE, 'Distância')).includes(MAX_KM.toLocaleString('pt-BR') + ' km'));
  const cons = erro(() => dividirCombustivel({ ...base, consumoCent: MAX_CONSUMO * 100 + 1 }));
  assert.ok(cons.includes(MAX_CONSUMO + ' km/l'), cons);
  assert.ok(erro(() => parseNumero(GIGANTE, 'Consumo do carro')).includes(MAX_CONSUMO + ' km/l'));
  const preco = erro(() => dividirCombustivel({ ...base, precoLitroCentavos: MAX_PRECO_LITRO + 1 }));
  assert.equal(preco, `O preço do litro passou do limite de ${formatarReais(MAX_PRECO_LITRO)}.`);
  assert.equal(preco, 'O preço do litro passou do limite de R$ 100,00.');
  assert.doesNotThrow(() => dividirCombustivel({ ...base, precoLitroCentavos: MAX_PRECO_LITRO }));
});

test('combustivel.js não escreve "R$ 100,00" nem "10000" à mão fora da declaração de MAX_PRECO_LITRO', () => {
  const src = readFileSync(new URL('../src/lib/combustivel.js', import.meta.url), 'utf8');
  const codigo = src.split('\n')
    .filter((l) => !l.trim().startsWith('//') && !/^export const MAX_PRECO_LITRO\b/.test(l.trim()))
    .join('\n');
  assert.ok(!/R\$ 100,00/.test(codigo), 'use formatarReais(MAX_PRECO_LITRO)');
  assert.ok(!/\b10000\b/.test(codigo), 'use MAX_PRECO_LITRO');
});
