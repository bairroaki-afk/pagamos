// Tabela única dos limites das calculadoras.
// Mudar qualquer limite exige decisão do CEO registrada em equipe/AUTORIZACOES.md.
// Se este teste ficou vermelho, não ajuste o número aqui sem essa decisão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as combustivel from '../src/lib/combustivel.js';
import * as acerto from '../src/lib/acerto.js';
import * as aluguel from '../src/lib/aluguel.js';
import * as amigo from '../src/lib/amigo-secreto.js';
import * as ipva from '../src/lib/ipva.js';
import * as racha from '../src/lib/racha.js';
import * as vaquinha from '../src/lib/vaquinha.js';

const LIMITES = {
  combustivel: [combustivel, { MAX_PESSOAS: 30, MAX_KM: 100000, MAX_CONSUMO: 100, MAX_PRECO_LITRO: 10000 }],
  acerto: [acerto, { MAX_PESSOAS: 30, MAX_GASTOS: 100, MAX_NOME: 30, MAX_DESC: 40 }],
  aluguel: [aluguel, { MAX_MORADORES: 30, MAX_NOME: 30, MAX_AREA: 100000, MAX_BP: 10000 }],
  'amigo-secreto': [amigo, { MAX_PESSOAS: 40 }],
  ipva: [ipva, { MAX_CENTAVOS: 100000000, MAX_PARCELAS: 12, MAX_PERCENTUAL_CENTESIMOS: 10000 }],
  racha: [racha, { MAX_CENTAVOS: 1000000000 }],
  vaquinha: [vaquinha, { MAX_PESSOAS: 100, MAX_NOME: 30 }],
};

for (const [nome, [modulo, esperado]] of Object.entries(LIMITES)) {
  test(`limites de ${nome}.js têm os valores decididos`, () => {
    for (const [chave, valor] of Object.entries(esperado)) {
      assert.equal(modulo[chave], valor, `${nome}.${chave}`);
    }
  });
}

test('página dividir-combustivel-viagem: limite citado em texto de ajuda bate com a constante', () => {
  const html = readFileSync(new URL('../src/pages/calculadoras/dividir-combustivel-viagem.astro', import.meta.url), 'utf8');
  const km = [...html.matchAll(/(?:até|limite de|máximo de)\s+([\d.]+)\s*km(?!\s*\/)/gi)];
  const cons = [...html.matchAll(/(?:até|limite de|máximo de)\s+([\d.]+)\s*km\/l/gi)];
  const pessoas = [...html.matchAll(/(?:até|limite de|máximo de)\s+([\d.]+)\s*pessoas/gi)];
  // Se a página não cita limite em texto, não há o que conferir (não inventar texto novo).
  for (const m of km) assert.equal(m[1], combustivel.MAX_KM.toLocaleString('pt-BR'));
  for (const m of cons) assert.equal(m[1], String(combustivel.MAX_CONSUMO));
  for (const m of pessoas) assert.equal(m[1], String(combustivel.MAX_PESSOAS));
});
