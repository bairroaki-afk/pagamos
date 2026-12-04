import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dividirVaquinha, montarMensagem, parseValor, saldoFixos, RachaError } from '../src/lib/vaquinha.js';

const nomes = (n) => Array.from({ length: n }, (_, i) => ({ nome: `P${i + 1}` }));
const soma = (r) => r.partes.reduce((a, p) => a + p.centavos, 0);
const cents = (r) => r.partes.map((p) => p.centavos);

test('R$ 100,00 entre 3: 33,34 + 33,33 + 33,33 e a soma fecha', () => {
  const r = dividirVaquinha({ presenteCentavos: 10000, pessoas: nomes(3) });
  assert.deepEqual(cents(r), [3334, 3333, 3333]);
  assert.equal(soma(r), 10000);
});

test('embrulho/frete entra no total e é dividido junto', () => {
  const r = dividirVaquinha({ presenteCentavos: 9000, extraCentavos: 1000, pessoas: nomes(4) });
  assert.equal(r.total, 10000);
  assert.deepEqual(cents(r), [2500, 2500, 2500, 2500]);
});

test('valor fixo: quem já deu paga o combinado e o resto divide igual entre os demais', () => {
  const r = dividirVaquinha({
    presenteCentavos: 10000,
    pessoas: [{ nome: 'Ana', fixoCentavos: 4000 }, { nome: 'Bia' }, { nome: 'Caio' }],
  });
  assert.deepEqual(cents(r), [4000, 3000, 3000]);
  assert.equal(r.fixos, 4000);
  assert.equal(r.resto, 6000);
  assert.equal(r.quemDivide, 2);
  assert.equal(r.partes[0].fixo, true);
  assert.equal(r.partes[1].fixo, false);
});

test('centavos do resto vão para as primeiras pessoas sem valor fixo, sem perder nem sobrar', () => {
  const r = dividirVaquinha({
    presenteCentavos: 10001,
    pessoas: [{ nome: 'A' }, { nome: 'B', fixoCentavos: 1 }, { nome: 'C' }, { nome: 'D' }],
  });
  // resto = 10000, 3 pessoas: 3334, 3333, 3333 (B paga 1)
  assert.deepEqual(cents(r), [3334, 1, 3333, 3333]);
  assert.equal(soma(r), 10001);
});

test('soma exata em muitos cenários (total x pessoas, com e sem fixos)', () => {
  for (let n = 1; n <= 13; n++) {
    for (const total of [1, 7, 99, 10000, 123457, 999999]) {
      const r = dividirVaquinha({ presenteCentavos: total, pessoas: nomes(n) });
      assert.equal(soma(r), total, `total ${total} / ${n}`);
      assert.ok(Math.max(...cents(r)) - Math.min(...cents(r)) <= 1);
    }
  }
  const r = dividirVaquinha({ presenteCentavos: 5555, extraCentavos: 333, pessoas: [{ fixoCentavos: 1000 }, {}, {}, { fixoCentavos: 0 }, {}] });
  assert.equal(soma(r), 5888);
  assert.equal(r.partes[3].centavos, 0);
});

test('todos com valor fixo: fecha só se a soma for exatamente o total', () => {
  const ok = dividirVaquinha({ presenteCentavos: 5000, pessoas: [{ fixoCentavos: 2000 }, { fixoCentavos: 3000 }] });
  assert.deepEqual(cents(ok), [2000, 3000]);
  assert.throws(() => dividirVaquinha({ presenteCentavos: 5000, pessoas: [{ fixoCentavos: 2000 }, { fixoCentavos: 2500 }] }), /faltam/);
});

test('erro: valores fixos passam do total', () => {
  assert.throws(
    () => dividirVaquinha({ presenteCentavos: 5000, pessoas: [{ fixoCentavos: 3000 }, { fixoCentavos: 2500 }, {}] }),
    (e) => e instanceof RachaError && /passam do total/.test(e.message),
  );
});

test('erros: total zero, negativo ou fracionado; sem pessoas; mais de 100 pessoas', () => {
  assert.throws(() => dividirVaquinha({ presenteCentavos: 0, pessoas: nomes(2) }), RachaError);
  assert.throws(() => dividirVaquinha({ presenteCentavos: -100, pessoas: nomes(2) }), RachaError);
  assert.throws(() => dividirVaquinha({ presenteCentavos: 10.5, pessoas: nomes(2) }), RachaError);
  assert.throws(() => dividirVaquinha({ presenteCentavos: 1000, pessoas: [] }), /pelo menos 1 pessoa/);
  assert.throws(() => dividirVaquinha({ presenteCentavos: 1000 }), RachaError);
  assert.throws(() => dividirVaquinha({ presenteCentavos: 1000, pessoas: nomes(101) }), /100/);
});

test('erros: extra ou valor fixo negativo ou fracionado; total acima do limite', () => {
  assert.throws(() => dividirVaquinha({ presenteCentavos: 1000, extraCentavos: -1, pessoas: nomes(2) }), RachaError);
  assert.throws(() => dividirVaquinha({ presenteCentavos: 1000, pessoas: [{ fixoCentavos: -5 }, {}] }), RachaError);
  assert.throws(() => dividirVaquinha({ presenteCentavos: 1000, pessoas: [{ fixoCentavos: 1.5 }, {}] }), RachaError);
  assert.throws(() => dividirVaquinha({ presenteCentavos: 1_000_000_000, extraCentavos: 1, pessoas: nomes(2) }), /limite/);
});

test('uma pessoa só paga tudo; nomes vazios viram "Pessoa N" e nomes longos são cortados', () => {
  const r = dividirVaquinha({ presenteCentavos: 4590, pessoas: [{ nome: '  ' }] });
  assert.deepEqual(r.partes, [{ nome: 'Pessoa 1', fixo: false, centavos: 4590 }]);
  const longo = dividirVaquinha({ presenteCentavos: 100, pessoas: [{ nome: 'x'.repeat(80) }] });
  assert.equal(longo.partes[0].nome.length, 30);
});

test('mensagem do WhatsApp: valores, valor combinado, Pix opcional e sem telefone', () => {
  const r = dividirVaquinha({
    presenteCentavos: 10000, extraCentavos: 500,
    pessoas: [{ nome: 'Ana', fixoCentavos: 5000 }, { nome: 'Bia' }, { nome: 'Caio' }],
  });
  const m = montarMensagem({ titulo: 'Presente da professora', resultado: r, pixPara: 'Ana (Pix pelo e-mail dela)' });
  assert.match(m, /\*Presente da professora\*/);
  assert.match(m, /Presente: R\$ 100,00/);
  assert.match(m, /Embrulho\/frete: R\$ 5,00/);
  assert.match(m, /Total: R\$ 105,00/);
  assert.match(m, /Ana: R\$ 50,00 \(valor combinado\)/);
  assert.match(m, /Bia: R\$ 27,50/);
  assert.match(m, /Pix para: Ana/);
  assert.match(m, /pagamos\.com\.br\/calculadoras\/vaquinha-presente\//);
  assert.doesNotMatch(m, /wa\.me|whatsapp\.com|\+55/);
  const semPix = montarMensagem({ resultado: r });
  assert.doesNotMatch(semPix, /Pix para/);
  assert.doesNotMatch(semPix, /undefined/);
});

test('parseValor reaproveitado: formato brasileiro', () => {
  assert.equal(parseValor('1.234,56'), 123456);
  assert.throws(() => parseValor('abc'), RachaError);
});

test('nomes repetidos (sem diferenciar maiúsculas) ganham número para não ficar ambíguo', () => {
  const r = dividirVaquinha({ presenteCentavos: 3000, pessoas: [{ nome: 'Ana' }, { nome: 'ana' }, { nome: 'Bia' }, { nome: 'Ana' }] });
  assert.deepEqual(r.partes.map((p) => p.nome), ['Ana', 'ana (2)', 'Bia', 'Ana (3)']);
  assert.equal(soma(r), 3000);
});

test('100 pessoas: soma exata', () => {
  const r = dividirVaquinha({ presenteCentavos: 100001, pessoas: nomes(100) });
  assert.equal(soma(r), 100001);
});

test('página: erro de campo diz qual campo, e valor fixo zero não aparece como "já deu"', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync(new URL('../src/pages/calculadoras/vaquinha-presente.astro', import.meta.url), 'utf8');
  assert.ok(s.includes("valorDoCampo(txt, 'Valor do presente'"));
  assert.ok(s.includes("valorDoCampo(extraTxt, 'Embrulho ou frete'"));
  assert.ok(s.includes('valorDoCampo(f, `Já deu'));
  assert.match(s, /'não paga'/);
  for (const v of ['txt', 'extraTxt', 'f']) assert.ok(!s.includes(`parseValor(${v})`), `parseValor(${v}) direto`);
});

test('saldoFixos: todos com valor fixo e soma abaixo do total mostra "Falta combinar" em centavos exatos', () => {
  const s = saldoFixos({ presenteCentavos: 10000, pessoas: [{ fixoCentavos: 3333 }, { fixoCentavos: 3333 }, { fixoCentavos: 3333 }] });
  assert.deepEqual([s.tipo, s.centavos], ['falta', 1]);
  assert.equal(s.texto, 'Falta combinar: R$ 0,01');
});

test('saldoFixos: soma acima do total mostra "Sobram" e inclui embrulho/frete', () => {
  const s = saldoFixos({ presenteCentavos: 9000, extraCentavos: 1000, pessoas: [{ fixoCentavos: 6000 }, { fixoCentavos: 4050 }] });
  assert.deepEqual([s.tipo, s.centavos], ['sobra', 50]);
  assert.equal(s.texto, 'Sobram: R$ 0,50');
});

test('saldoFixos: soma que fecha não tem diferença; alguém sem valor fixo ou dado inválido devolve null', () => {
  assert.deepEqual(saldoFixos({ presenteCentavos: 10000, pessoas: [{ fixoCentavos: 6000 }, { fixoCentavos: 4000 }] }), { tipo: 'fecha', centavos: 0, texto: '' });
  assert.equal(saldoFixos({ presenteCentavos: 10000, pessoas: [{ fixoCentavos: 6000 }, { fixoCentavos: null }] }), null);
  assert.equal(saldoFixos({ presenteCentavos: 10000, pessoas: [{ fixoCentavos: 6000 }, {}] }), null);
  assert.equal(saldoFixos({ presenteCentavos: 0, pessoas: [{ fixoCentavos: 1 }] }), null);
  assert.equal(saldoFixos({ presenteCentavos: 10000, pessoas: [] }), null);
});

test('saldoFixos: caso real do erro — dividirVaquinha recusa e o saldo explica a diferença', () => {
  const entrada = { presenteCentavos: 10000, pessoas: [{ nome: 'Ana', fixoCentavos: 5000 }, { nome: 'Bia', fixoCentavos: 4000 }] };
  assert.throws(() => dividirVaquinha(entrada), /faltam R\$ 10,00/);
  assert.equal(saldoFixos(entrada).texto, 'Falta combinar: R$ 10,00');
});

test('página: a linha de saldo existe, não substitui o erro e só aparece com todos fixos', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync(new URL('../src/pages/calculadoras/vaquinha-presente.astro', import.meta.url), 'utf8');
  assert.match(s, /id="saldo"/);
  assert.match(s, /mostrarErro\(e\.message\);\s*marcarCampo\(campoErro\);\s*\/\/[^\n]*\n\s*const saldo = entrada && saldoFixos\(entrada\)/);
});
