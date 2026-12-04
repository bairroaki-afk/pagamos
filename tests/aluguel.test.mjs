import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dividirAluguel, montarMensagem, parseArea, parsePercentual, RachaError } from '../src/lib/aluguel.js';

const mor = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ nome: `P${i + 1}`, ...extra }));
const cents = (r) => r.partes.map((p) => p.centavos);
const soma = (r) => r.partes.reduce((a, p) => a + p.centavos, 0);

test('igual: R$ 3.000,00 entre 3 = R$ 1.000,00 cada', () => {
  const r = dividirAluguel({ aluguelCentavos: 300000, moradores: mor(3) });
  assert.deepEqual(cents(r), [100000, 100000, 100000]);
  assert.equal(r.total, 300000);
});

test('igual: aluguel + condomínio/IPTU + contas entram no total', () => {
  const r = dividirAluguel({ aluguelCentavos: 200000, imovelExtraCentavos: 40000, contasCentavos: [12000, 8000, 10000, 6000], moradores: mor(4) });
  assert.equal(r.imovel, 240000);
  assert.equal(r.contas, 36000);
  assert.equal(r.total, 276000);
  assert.deepEqual(cents(r), [69000, 69000, 69000, 69000]);
});

test('igual ignora m² e suíte', () => {
  const r = dividirAluguel({ aluguelCentavos: 100000, suiteBp: 5000, moradores: [{ nome: 'A', areaCentesimos: 2000, suite: true }, { nome: 'B', areaCentesimos: 800 }] });
  assert.deepEqual(cents(r), [50000, 50000]);
});

test('proporcional: 12 m² e 8 m² com R$ 1.000,00 = 600,00 e 400,00', () => {
  const r = dividirAluguel({ aluguelCentavos: 100000, modo: 'proporcional', moradores: [{ areaCentesimos: 1200 }, { areaCentesimos: 800 }] });
  assert.deepEqual(cents(r), [60000, 40000]);
});

test('proporcional: contas continuam iguais', () => {
  const r = dividirAluguel({ aluguelCentavos: 100000, contasCentavos: 10000, modo: 'proporcional', moradores: [{ areaCentesimos: 1200 }, { areaCentesimos: 800 }] });
  assert.deepEqual(r.partes.map((p) => p.contas), [5000, 5000]);
  assert.deepEqual(cents(r), [65000, 45000]);
});

test('suíte com 25%: peso extra só para quem marcou', () => {
  // pesos: 10 m² x 1,25 = 12,5 e 10 m² x 1 = 10 -> 12,5/22,5 de 90.000 = 50.000 e 40.000
  const r = dividirAluguel({ aluguelCentavos: 90000, modo: 'proporcional', suiteBp: 2500, moradores: [{ areaCentesimos: 1000, suite: true }, { areaCentesimos: 1000 }] });
  assert.deepEqual(cents(r), [50000, 40000]);
});

test('suíte com 0% (padrão) não muda nada', () => {
  const r = dividirAluguel({ aluguelCentavos: 90000, modo: 'proporcional', moradores: [{ areaCentesimos: 1000, suite: true }, { areaCentesimos: 1000 }] });
  assert.deepEqual(cents(r), [45000, 45000]);
});

test('centavos: R$ 100,00 entre 3 = 33,34 + 33,33 + 33,33', () => {
  const r = dividirAluguel({ aluguelCentavos: 10000, moradores: mor(3) });
  assert.deepEqual(cents(r), [3334, 3333, 3333]);
});

test('centavos: o centavo das contas vai para quem não levou extra no imóvel', () => {
  // imóvel 100,00/3 -> P1 leva o extra; contas 1,00/3 = 33 + 1 sobra -> vai para P2
  const r = dividirAluguel({ aluguelCentavos: 10000, contasCentavos: 100, moradores: mor(3) });
  assert.deepEqual(r.partes.map((p) => p.imovel), [3334, 3333, 3333]);
  assert.deepEqual(r.partes.map((p) => p.contas), [33, 34, 33]);
  assert.equal(soma(r), 10100);
});

test('centavos: resultado determinístico (mesma entrada, mesma saída)', () => {
  const e = { aluguelCentavos: 123457, imovelExtraCentavos: 3333, contasCentavos: [1111, 2222], modo: 'proporcional', suiteBp: 700, moradores: [{ areaCentesimos: 950, suite: true }, { areaCentesimos: 1010 }, { areaCentesimos: 777 }] };
  assert.deepEqual(dividirAluguel(e), dividirAluguel(e));
});

test('aleatório: 1.000 casos, a soma sempre bate com o total', () => {
  let s = 12345;
  const rnd = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return s % n; };
  for (let k = 0; k < 1000; k++) {
    const n = 1 + rnd(12);
    const prop = rnd(2) === 1;
    const moradores = Array.from({ length: n }, () => ({ areaCentesimos: 100 + rnd(5000), suite: rnd(3) === 0 }));
    const contas = Array.from({ length: rnd(5) }, () => rnd(50000));
    const r = dividirAluguel({ aluguelCentavos: 1 + rnd(900000), imovelExtraCentavos: rnd(100000), contasCentavos: contas, modo: prop ? 'proporcional' : 'igual', suiteBp: rnd(10001), moradores });
    assert.equal(soma(r), r.total, `caso ${k}`);
    assert.equal(r.imovel + r.contas, r.total);
    assert.ok(r.partes.every((p) => Number.isInteger(p.centavos) && p.centavos >= 0 && p.centavos === p.imovel + p.contas));
  }
});

test('erros: aluguel zero, sem moradores, extras inválidos', () => {
  assert.throws(() => dividirAluguel({ aluguelCentavos: 0, moradores: mor(2) }), RachaError);
  assert.throws(() => dividirAluguel({ aluguelCentavos: 1000.5, moradores: mor(2) }), /centavos inteiros/);
  assert.throws(() => dividirAluguel({ aluguelCentavos: 1000, moradores: [] }), /pelo menos 1/);
  assert.throws(() => dividirAluguel({ aluguelCentavos: 1000, moradores: mor(31) }), /limite/);
  assert.throws(() => dividirAluguel({ aluguelCentavos: 1000, imovelExtraCentavos: -1, moradores: mor(2) }), /Condomínio/);
  assert.throws(() => dividirAluguel({ aluguelCentavos: 1000, contasCentavos: [-5], moradores: mor(2) }), /contas/);
  assert.throws(() => dividirAluguel({ aluguelCentavos: 1000, modo: 'x', moradores: mor(2) }), /igual ou proporcional/);
  assert.throws(() => dividirAluguel({ aluguelCentavos: 1000, suiteBp: 20000, moradores: mor(2) }), /0% e 100%/);
  assert.throws(() => dividirAluguel({ aluguelCentavos: 1_000_000_000, contasCentavos: 1, moradores: mor(2) }), /limite/);
});

test('erro proporcional: falta m² de alguém e a mensagem cita o campo e o nome', () => {
  assert.throws(
    () => dividirAluguel({ aluguelCentavos: 100000, modo: 'proporcional', moradores: [{ nome: 'Ana', areaCentesimos: 1000 }, { nome: 'Bia' }] }),
    /Tamanho do quarto \(Bia\)/,
  );
});

test('nomes repetidos viram "Ana (2)"; vazio vira "Morador N"', () => {
  const r = dividirAluguel({ aluguelCentavos: 3000, moradores: [{ nome: 'Ana' }, { nome: 'ana' }, {}] });
  assert.deepEqual(r.partes.map((p) => p.nome), ['Ana', 'ana (2)', 'Morador 3']);
});

test('parseArea: aceita 12, 12,5 e 12.50; rejeita vazio, zero, negativo, letras e 3 casas', () => {
  assert.equal(parseArea('12'), 1200);
  assert.equal(parseArea('12,5'), 1250);
  assert.equal(parseArea('12.50 m²'), 1250);
  assert.throws(() => parseArea(''), /Tamanho do quarto: digite/);
  assert.throws(() => parseArea('0'), /maior que zero/);
  assert.throws(() => parseArea('-3'), /negativo/);
  assert.throws(() => parseArea('abc'), RachaError);
  assert.throws(() => parseArea('1,234'), RachaError);
  assert.throws(() => parseArea('2000'), /1.000 m²/);
  assert.throws(() => parseArea('', 'Quarto de Ana'), /^.*Quarto de Ana:/);
});

test('parsePercentual: vazio = 0; aceita 10 e 7,5%; rejeita negativo, letras e acima de 100', () => {
  assert.equal(parsePercentual(''), 0);
  assert.equal(parsePercentual('10'), 1000);
  assert.equal(parsePercentual('7,5%'), 750);
  assert.equal(parsePercentual('100'), 10000);
  assert.throws(() => parsePercentual('-1'), /negativo/);
  assert.throws(() => parsePercentual('x'), RachaError);
  assert.throws(() => parsePercentual('100,01'), /100%/);
});

test('mensagem: valores e nomes digitados, sem telefone, e a soma aparece', () => {
  const r = dividirAluguel({ aluguelCentavos: 100000, imovelExtraCentavos: 20000, contasCentavos: [10000], modo: 'proporcional', moradores: [{ nome: 'Ana', areaCentesimos: 1200, suite: true }, { nome: 'Bia', areaCentesimos: 800 }] });
  const m = montarMensagem({ resultado: r });
  assert.match(m, /Aluguel: R\$ 1\.000,00/);
  assert.match(m, /Condomínio\/IPTU: R\$ 200,00/);
  assert.match(m, /Total: R\$ 1\.300,00/);
  assert.match(m, /Ana: R\$ \d/);
  assert.match(m, /quarto 12 m², suíte/);
  assert.match(m, /pagamos\.com\.br\/calculadoras\/dividir-aluguel\//);
  assert.doesNotMatch(m, /\d{4,5}-?\d{4}/);
});

test('página: erros citam o campo e não usam parseValor direto', () => {
  const s = readFileSync(new URL('../src/pages/calculadoras/dividir-aluguel.astro', import.meta.url), 'utf8');
  assert.ok(s.includes("parseValorCampo(txt, 'Valor do aluguel')"));
  assert.ok(s.includes('Condomínio ou IPTU'));
  assert.match(s, /parseArea\(/);
});

test('nomes repetidos: "Ana", "Ana", "Ana (2)" nunca ficam iguais na mensagem', () => {
  const r = dividirAluguel({ aluguelCentavos: 4000, moradores: [{ nome: 'Ana' }, { nome: 'Ana' }, { nome: 'Ana (2)' }, { nome: 'ANA' }] });
  const nomes = r.partes.map((p) => p.nome);
  assert.equal(new Set(nomes.map((n) => n.toLowerCase())).size, 4, nomes.join('|'));
});

test('extremos: 1 morador, suíte 100%, todos suíte, centavo único, valor grande', () => {
  assert.deepEqual(cents(dividirAluguel({ aluguelCentavos: 123457, moradores: mor(1) })), [123457]);
  const a = dividirAluguel({ aluguelCentavos: 90000, modo: 'proporcional', suiteBp: 10000, moradores: [{ areaCentesimos: 1000, suite: true }, { areaCentesimos: 1000 }] });
  assert.deepEqual(cents(a), [60000, 30000]);
  const b = dividirAluguel({ aluguelCentavos: 100000, modo: 'proporcional', suiteBp: 10000, moradores: [{ areaCentesimos: 1000, suite: true }, { areaCentesimos: 1000, suite: true }] });
  assert.deepEqual(cents(b), [50000, 50000]);
  const c = dividirAluguel({ aluguelCentavos: 1, contasCentavos: 1, moradores: mor(3) });
  assert.equal(soma(c), 2);
  assert.ok(cents(c).every((v) => v >= 0));
  const d = dividirAluguel({ aluguelCentavos: 999_999_998, contasCentavos: [1], modo: 'proporcional', suiteBp: 9999, moradores: Array.from({ length: 30 }, (_, i) => ({ areaCentesimos: 100000 - i * 7, suite: i % 2 === 0 })) });
  assert.equal(soma(d), d.total);
});

test('página: conta com erro abre o bloco fechado e o foco não é movido', () => {
  const s = readFileSync(new URL('../src/pages/calculadoras/dividir-aluguel.astro', import.meta.url), 'utf8');
  assert.match(s, /closest\('details'\)/);
  assert.doesNotMatch(s, /\.focus\(\)/);
});
