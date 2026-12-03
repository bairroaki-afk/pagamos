import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcular, dividirParcelas, parseParcelas, parsePercentual, parseReais, IpvaError } from '../src/lib/ipva.js';

const soma = (a) => a.reduce((x, y) => x + y, 0);

test('à vista com desconto, em centavos', () => {
  const r = calcular({ valor: 200000, descontoCentesimos: 1000, parcelas: 3 }); // R$ 2.000,00 com 10%
  assert.equal(r.aVista, 180000);
  assert.equal(r.economia, 20000);
  assert.deepEqual(r.parcelas, [66667, 66667, 66666]);
  assert.equal(soma(r.parcelas), 200000);
  assert.equal(r.vale, null);
  assert.equal(r.rendimento, null);
});

test('desconto 0: à vista igual ao valor cheio, economia zero', () => {
  const r = calcular({ valor: 150050, descontoCentesimos: 0, parcelas: 5 });
  assert.equal(r.aVista, 150050);
  assert.equal(r.economia, 0);
  assert.equal(soma(r.parcelas), 150050);
});

test('desconto arredonda meio centavo para cima', () => {
  assert.equal(calcular({ valor: 1001, descontoCentesimos: 50, parcelas: 1 }).economia, 5); // 5,005 -> 5
  assert.equal(calcular({ valor: 1010, descontoCentesimos: 50, parcelas: 1 }).economia, 5); // 5,05 -> 5
  assert.equal(calcular({ valor: 1090, descontoCentesimos: 50, parcelas: 1 }).economia, 5); // 5,45 -> 5
  assert.equal(calcular({ valor: 1100, descontoCentesimos: 50, parcelas: 1 }).economia, 6); // 5,50 -> 6
});

test('1 parcela: igual ao valor cheio', () => {
  const r = calcular({ valor: 123456, descontoCentesimos: 300, parcelas: 1 });
  assert.deepEqual(r.parcelas, [123456]);
  assert.equal(r.parcelaMaior, 123456);
  assert.equal(r.parcelaMenor, 123456);
});

test('12 parcelas com sobra de centavos: soma exata, diferença máxima de 1 centavo', () => {
  const p = dividirParcelas(100003, 12); // 8333 x 12 = 99996, sobram 7
  assert.equal(p.length, 12);
  assert.equal(soma(p), 100003);
  assert.equal(p.filter((x) => x === 8334).length, 7);
  assert.equal(p.filter((x) => x === 8333).length, 5);
  assert.ok(Math.max(...p) - Math.min(...p) <= 1);
  const r = calcular({ valor: 100003, descontoCentesimos: 0, parcelas: 12 });
  assert.equal(r.parcelaMaior, 8334);
  assert.equal(r.parcelaMenor, 8333);
});

test('valor zero é aceito e dá tudo zero', () => {
  const r = calcular({ valor: 0, descontoCentesimos: 500, parcelas: 4 });
  assert.equal(r.aVista, 0);
  assert.deepEqual(r.parcelas, [0, 0, 0, 0]);
});

test('comparação: desconto maior que o rendimento vale à vista', () => {
  // R$ 1.000,00, 10% de desconto, 2 parcelas, rendimento 1% ao mês
  const r = calcular({ valor: 100000, descontoCentesimos: 1000, parcelas: 2, rendimentoCentesimos: 100 });
  assert.equal(r.economia, 10000);
  // saldo 90000 - 50000 = 40000; rende 1% = 400
  assert.equal(r.rendimento, 400);
  assert.equal(r.vale, 'avista');
  assert.equal(r.saldoFinal, 40000 + 400 - 50000);
  assert.equal(r.saldoFinal, -r.economia + r.rendimento);
});

test('comparação: sem desconto e com rendimento vale parcelar', () => {
  const r = calcular({ valor: 100000, descontoCentesimos: 0, parcelas: 3, rendimentoCentesimos: 100 });
  assert.ok(r.rendimento > 0);
  assert.equal(r.vale, 'parcelado');
});

test('comparação: rendimento 0 informado e desconto 0 dá empate; sem informar não compara', () => {
  assert.equal(calcular({ valor: 100000, descontoCentesimos: 0, parcelas: 3, rendimentoCentesimos: 0 }).vale, 'empate');
  assert.equal(calcular({ valor: 100000, descontoCentesimos: 0, parcelas: 3 }).vale, null);
});

test('entradas inválidas', () => {
  const ok = { valor: 100000, descontoCentesimos: 0, parcelas: 3 };
  assert.throws(() => calcular({ ...ok, valor: -1 }), IpvaError);
  assert.throws(() => calcular({ ...ok, valor: 10.5 }), IpvaError);
  assert.throws(() => calcular({ ...ok, valor: 100000000 + 1 }), IpvaError);
  assert.throws(() => calcular({ ...ok, descontoCentesimos: -1 }), IpvaError);
  assert.throws(() => calcular({ ...ok, descontoCentesimos: 10001 }), IpvaError);
  assert.throws(() => calcular({ ...ok, parcelas: 0 }), IpvaError);
  assert.throws(() => calcular({ ...ok, parcelas: 13 }), IpvaError);
  assert.throws(() => calcular({ ...ok, parcelas: 2.5 }), IpvaError);
  assert.throws(() => calcular({ ...ok, rendimentoCentesimos: -5 }), IpvaError);
  assert.throws(() => calcular({ ...ok, rendimentoCentesimos: 1.5 }), IpvaError);
  assert.throws(() => dividirParcelas(100, 0), IpvaError);
});

test('leitura de campos', () => {
  assert.equal(parseParcelas('1'), 1);
  assert.equal(parseParcelas(' 12 '), 12);
  assert.equal(parseParcelas('13'), null);
  assert.equal(parseParcelas('0'), null);
  assert.equal(parseParcelas('2,5'), null);
  assert.equal(parseParcelas(''), null);
  assert.equal(parsePercentual('10'), 1000);
  assert.equal(parsePercentual('0,85%'), 85);
  assert.equal(parsePercentual('abc'), null);
  assert.equal(parseReais('2.000,00'), 200000);
});
