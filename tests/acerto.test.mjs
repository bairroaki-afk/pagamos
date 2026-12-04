import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acertarContas, transferenciasMinimas, montarMensagem, nomesUnicos, parseValorCampo, RachaError } from '../src/lib/acerto.js';

const todos = (n) => Array.from({ length: n }, (_, i) => i);
const g = (centavos, pagador, participantes, descricao) => ({ descricao, centavos, pagador, participantes });
const soma = (a) => a.reduce((x, y) => x + y, 0);

test('básico: Ana paga R$ 90 para 3; Bia e Caio devem R$ 30 cada a Ana', () => {
  const r = acertarContas({ pessoas: ['Ana', 'Bia', 'Caio'], gastos: [g(9000, 0, todos(3))] });
  assert.equal(r.total, 9000);
  assert.deepEqual(r.pessoas.map((p) => p.saldo), [6000, -3000, -3000]);
  assert.deepEqual(r.transferencias, [{ de: 'Bia', para: 'Ana', centavos: 3000 }, { de: 'Caio', para: 'Ana', centavos: 3000 }]);
});

test('dois pagadores: transferência mínima', () => {
  const r = acertarContas({ pessoas: ['Ana', 'Bia', 'Caio'], gastos: [g(12000, 0, todos(3)), g(3000, 1, todos(3))] });
  // devem 5000 cada; Ana pagou 12000 (+7000), Bia 3000 (-2000), Caio 0 (-5000)
  assert.deepEqual(r.pessoas.map((p) => p.saldo), [7000, -2000, -5000]);
  assert.equal(r.transferencias.length, 2);
  assert.deepEqual(r.transferencias[0], { de: 'Caio', para: 'Ana', centavos: 5000 });
  assert.deepEqual(r.transferencias[1], { de: 'Bia', para: 'Ana', centavos: 2000 });
});

test('quem pagou na medida certa não deve nada: sem transferências', () => {
  const r = acertarContas({ pessoas: ['Ana', 'Bia'], gastos: [g(1000, 0, todos(2)), g(1000, 1, todos(2))] });
  assert.deepEqual(r.transferencias, []);
  assert.match(montarMensagem({ resultado: r }), /Ninguém deve nada/);
});

test('centavos: R$ 100,00 em 3 fecha; extras rodam entre pessoas em vários gastos', () => {
  const r = acertarContas({ pessoas: ['A', 'B', 'C'], gastos: [g(10000, 0, todos(3)), g(10000, 0, todos(3)), g(10000, 0, todos(3))] });
  assert.deepEqual(r.pessoas.map((p) => p.devia), [10000, 10000, 10000]); // 3334+3333+3333 rodando
  assert.equal(soma(r.pessoas.map((p) => p.devia)), 30000);
  const um = acertarContas({ pessoas: ['A', 'B', 'C'], gastos: [g(10000, 0, todos(3))] });
  assert.deepEqual(um.pessoas.map((p) => p.devia), [3334, 3333, 3333]);
  const tiny = acertarContas({ pessoas: ['A', 'B', 'C'], gastos: [g(1, 2, todos(3))] });
  assert.equal(soma(tiny.pessoas.map((p) => p.devia)), 1);
  assert.equal(soma(tiny.transferencias.map((t) => t.centavos)), 1);
});

test('participante parcial: quem não participou não deve nada daquele gasto', () => {
  const r = acertarContas({ pessoas: ['Ana', 'Bia', 'Caio'], gastos: [g(6000, 0, [0, 1]), g(3000, 2, todos(3))] });
  assert.deepEqual(r.pessoas.map((p) => p.devia), [4000, 4000, 1000]);
  assert.deepEqual(r.pessoas.map((p) => p.pagou), [6000, 0, 3000]);
  assert.equal(r.pessoas[2].saldo, 2000);
});

test('pagador que não participa do gasto só recebe', () => {
  const r = acertarContas({ pessoas: ['Ana', 'Bia'], gastos: [g(5000, 0, [1])] });
  assert.deepEqual(r.transferencias, [{ de: 'Bia', para: 'Ana', centavos: 5000 }]);
});

test('nomes repetidos viram "Ana (2)"; vazio vira "Pessoa N"', () => {
  assert.deepEqual(nomesUnicos(['Ana', 'ana', ' Ana ', '', 'Ana (2)']), ['Ana', 'ana (2)', 'Ana (3)', 'Pessoa 4', 'Ana (2) (2)']);
  const r = acertarContas({ pessoas: ['Ana', 'Ana'], gastos: [g(1000, 0, todos(2))] });
  assert.deepEqual(r.transferencias, [{ de: 'Ana (2)', para: 'Ana', centavos: 500 }]);
});

test('transferenciasMinimas: desempate pela ordem e exige soma zero', () => {
  assert.deepEqual(transferenciasMinimas([500, 500, -500, -500]), [{ de: 2, para: 0, centavos: 500 }, { de: 3, para: 1, centavos: 500 }]);
  assert.throws(() => transferenciasMinimas([1, 0]), RachaError);
  assert.deepEqual(transferenciasMinimas([0, 0]), []);
});

test('erros citam o gasto', () => {
  const p = ['A', 'B'];
  assert.throws(() => acertarContas({ pessoas: ['A'], gastos: [g(100, 0, [0])] }), /pelo menos 2 pessoas/);
  assert.throws(() => acertarContas({ pessoas: p, gastos: [] }), /pelo menos 1 gasto/);
  assert.throws(() => acertarContas({ pessoas: p, gastos: [g(0, 0, [0])] }), /Gasto 1: .*maior que zero/);
  assert.throws(() => acertarContas({ pessoas: p, gastos: [g(100, 5, [0])] }), /Gasto 1: escolha quem pagou/);
  assert.throws(() => acertarContas({ pessoas: p, gastos: [g(100, 0, []), ] }), /Gasto 1: marque pelo menos uma pessoa/);
  assert.throws(() => acertarContas({ pessoas: p, gastos: [g(100, 0, [0]), g(1.5, 0, [0])] }), /Gasto 2/);
  assert.throws(() => acertarContas({ pessoas: Array(31).fill('x'), gastos: [g(100, 0, [0])] }), /limite/);
  assert.throws(() => parseValorCampo('abc', 'Valor do gasto 1'), /^RachaError: Valor do gasto 1:|Valor do gasto 1:/);
});

test('1.000 casos aleatórios: tudo zera, soma confere e transferências <= pessoas - 1', () => {
  let seed = 12345;
  const rnd = (m) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % m; };
  for (let k = 0; k < 1000; k++) {
    const n = 2 + rnd(9);
    const gastos = Array.from({ length: 1 + rnd(8) }, () => {
      const part = todos(n).filter(() => rnd(3) > 0);
      return g(1 + rnd(200000), rnd(n), part.length ? part : [rnd(n)]);
    });
    const r = acertarContas({ pessoas: Array.from({ length: n }, (_, i) => `P${i}`), gastos });
    assert.equal(soma(r.pessoas.map((p) => p.saldo)), 0);
    assert.equal(soma(r.pessoas.map((p) => p.devia)), r.total);
    assert.equal(soma(r.pessoas.map((p) => p.pagou)), r.total);
    const s = Object.fromEntries(r.pessoas.map((p) => [p.nome, p.saldo]));
    for (const t of r.transferencias) { assert.ok(t.centavos > 0 && Number.isInteger(t.centavos)); s[t.de] += t.centavos; s[t.para] -= t.centavos; }
    assert.ok(Object.values(s).every((v) => v === 0), `caso ${k}`);
    assert.ok(r.transferencias.length <= n - 1, `caso ${k}: ${r.transferencias.length} > ${n - 1}`);
    const comSaldo = r.pessoas.filter((p) => p.saldo !== 0).length;
    assert.ok(r.transferencias.length <= Math.max(0, comSaldo - 1));
  }
});

test('mensagem: nomes e valores digitados, sem telefone, com o endereço', () => {
  const r = acertarContas({ pessoas: ['Bia', 'Caio'], gastos: [g(7500, 1, todos(2))] });
  const m = montarMensagem({ titulo: 'Ceia de Natal', resultado: r });
  assert.match(m, /\*Ceia de Natal\*/);
  assert.match(m, /Bia paga R\$ 37,50 para Caio/);
  assert.match(m, /pagamos\.com\.br\/calculadoras\/acerto-de-contas\//);
  assert.doesNotMatch(m, /\d{4,5}-?\d{4}/);
});

test('página: erros citam o campo, sem foco automático, sem dados pessoais, aria-live polite', () => {
  const s = readFileSync(new URL('../src/pages/calculadoras/acerto-de-contas.astro', import.meta.url), 'utf8');
  assert.match(s, /parseValorCampo\(/);
  assert.doesNotMatch(s, /\.focus\(\)/);
  assert.doesNotMatch(s, /role="alert"/);
  assert.match(s, /id="erro"[^>]*aria-live="polite"/);
  assert.doesNotMatch(s, /type="(tel|email)"|autocomplete="(tel|email)|CPF/i);
  assert.match(s, /<Anuncio posicao="meio" aguardarResultado \/>/);
});

test('valores grandes: 100 gastos no limite de R$ 10.000.000,00 fecham em centavos inteiros', () => {
  const gastos = Array.from({ length: 100 }, (_, i) => g(1_000_000_000 - (i % 3), i % 4, [0, 1, 2]));
  const r = acertarContas({ pessoas: ['A', 'B', 'C', 'D'], gastos });
  assert.ok(Number.isSafeInteger(r.total));
  assert.equal(soma(r.pessoas.map((p) => p.saldo)), 0);
  assert.equal(soma(r.pessoas.map((p) => p.devia)), r.total);
  assert.throws(() => acertarContas({ pessoas: ['A', 'B'], gastos: [g(1_000_000_001, 0, [0, 1])] }), /Gasto 1: .*limite/);
  assert.throws(() => acertarContas({ pessoas: ['A', 'B'], gastos: Array(101).fill(g(100, 0, [0, 1])) }), /limite é de 100 gastos/);
});

test('vírgula e ponto em pt-BR: 1.234,56 / 12,5 / 12.5 / R$ 12', () => {
  assert.equal(parseValorCampo('1.234,56', 'x'), 123456);
  assert.equal(parseValorCampo('12,5', 'x'), 1250);
  assert.equal(parseValorCampo('12.5', 'x'), 1250);
  assert.equal(parseValorCampo('R$ 12', 'x'), 1200);
  assert.throws(() => parseValorCampo('', 'Valor do gasto 2'), /Valor do gasto 2:/);
  assert.throws(() => parseValorCampo('-5', 'x'), RachaError);
});

test('texto honesto: o guloso não é prometido como "mínimo" (só poucas transferências)', () => {
  const s = readFileSync(new URL('../src/pages/calculadoras/acerto-de-contas.astro', import.meta.url), 'utf8');
  const idx = readFileSync(new URL('../src/pages/calculadoras/index.astro', import.meta.url), 'utf8');
  assert.doesNotMatch(s, /mínim[oa]s? de (transfer|pagament)|lista mínima/i);
  assert.doesNotMatch(idx, /mínimo de transfer/i);
  // teto do guloso: pessoas com saldo - 1
  const t = transferenciasMinimas([6, 4, -5, -5]);
  assert.ok(t.length <= 3);
});

test('página: FAQ visível e JSON-LD vêm do mesmo array; summary de 48 px; aviso ao remover pessoa', () => {
  const s = readFileSync(new URL('../src/pages/calculadoras/acerto-de-contas.astro', import.meta.url), 'utf8');
  assert.match(s, /mainEntity: faq\.map/);
  assert.match(s, /\{faq\.map\(\(f\) =>/);
  assert.match(s, /<summary[^>]*min-h-\[48px\]/);
  assert.match(s, /id="aviso" role="status"/);
  assert.match(s, /aria-describedby/);
  assert.match(s, /mostrarAviso\(/);
  assert.doesNotMatch(s, /\d{1,2}\/\d{1,2}\/20\d\d|até (janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)/i);
  assert.match(s, /Ainda não há data/);
});

test('contrato: calculadora no sitemap, no índice e na home', () => {
  const rd = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.match(rd('../src/pages/sitemap.xml.ts'), /\/calculadoras\/acerto-de-contas\//);
  assert.match(rd('../src/pages/calculadoras/index.astro'), /slug: 'acerto-de-contas'/);
  assert.match(rd('../src/pages/index.astro'), /acerto de contas/);
});
