import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseValor, formatarReais, calcularTaxa, repartir, dividirIgual, dividirPorItens, montarResumo, RachaError,
} from '../src/lib/racha.js';

const nomes = (n) => Array.from({ length: n }, (_, i) => `P${i + 1}`);
const soma = (r) => r.partes.reduce((a, p) => a + p.centavos, 0);
const cents = (r) => r.partes.map((p) => p.centavos);

test('R$ 100,00 / 3 = 33,34 + 33,33 + 33,33', () => {
  const r = dividirIgual({ totalCentavos: 10000, pessoas: nomes(3) });
  assert.deepEqual(cents(r), [3334, 3333, 3333]);
  assert.equal(soma(r), 10000);
});

test('R$ 0,01 entre 2: só a 1ª pessoa paga o centavo', () => {
  const r = dividirIgual({ totalCentavos: 1, pessoas: nomes(2) });
  assert.deepEqual(cents(r), [1, 0]);
});

test('10 pessoas: divisão exata e com sobra', () => {
  assert.deepEqual(cents(dividirIgual({ totalCentavos: 10000, pessoas: nomes(10) })), Array(10).fill(1000));
  const r = dividirIgual({ totalCentavos: 10007, pessoas: nomes(10) });
  assert.equal(soma(r), 10007);
  assert.deepEqual(cents(r).slice(0, 7), Array(7).fill(1001));
  assert.deepEqual(cents(r).slice(7), Array(3).fill(1000));
});

test('taxa de 10% com arredondamento (meio centavo sobe)', () => {
  assert.equal(calcularTaxa(10000, 10), 1000);
  assert.equal(calcularTaxa(1005, 10), 101); // 100,5 -> 101
  assert.equal(calcularTaxa(1004, 10), 100); // 100,4 -> 100
  const r = dividirIgual({ totalCentavos: 10000, pessoas: nomes(3), taxaPercent: 10 });
  assert.equal(r.taxa, 1000);
  assert.equal(r.total, 11000);
  assert.deepEqual(cents(r), [3667, 3667, 3666]);
  assert.equal(soma(r), 11000);
});

test('excluir pessoa: ela paga 0 e as demais dividem', () => {
  const r = dividirIgual({ totalCentavos: 9000, pessoas: nomes(3), excluidos: [1] });
  assert.deepEqual(cents(r), [4500, 0, 4500]);
  assert.throws(() => dividirIgual({ totalCentavos: 9000, pessoas: nomes(2), excluidos: [0, 1] }), RachaError);
  assert.throws(() => dividirIgual({ totalCentavos: 9000, pessoas: nomes(2), excluidos: [5] }), RachaError);
});

test('item consumido por uma só pessoa', () => {
  const r = dividirPorItens({
    pessoas: nomes(3),
    itens: [
      { nome: 'Cerveja', valorCentavos: 1500, consumidores: [1] },
      { nome: 'Pizza', valorCentavos: 6000, consumidores: [0, 1, 2] },
    ],
  });
  assert.deepEqual(cents(r), [2000, 3500, 2000]);
  assert.equal(soma(r), 7500);
});

test('item sem ninguém: erro claro', () => {
  assert.throws(
    () => dividirPorItens({ pessoas: nomes(2), itens: [{ nome: 'Sobremesa', valorCentavos: 2000, consumidores: [] }] }),
    (e) => e instanceof RachaError && /Ninguém foi marcado.*Sobremesa/.test(e.message),
  );
});

test('por item com taxa: soma fecha e taxa é proporcional', () => {
  const r = dividirPorItens({
    pessoas: nomes(2),
    taxaPercent: 10,
    itens: [
      { nome: 'A', valorCentavos: 3000, consumidores: [0] },
      { nome: 'B', valorCentavos: 1000, consumidores: [1] },
    ],
  });
  assert.deepEqual(cents(r), [3300, 1100]);
  assert.equal(r.total, 4400);
});

test('centavo extra por item é rotacionado (não cai sempre na mesma pessoa)', () => {
  const itens = [1, 2, 3].map((k) => ({ nome: `i${k}`, valorCentavos: 101, consumidores: [0, 1] }));
  const r = dividirPorItens({ pessoas: nomes(2), itens });
  assert.equal(soma(r), 303);
  assert.ok(Math.abs(r.partes[0].centavos - r.partes[1].centavos) <= 1);
});

test('valores negativos, zero, vazios e inválidos são rejeitados', () => {
  for (const t of ['', '   ', '-5', '-0,01', '0', '0,00', 'abc', '12,345', '1,2,3', '1.23.4', 'R$', ',', '12,5a']) {
    assert.throws(() => parseValor(t), RachaError, `deveria rejeitar "${t}"`);
  }
  assert.throws(() => dividirIgual({ totalCentavos: -100, pessoas: nomes(2) }), RachaError);
  assert.throws(() => dividirIgual({ totalCentavos: 0, pessoas: nomes(2) }), RachaError);
  assert.throws(() => dividirIgual({ totalCentavos: 10.5, pessoas: nomes(2) }), RachaError);
  assert.throws(() => dividirIgual({ totalCentavos: NaN, pessoas: nomes(2) }), RachaError);
  assert.throws(() => dividirIgual({ totalCentavos: 100, pessoas: [] }), RachaError);
  assert.throws(() => dividirIgual({ totalCentavos: 100, pessoas: nomes(2), taxaPercent: -1 }), RachaError);
  assert.throws(() => dividirPorItens({ pessoas: nomes(2), itens: [] }), RachaError);
  assert.throws(() => dividirPorItens({ pessoas: nomes(2), itens: [{ nome: 'x', valorCentavos: -5, consumidores: [0] }] }), RachaError);
});

test('parseValor aceita formato brasileiro', () => {
  assert.equal(parseValor('1.234,56'), 123456);
  assert.equal(parseValor('12,5'), 1250);
  assert.equal(parseValor('12'), 1200);
  assert.equal(parseValor('R$ 12,00'), 1200);
  assert.equal(parseValor('0,05'), 5);
  assert.equal(parseValor(',5'), 50);
  assert.equal(parseValor('1.234'), 123400);
  assert.equal(parseValor('12.5'), 1250);
  assert.equal(parseValor(' 1.000.000,01 '), 100000001);
});

test('formatarReais', () => {
  assert.equal(formatarReais(0), 'R$ 0,00');
  assert.equal(formatarReais(5), 'R$ 0,05');
  assert.equal(formatarReais(123456), 'R$ 1.234,56');
  assert.equal(formatarReais(100000000), 'R$ 1.000.000,00');
  assert.equal(parseValor(formatarReais(987654)), 987654);
});

test('soma das partes == total (aleatório, igual)', () => {
  for (let k = 0; k < 2000; k++) {
    const total = 1 + Math.floor(Math.random() * 5_000_000);
    const n = 1 + Math.floor(Math.random() * 30);
    const taxa = [0, 5, 10, 12.5, 7.77][k % 5];
    const r = dividirIgual({ totalCentavos: total, pessoas: nomes(n), taxaPercent: taxa });
    assert.equal(soma(r), r.total, `total=${total} n=${n} taxa=${taxa}`);
    assert.equal(r.total, total + r.taxa);
    const min = Math.min(...cents(r)), max = Math.max(...cents(r));
    assert.ok(max - min <= 1);
  }
});

test('soma das partes == total (aleatório, por item)', () => {
  for (let k = 0; k < 1000; k++) {
    const n = 1 + Math.floor(Math.random() * 8);
    const qtd = 1 + Math.floor(Math.random() * 8);
    const itens = Array.from({ length: qtd }, (_, j) => {
      const quem = nomes(n).map((_, i) => i).filter(() => Math.random() < 0.5);
      if (quem.length === 0) quem.push(Math.floor(Math.random() * n));
      return { nome: `i${j}`, valorCentavos: 1 + Math.floor(Math.random() * 100000), consumidores: quem };
    });
    const r = dividirPorItens({ pessoas: nomes(n), itens, taxaPercent: [0, 10, 12.5][k % 3] });
    assert.equal(soma(r), r.total);
    assert.equal(r.subtotal, itens.reduce((a, i) => a + i.valorCentavos, 0));
    assert.ok(r.partes.every((p) => p.centavos >= 0));
  }
});

test('repartir: soma exata e valores grandes sem perder precisão', () => {
  const r = repartir(1_000_000_000, [3, 3, 3]);
  assert.equal(r.reduce((a, b) => a + b, 0), 1_000_000_000);
});

test('resumo para WhatsApp', () => {
  const r = dividirIgual({ totalCentavos: 10000, pessoas: ['Ana', 'Beto', 'Caio'], taxaPercent: 10 });
  const t = montarResumo({ titulo: 'Churrasco', resultado: r, taxaPercent: 10 });
  assert.match(t, /Churrasco/);
  assert.match(t, /Total: R\$ 110,00 \(inclui R\$ 10,00 de taxa de serviço, 10%\)/);
  assert.match(t, /Ana: R\$ 36,67/);
  assert.match(t, /Caio: R\$ 36,66/);
});
