import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  VALOR_NATUREZA, valorPorNatureza, aplicarDesconto, calcular, parseReais, formatarReais, MultaError,
} from '../src/lib/multa.js';

test('valores por natureza (CTB art. 258)', () => {
  assert.equal(valorPorNatureza('leve'), 8838);
  assert.equal(valorPorNatureza('media'), 13016);
  assert.equal(valorPorNatureza('grave'), 19523);
  assert.equal(valorPorNatureza('gravissima'), 29347);
  assert.equal(Object.keys(VALOR_NATUREZA).length, 4);
});

test('fator multiplicador', () => {
  assert.equal(valorPorNatureza('gravissima', 3), 88041);
  assert.equal(valorPorNatureza('gravissima', 10), 293470);
  assert.equal(valorPorNatureza('leve', 1), 8838);
});

test('desconto de 20% e 40% por natureza', () => {
  assert.equal(aplicarDesconto(8838, 20), 7070);
  assert.equal(aplicarDesconto(8838, 40), 5303);
  assert.equal(aplicarDesconto(13016, 20), 10413);
  assert.equal(aplicarDesconto(13016, 40), 7810);
  assert.equal(aplicarDesconto(19523, 20), 15618);
  assert.equal(aplicarDesconto(19523, 40), 11714);
  assert.equal(aplicarDesconto(29347, 20), 23478);
  assert.equal(aplicarDesconto(29347, 40), 17608);
});

test('arredondamento de centavos (meio centavo sobe)', () => {
  assert.equal(aplicarDesconto(1, 20), 1);  // 0,8
  assert.equal(aplicarDesconto(1, 40), 1);  // 0,6
  assert.equal(aplicarDesconto(5, 20), 4);  // 4,0
  assert.equal(aplicarDesconto(10, 40), 6); // 6,0
  assert.equal(aplicarDesconto(25, 40), 15);
  assert.equal(aplicarDesconto(0, 20), 0);
  assert.equal(aplicarDesconto(100, 20), 80);
});

test('calcular devolve valor, descontos e economia', () => {
  const r = calcular(29347);
  assert.deepEqual(r, { valor: 29347, com20: 23478, com40: 17608, economia20: 5869, economia40: 11739 });
});

test('entradas inválidas', () => {
  assert.throws(() => valorPorNatureza('outra'), MultaError);
  assert.throws(() => valorPorNatureza('toString'), MultaError);
  assert.throws(() => valorPorNatureza('leve', 0), MultaError);
  assert.throws(() => valorPorNatureza('leve', 1.5), MultaError);
  assert.throws(() => aplicarDesconto(-1, 20), MultaError);
  assert.throws(() => aplicarDesconto(10.5, 20), MultaError);
  assert.throws(() => aplicarDesconto('100', 20), MultaError);
  assert.throws(() => aplicarDesconto(100, 30), MultaError);
  assert.throws(() => calcular(NaN), MultaError);
});

test('parseReais', () => {
  assert.equal(parseReais('293,47'), 29347);
  assert.equal(parseReais('R$ 1.234,50'), 123450);
  assert.equal(parseReais('88.38'), 8838);
  assert.equal(parseReais('1.234'), 123400);
  assert.equal(parseReais('130'), 13000);
  assert.equal(parseReais('130,5'), 13050);
  assert.equal(parseReais(''), null);
  assert.equal(parseReais('abc'), null);
  assert.equal(parseReais('-10'), null);
  assert.equal(parseReais('1,234'), null);
  assert.equal(parseReais(null), null);
});

test('formatarReais', () => {
  assert.equal(formatarReais(29347), 'R$ 293,47');
  assert.equal(formatarReais(5), 'R$ 0,05');
  assert.equal(formatarReais(123456789), 'R$ 1.234.567,89');
  assert.throws(() => formatarReais(-1), MultaError);
});
