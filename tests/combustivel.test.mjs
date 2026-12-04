import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dividirCombustivel, montarMensagem, parseNumero, formatarReais, RachaError } from '../src/lib/combustivel.js';

const base = { distanciaCent: 30000, consumoCent: 1000, precoLitroCentavos: 600, pessoas: 4 }; // 300 km, 10 km/l, R$ 6,00
const soma = (r) => r.partes.reduce((a, p) => a + p.centavos, 0);

test('parseNumero: formatos brasileiros e rejeições', () => {
  assert.equal(parseNumero('300'), 30000);
  assert.equal(parseNumero('12,5'), 1250);
  assert.equal(parseNumero('1.234,5'), 123450);
  assert.equal(parseNumero('12.5'), 1250);
  assert.equal(parseNumero('1.200'), 120000);
  for (const t of ['', '0', '-3', 'abc', '1,234', '1,2,3']) assert.throws(() => parseNumero(t, 'Distância'), RachaError, t);
  assert.throws(() => parseNumero('abc', 'Consumo'), /Consumo/);
});

test('conta básica: 300 km a 10 km/l e R$ 6,00 = 30 L, R$ 180,00, R$ 45,00 por pessoa', () => {
  const r = dividirCombustivel(base);
  assert.equal(r.litros, 30);
  assert.equal(r.combustivel, 18000);
  assert.equal(r.total, 18000);
  assert.deepEqual(r.partes.map((p) => p.centavos), [4500, 4500, 4500, 4500]);
});

test('ida e volta dobra distância, litros e custo', () => {
  const r = dividirCombustivel({ ...base, idaVolta: true });
  assert.equal(r.km, 600);
  assert.equal(r.litros, 60);
  assert.equal(r.total, 36000);
});

test('pedágios e estacionamento entram no total', () => {
  const r = dividirCombustivel({ ...base, extrasCentavos: 2500 });
  assert.equal(r.total, 20500);
  assert.equal(soma(r), 20500);
});

test('centavos: a soma das partes é sempre o total e os extras vão às primeiras pessoas', () => {
  const r = dividirCombustivel({ ...base, pessoas: 3 }); // 18000/3 exato
  assert.deepEqual(r.partes.map((p) => p.centavos), [6000, 6000, 6000]);
  const q = dividirCombustivel({ ...base, extrasCentavos: 1, pessoas: 3 }); // 18001
  assert.deepEqual(q.partes.map((p) => p.centavos), [6001, 6000, 6000]);
  for (let n = 2; n <= 9; n++) for (const e of [0, 1, 37, 999]) {
    const x = dividirCombustivel({ distanciaCent: 17350, consumoCent: 1230, precoLitroCentavos: 589, extrasCentavos: e, pessoas: n });
    assert.equal(soma(x), x.total);
    const v = x.partes.map((p) => p.centavos);
    assert.ok(Math.max(...v) - Math.min(...v) <= 1);
  }
});

test('arredondamento do combustível ao centavo mais próximo (meio centavo sobe)', () => {
  // 1 km, 3 km/l, R$ 0,10 por litro = 3,333... centavos -> 3
  assert.equal(dividirCombustivel({ distanciaCent: 100, consumoCent: 300, precoLitroCentavos: 10, pessoas: 2, extrasCentavos: 100 }).combustivel, 3);
  // 1 km, 2 km/l, R$ 0,01 = 0,5 centavo -> 1
  assert.equal(dividirCombustivel({ distanciaCent: 100, consumoCent: 200, precoLitroCentavos: 1, pessoas: 2 }).combustivel, 1);
});

test('motorista não paga: divide só entre passageiros e o motorista fica com 0', () => {
  const r = dividirCombustivel({ ...base, motoristaNaoPaga: true });
  assert.equal(r.pagantes, 3);
  assert.deepEqual(r.partes.map((p) => p.centavos), [0, 6000, 6000, 6000]);
  assert.equal(r.partes[0].rotulo, 'Motorista');
  assert.equal(soma(r), r.total);
});

test('com 2 pessoas e motorista não paga, o passageiro paga tudo', () => {
  const r = dividirCombustivel({ ...base, pessoas: 2, motoristaNaoPaga: true });
  assert.deepEqual(r.partes.map((p) => p.centavos), [0, 18000]);
});

test('entradas inválidas', () => {
  for (const mod of [{ distanciaCent: 0 }, { distanciaCent: 1.5 }, { distanciaCent: 20000000 }, { consumoCent: 0 }, { consumoCent: 20000 },
    { precoLitroCentavos: 0 }, { precoLitroCentavos: 20000 }, { extrasCentavos: -1 }, { pessoas: 1 }, { pessoas: 31 }, { pessoas: 2.5 }]) {
    assert.throws(() => dividirCombustivel({ ...base, ...mod }), RachaError, JSON.stringify(mod));
  }
});

test('mensagem: sem dado pessoal, com aviso de estimativa', () => {
  const r = dividirCombustivel({ ...base, extrasCentavos: 2500, motoristaNaoPaga: true });
  const m = montarMensagem({ resultado: r, formatar: formatarReais });
  assert.match(m, /Total: R\$\s?205,00/);
  assert.match(m, /Motorista: não paga/);
  assert.match(m, /Estimativa/);
  assert.doesNotMatch(m, /@|\d{8,}/);
});
