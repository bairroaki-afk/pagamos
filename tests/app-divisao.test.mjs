import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarDivisoes, gerarPagamentos } from '../app/lib/divisao.js';
import { repartir as repartirRacha } from '../src/lib/racha.js';
import * as div from '../app/lib/divisao.js';

const ids = (n) => Array.from({ length: n }, (_, i) => `u${i + 1}`);
const soma = (l) => l.reduce((a, d) => a + d.valorCentavos, 0);

test('reexporta repartir do racha.js (sem duplicar lógica)', () => {
  assert.equal(div.repartir, repartirRacha);
});

test('100 centavos por 3 = 34 + 33 + 33', () => {
  const r = gerarDivisoes({ valorCentavos: 100, participantes: ids(3) });
  assert.deepEqual(r.map((d) => d.valorCentavos), [34, 33, 33]);
  assert.equal(soma(r), 100);
});

test('1 centavo por 2: só o primeiro paga', () => {
  const r = gerarDivisoes({ valorCentavos: 1, participantes: ids(2) });
  assert.deepEqual(r.map((d) => d.valorCentavos), [1, 0]);
});

test('1.000 casos aleatórios: soma igual ao total e diferença máxima de 1 centavo', () => {
  for (let k = 0; k < 1000; k++) {
    const total = 1 + Math.floor(Math.random() * 5_000_000);
    const n = 1 + Math.floor(Math.random() * 30);
    const r = gerarDivisoes({ valorCentavos: total, participantes: ids(n) });
    assert.equal(soma(r), total);
    const v = r.map((d) => d.valorCentavos);
    assert.ok(Math.max(...v) - Math.min(...v) <= 1);
  }
});

test('pagamentos: quem pagou não deve a si mesmo e a soma é o total menos a parte dele', () => {
  const d = gerarDivisoes({ valorCentavos: 10000, participantes: ids(3) });
  const pg = gerarPagamentos({ pagoPor: 'u2', divisoes: d });
  assert.equal(pg.length, 2);
  assert.ok(pg.every((p) => p.para === 'u2' && p.de !== 'u2' && p.status === 'pendente'));
  assert.equal(pg.reduce((a, p) => a + p.valorCentavos, 0), 10000 - d[1].valorCentavos);
});

test('entradas inválidas são recusadas', () => {
  assert.throws(() => gerarDivisoes({ valorCentavos: 10.5, participantes: ids(2) }));
  assert.throws(() => gerarDivisoes({ valorCentavos: 0, participantes: ids(2) }));
  assert.throws(() => gerarDivisoes({ valorCentavos: 100, participantes: [] }));
  assert.throws(() => gerarDivisoes({ valorCentavos: 100, participantes: ['a', 'a'] }));
});

test('valor negativo, NaN e pesos inválidos ou todos zero são recusados', () => {
  assert.throws(() => gerarDivisoes({ valorCentavos: -100, participantes: ids(2) }));
  assert.throws(() => gerarDivisoes({ valorCentavos: NaN, participantes: ids(2) }));
  assert.throws(() => gerarDivisoes({ valorCentavos: 100, participantes: ids(2), pesos: [0, 0] }));
  assert.throws(() => gerarDivisoes({ valorCentavos: 100, participantes: ids(2), pesos: [1, -1] }));
  assert.throws(() => gerarDivisoes({ valorCentavos: 100, participantes: ids(2), pesos: [1] }));
});

test('parte zero não gera pagamento', () => {
  const d = gerarDivisoes({ valorCentavos: 1, participantes: ids(3) });
  assert.equal(gerarPagamentos({ pagoPor: 'u3', divisoes: d }).length, 1);
});
