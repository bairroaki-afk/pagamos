// Divisão da despesa do grupo (app v1): soma fecha no centavo e o centavo que sobra vai para quem a regra manda.
// Determinístico (sem Math.random): falha sempre igual, em qualquer máquina.
// Ideia da Qualidade de 05/12 10h, aprovada pelo CEO em 05/12 11h (DECISOES-CEO.md e AUTORIZACOES.md). Mutação em scripts/mutar-divisao.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarDivisoes, gerarPagamentos } from '../app/lib/divisao.js';
import { MAX_CENTAVOS } from '../src/lib/racha.js';

const ids = (n) => Array.from({ length: n }, (_, i) => `u${i + 1}`);
const soma = (l) => l.reduce((a, d) => a + d.valorCentavos, 0);

// Gerador com semente fixa (mulberry32), para casos "aleatórios" repetíveis.
function gerador(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Referência independente do maior resto: parte inteira de total*peso/somaPesos;
// os centavos que sobram vão para os maiores restos; empate, para quem vem antes na lista.
function referencia(total, pesos) {
  const S = pesos.reduce((a, p) => a + p, 0);
  const partes = pesos.map((p) => Math.floor((total * p) / S));
  let sobra = total - partes.reduce((a, b) => a + b, 0);
  const ordem = pesos
    .map((p, i) => ({ i, resto: (total * p) % S }))
    .sort((a, b) => b.resto - a.resto || a.i - b.i);
  for (const { i } of ordem) {
    if (sobra === 0) break;
    partes[i] += 1;
    sobra -= 1;
  }
  return partes;
}

test('divisão igual, 2 a 30 pessoas, todo resto possível: soma exata e o centavo extra vai para os primeiros da lista', () => {
  for (let n = 2; n <= 30; n++) {
    for (const q of [0, 1, 7, 123456]) {
      for (let r = 0; r < n; r++) {
        const total = n * q + r;
        if (total === 0) continue;
        const v = gerarDivisoes({ valorCentavos: total, participantes: ids(n) }).map((d) => d.valorCentavos);
        assert.equal(v.reduce((a, b) => a + b, 0), total, `soma n=${n} total=${total}`);
        const esperado = Array.from({ length: n }, (_, i) => q + (i < r ? 1 : 0));
        assert.deepEqual(v, esperado, `n=${n} total=${total}`);
      }
    }
  }
});

test('pagamentos: para cada pagador possível, a soma das cobranças é o total menos a parte dele, sem cobrança de si mesmo', () => {
  for (const n of [2, 3, 7, 30]) {
    for (const total of [1, n - 1, n + 1, 1001, 999_999]) {
      const d = gerarDivisoes({ valorCentavos: total, participantes: ids(n) });
      for (const quem of d) {
        const pg = gerarPagamentos({ pagoPor: quem.usuarioId, divisoes: d });
        assert.equal(soma(pg), total - quem.valorCentavos, `n=${n} total=${total} pagador=${quem.usuarioId}`);
        const esperado = d
          .filter((x) => x.usuarioId !== quem.usuarioId && x.valorCentavos > 0)
          .map((x) => ({ de: x.usuarioId, para: quem.usuarioId, valorCentavos: x.valorCentavos, status: 'pendente' }));
        assert.deepEqual(pg, esperado, `objeto completo n=${n} total=${total} pagador=${quem.usuarioId}`);
      }
    }
  }
});

test('pesos: casos escritos à mão (o maior resto leva o centavo)', () => {
  const v = (total, pesos) =>
    gerarDivisoes({ valorCentavos: total, participantes: ids(pesos.length), pesos }).map((d) => d.valorCentavos);
  assert.deepEqual(v(10, [1, 2]), [3, 7]); // 3,33 e 6,67
  assert.deepEqual(v(10, [2, 1]), [7, 3]);
  assert.deepEqual(v(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(v(5, [1, 0, 1]), [3, 0, 2]); // peso 0 nunca recebe centavo
  assert.deepEqual(v(1, [0, 1]), [0, 1]);
});

test('pesos: 3.000 casos com semente fixa batem com a referência independente', () => {
  const rnd = gerador(20261205);
  for (let k = 0; k < 3000; k++) {
    const n = 2 + Math.floor(rnd() * 29); // 2 a 30
    const pesos = Array.from({ length: n }, () => Math.floor(rnd() * 6)); // 0 a 5
    if (pesos.every((p) => p === 0)) pesos[0] = 1;
    const total = 1 + Math.floor(rnd() * 2_000_000);
    const v = gerarDivisoes({ valorCentavos: total, participantes: ids(n), pesos }).map((d) => d.valorCentavos);
    assert.deepEqual(v, referencia(total, pesos), `total=${total} pesos=${pesos.join(',')}`);
  }
});

test('limites do valor: 1 centavo e MAX_CENTAVOS aceitos; 0 e MAX_CENTAVOS + 1 recusados', () => {
  assert.equal(soma(gerarDivisoes({ valorCentavos: 1, participantes: ids(30) })), 1);
  assert.equal(soma(gerarDivisoes({ valorCentavos: MAX_CENTAVOS, participantes: ids(30) })), MAX_CENTAVOS);
  assert.throws(() => gerarDivisoes({ valorCentavos: 0, participantes: ids(2) }));
  assert.throws(() => gerarDivisoes({ valorCentavos: MAX_CENTAVOS + 1, participantes: ids(2) }));
});

test('peso negativo é recusado mesmo quando a soma dos pesos é positiva', () => {
  assert.throws(() => gerarDivisoes({ valorCentavos: 100, participantes: ids(2), pesos: [3, -1] }));
  assert.throws(() => gerarDivisoes({ valorCentavos: 100, participantes: ids(3), pesos: [1, 1, -1] }));
});

test('participante repetido em qualquer posição é recusado', () => {
  assert.throws(() => gerarDivisoes({ valorCentavos: 100, participantes: ['u1', 'u2', 'u3', 'u2'] }));
});
