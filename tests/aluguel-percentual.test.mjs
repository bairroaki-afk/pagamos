import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dividirAluguel, montarMensagem, percentuaisDoImovel } from '../src/lib/aluguel.js';

const txt = (a) => percentuaisDoImovel(a).map((x) => x.texto);

test('percentual: 2 pessoas 60/40', () => {
  const r = dividirAluguel({ aluguelCentavos: 100000, modo: 'proporcional', moradores: [{ nome: 'Ana', areaCentesimos: 1200 }, { nome: 'Beto', areaCentesimos: 800 }] });
  assert.deepEqual(txt(r.partes.map((p) => p.imovel)), ['60%', '40%']);
});

test('percentual: 3 pessoas iguais (dízima) = 33,3% cada, soma 99,9', () => {
  const r = dividirAluguel({ aluguelCentavos: 100000, modo: 'proporcional', moradores: [1000, 1000, 1000].map((a) => ({ areaCentesimos: a })) });
  const p = percentuaisDoImovel(r.partes.map((x) => x.imovel));
  assert.deepEqual(p.map((x) => x.texto), ['33,3%', '33,3%', '33,3%']);
  assert.equal(p.reduce((a, x) => a + x.decimos, 0), 999);
});

test('percentual: peso de suíte muda a parte (10% extra em 10 m² vs 10 m²)', () => {
  const r = dividirAluguel({ aluguelCentavos: 210000, modo: 'proporcional', suiteBp: 1000, moradores: [{ areaCentesimos: 1000, suite: true }, { areaCentesimos: 1000 }] });
  assert.deepEqual(r.partes.map((p) => p.imovel), [110000, 100000]);
  assert.deepEqual(txt(r.partes.map((p) => p.imovel)), ['52,4%', '47,6%']);
});

test('percentual: soma 100,1 e 99,9 são aceitas, sem 100% quando há mais de uma parte', () => {
  const a = percentuaisDoImovel([3335, 3335, 3330]);
  assert.deepEqual(a.map((x) => x.texto), ['33,4%', '33,4%', '33,3%']);
  assert.equal(a.reduce((s, x) => s + x.decimos, 0), 1001);
  const b = percentuaisDoImovel([9996, 4]); // 99,96% e 0,04%: arredondaria para 100,0%
  assert.deepEqual(b.map((x) => x.texto), ['99,9%', 'menos de 0,1%']);
  for (const x of [...a, ...b]) assert.notEqual(x.texto, '100%');
});

test('percentual: uma pessoa só paga tudo = 100%; zero total não quebra', () => {
  assert.deepEqual(txt([5000]), ['100%']);
  assert.deepEqual(txt([0, 0]), ['0%', '0%']);
});

test('mensagem: % só no modo proporcional', () => {
  const prop = dividirAluguel({ aluguelCentavos: 100000, modo: 'proporcional', moradores: [{ nome: 'Ana', areaCentesimos: 1200 }, { nome: 'Beto', areaCentesimos: 800 }] });
  assert.match(montarMensagem({ resultado: prop }), /Ana: R\$.*60% do aluguel/);
  const ig = dividirAluguel({ aluguelCentavos: 100000, moradores: [{ nome: 'Ana' }, { nome: 'Beto' }] });
  assert.doesNotMatch(montarMensagem({ resultado: ig }), /% do aluguel/);
});

test('mensagem: com condomínio/IPTU o rótulo da % inclui os dois', () => {
  const r = dividirAluguel({ aluguelCentavos: 100000, imovelExtraCentavos: 20000, modo: 'proporcional', moradores: [{ nome: 'Ana', areaCentesimos: 1200 }, { nome: 'Beto', areaCentesimos: 800 }] });
  assert.match(montarMensagem({ resultado: r }), /60% do aluguel e condomínio\/IPTU/);
});

test('percentual: 30 moradores nunca chegam a 100%; morador com 0 m² é recusado', () => {
  const r = dividirAluguel({ aluguelCentavos: 123457, modo: 'proporcional', moradores: Array.from({ length: 30 }, (_, i) => ({ areaCentesimos: 100 + i })) });
  const p = percentuaisDoImovel(r.partes.map((x) => x.imovel));
  assert.equal(p.length, 30);
  assert.ok(p.every((x) => x.decimos < 1000));
  assert.throws(() => dividirAluguel({ aluguelCentavos: 1000, modo: 'proporcional', moradores: [{ areaCentesimos: 0 }, { areaCentesimos: 100 }] }));
});

// Rótulo único: tela e WhatsApp saem de rotulosPercentuais.
import { readFileSync } from 'node:fs';
import { rotulosPercentuais } from '../src/lib/aluguel.js';

test('rótulo: mesma função alimenta tela e WhatsApp, cobrindo com e sem condomínio/IPTU', () => {
  for (const imovelExtraCentavos of [0, 50000]) {
    const r = dividirAluguel({ aluguelCentavos: 100000, imovelExtraCentavos, modo: 'proporcional', moradores: [{ nome: 'Ana', areaCentesimos: 1200 }, { nome: 'Beto', areaCentesimos: 800 }] });
    const de = imovelExtraCentavos ? 'do aluguel e condomínio/IPTU' : 'do aluguel';
    const msg = montarMensagem({ resultado: r });
    const sem = rotulosPercentuais(r);
    const com = rotulosPercentuais(r, true);
    assert.equal(sem[0].rotulo, `60% ${de}`);
    assert.equal(com[0].rotulo, `Ana: 60% ${de}`);
    assert.ok(msg.includes(sem[0].rotulo) && msg.includes(sem[1].rotulo));
  }
  const igual = dividirAluguel({ aluguelCentavos: 100000, modo: 'igual', moradores: [{ nome: 'Ana' }, { nome: 'Beto' }] });
  assert.equal(rotulosPercentuais(igual), null);
  assert.ok(!montarMensagem({ resultado: igual }).includes('% do aluguel'));
});

test('rótulo: a página usa a função da lib e não monta o texto à mão; barra é decorativa', () => {
  const pg = readFileSync(new URL('../src/pages/calculadoras/dividir-aluguel.astro', import.meta.url), 'utf8');
  assert.match(pg, /rotulosPercentuais\(r, true\)/);
  assert.match(pg, /pcts\[i\]\.rotulo/);
  assert.doesNotMatch(pg, /do aluguel e condomínio\/IPTU'\s*:/);
  assert.match(pg, /trilho\.setAttribute\('aria-hidden', 'true'\)/);
  assert.match(pg, /barra\.style\.width/);
  const lib = readFileSync(new URL('../src/lib/aluguel.js', import.meta.url), 'utf8');
  assert.match(lib, /pcts\[i\]\.rotulo/);
});

test('aviso da soma das %: só aparece quando a soma mostrada não é 100%', async () => {
  const { somaPercentuaisFechaCem, avisoSomaPercentuais, rotulosPercentuais, AVISO_SOMA_PERCENTUAIS } = await import('../src/lib/aluguel.js');
  const prop = (areas) => dividirAluguel({ aluguelCentavos: 100000, modo: 'proporcional', moradores: areas.map((a) => ({ areaCentesimos: a })) });
  // 3 iguais: 33,3 x 3 = 99,9 -> avisa
  assert.equal(somaPercentuaisFechaCem(rotulosPercentuais(prop([1000, 1000, 1000]))), false);
  assert.equal(avisoSomaPercentuais(prop([1000, 1000, 1000])), AVISO_SOMA_PERCENTUAIS);
  // 60/40 fecha -> sem aviso
  assert.equal(avisoSomaPercentuais(prop([1200, 800])), null);
  // modo igual e 1 morador: nunca avisa
  const igual = dividirAluguel({ aluguelCentavos: 100000, moradores: [{}, {}, {}] });
  assert.equal(avisoSomaPercentuais(igual), null);
  assert.equal(avisoSomaPercentuais(prop([1000])), null);
  assert.equal(somaPercentuaisFechaCem(null), true);
  // soma 100,1 também avisa; "menos de 0,1%" conta como 0
  assert.equal(somaPercentuaisFechaCem([{ decimos: 334 }, { decimos: 334 }, { decimos: 333 }]), false);
  assert.equal(somaPercentuaisFechaCem([{ decimos: 999 }, { decimos: 0 }]), false);
  assert.equal(somaPercentuaisFechaCem([{ decimos: 600 }, { decimos: 400 }]), true);
  // não vai para o WhatsApp
  assert.ok(!montarMensagem({ resultado: prop([1000, 1000, 1000]) }).includes('arredondamento'));
  // o texto não promete só 99,9/100,1: com muitos moradores a soma pode ser outra
  assert.ok(!/99,9|100,1/.test(AVISO_SOMA_PERCENTUAIS));
  const sete = prop(Array(7).fill(1000));
  assert.equal(rotulosPercentuais(sete).reduce((a, x) => a + x.decimos, 0), 1001);
  assert.equal(avisoSomaPercentuais(sete), AVISO_SOMA_PERCENTUAIS);
  // os valores em reais fecham o total
  for (const r of [prop([1000, 1000, 1000]), sete]) assert.equal(r.partes.reduce((a, x) => a + x.centavos, 0), r.total);
});

// Contrato do aviso de soma das %: dentro da região viva (#resultado, aria-live) e fora da mensagem do WhatsApp.
import { fileURLToPath } from 'node:url';
import * as aluguelLib from '../src/lib/aluguel.js';

const ASTRO = readFileSync(fileURLToPath(new URL('../src/pages/calculadoras/dividir-aluguel.astro', import.meta.url)), 'utf8');

function fimDoDiv(texto, aberturaTag) {
  const ini = texto.indexOf(aberturaTag);
  assert.ok(ini >= 0, `não achei ${aberturaTag}`);
  const re = /<div\b|<\/div>/g;
  re.lastIndex = ini + 1;
  let prof = 1;
  let m;
  while ((m = re.exec(texto))) {
    prof += m[0] === '</div>' ? -1 : 1;
    if (prof === 0) return { ini, fim: m.index + m[0].length };
  }
  assert.fail('div de #resultado sem fechamento');
}

test('contrato: #aviso-pct fica dentro de #resultado (aria-live)', () => {
  const abre = ASTRO.match(/<div id="resultado"[^>]*>/);
  assert.ok(abre, 'sem <div id="resultado">');
  assert.match(abre[0], /aria-live="(polite|assertive)"/, '#resultado precisa ser região viva');
  const { ini, fim } = fimDoDiv(ASTRO, abre[0]);
  const pos = ASTRO.indexOf('id="aviso-pct"');
  assert.ok(pos > ini && pos < fim, '#aviso-pct saiu de dentro de #resultado');
  assert.equal(ASTRO.split('id="aviso-pct"').length - 1, 1, '#aviso-pct deve existir uma só vez');
});

test('contrato: texto do aviso (AVISO_*) não entra em montarMensagem (WhatsApp)', () => {
  const avisos = Object.entries(aluguelLib).filter(([k, v]) => k.startsWith('AVISO_') && typeof v === 'string');
  assert.ok(avisos.length >= 1, 'nenhuma constante AVISO_* exportada');
  const fonte = aluguelLib.montarMensagem.toString();
  assert.ok(!fonte.includes('avisoSomaPercentuais'), 'montarMensagem usa avisoSomaPercentuais');
  for (const [nome, texto] of avisos) {
    assert.ok(!fonte.includes(nome), `montarMensagem usa ${nome}`);
    for (const area of [[1000, 1000, 1000], [1200, 800]]) {
      for (const modo of ['proporcional', 'igual']) {
        const r = aluguelLib.dividirAluguel({ aluguelCentavos: 100000, modo, moradores: area.map((a) => ({ nome: 'Ana', areaCentesimos: a })) });
        assert.ok(!aluguelLib.montarMensagem({ resultado: r }).includes(texto), `mensagem contém o texto de ${nome}`);
      }
    }
  }
});
