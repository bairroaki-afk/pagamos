// Foco e aria-invalid nos erros das calculadoras (fonte) e linha de saldo da vaquinha sempre no DOM (dist).
// Regras: o campo citado na mensagem recebe aria-invalid="true" (e perde quando o cálculo dá certo); o foco só vai
// para ele quando o cálculo foi pedido por botão/submit, nunca enquanto a pessoa digita (cálculo a cada tecla).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { CALCULADORAS } from '../src/lib/parceiros-calculadora.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const fonte = (slug) => readFileSync(join(RAIZ, `src/pages/calculadoras/${slug}.astro`), 'utf8');
const script = (s) => s.slice(s.lastIndexOf('<script'));

// Como cada calculadora dispara o cálculo: por botão/submit (pode focar) ou a cada tecla (não pode).
const POR_BOTAO = ['amigo-secreto', 'das-atrasado', 'desconto-multa', 'ipva-a-vista-ou-parcelado'];
const POR_TECLA = ['racha-conta', 'vaquinha-presente', 'dividir-aluguel', 'acerto-de-contas', 'dividir-combustivel-viagem'];

test('contrato: toda calculadora está classificada (botão/submit ou a cada tecla)', () => {
  assert.deepEqual([...POR_BOTAO, ...POR_TECLA].sort(), [...CALCULADORAS].sort());
});

for (const slug of CALCULADORAS) {
  test(`fonte: ${slug} — marca aria-invalid="true" no campo com erro e remove quando o cálculo roda de novo`, () => {
    const js = script(fonte(slug));
    assert.match(js, /setAttribute\('aria-invalid', 'true'\)/, `${slug}: falta aria-invalid="true"`);
    assert.match(js, /removeAttribute\('aria-invalid'\)/, `${slug}: falta remover aria-invalid`);
  });
}

for (const slug of POR_BOTAO) {
  test(`fonte: ${slug} — foca o campo com erro só no botão/submit`, () => {
    const js = script(fonte(slug));
    assert.match(js, /\.focus\(\)/, `${slug}: não move o foco para o campo com erro`);
    if (slug === 'amigo-secreto') {
      assert.match(js, /addEventListener\('click', fazerSorteio\)/);
      assert.doesNotMatch(js, /addEventListener\('input'/, 'amigo-secreto não deve calcular a cada tecla');
    } else {
      assert.match(js, /addEventListener\('submit', \(e\) => \{ e\.preventDefault\(\); atualizar\(true\); \}\)/, `${slug}: o submit deve chamar atualizar(true)`);
      // atualizar passado direto como handler receberia o Event (truthy) e roubaria o foco a cada tecla.
      assert.doesNotMatch(js, /addEventListener\('(input|change)', atualizar\)/, `${slug}: handler de digitação não pode receber o evento como "foco"`);
      assert.match(js, /addEventListener\('input', \(\) => atualizar\(\)\)/, `${slug}: digitação deve chamar atualizar() sem foco`);
    }
  });
}

// Exceções à regra "nada de .focus() em calculadora que calcula a cada tecla": só dentro do handler de CLIQUE de um
// botão listado aqui, com o motivo. A regra existe para não roubar o foco enquanto a pessoa digita; um botão de
// limpar/refazer é um gesto explícito e devolve o foco ao primeiro campo.
const FOCO_PERMITIDO_NO_CLIQUE = {
  'dividir-combustivel-viagem': [{ id: 'limpar-exemplo', motivo: 'depois de limpar o exemplo, leva o cursor ao campo Distância para digitar os números próprios' }],
};

// Remove da fonte os handlers de clique permitidos (e confere que são mesmo handlers de clique desse botão).
function semExcecoes(slug, js) {
  let resto = js;
  for (const { id, motivo } of FOCO_PERMITIDO_NO_CLIQUE[slug] ?? []) {
    assert.ok(motivo, slug + ': exceção de foco para #' + id + ' sem motivo');
    const re = new RegExp(String.raw`\$\('${id}'\)\.addEventListener\('click', \(\) => \{[\s\S]*?\n    \}\);`);
    assert.match(resto, re, slug + ': handler de clique de #' + id + ' não encontrado');
    resto = resto.replace(re, '');
  }
  return resto;
}

for (const slug of POR_TECLA) {
  test(`fonte: ${slug} — calcula a cada tecla, então não rouba o foco (salvo clique de botão listado)`, () => {
    const js = script(fonte(slug));
    assert.match(js, /addEventListener\('input'/);
    assert.doesNotMatch(semExcecoes(slug, js), /\.focus\(/, slug + ': não pode mover o foco durante a digitação');
  });
}

test('foco: a exceção do Limpar exemplo vale só no clique; um .focus() injetado em input/change reprova', () => {
  const slug = 'dividir-combustivel-viagem';
  const js = script(fonte(slug));
  assert.match(js, /\$\('limpar-exemplo'\)\.addEventListener\('click'[\s\S]*?\.focus\(\)/, 'o Limpar exemplo deve focar o campo');
  assert.doesNotMatch(semExcecoes(slug, js), /\.focus\(/);
  for (const ev of ['input', 'change']) {
    const injetado = js.replace("addEventListener('" + ev + "', () => { esconderLimpar();", "addEventListener('" + ev + "', () => { $(id).focus(); esconderLimpar();");
    assert.notEqual(injetado, js, 'ponto de injeção não encontrado: ' + ev);
    assert.match(semExcecoes(slug, injetado), /\.focus\(/, 'foco injetado em ' + ev + ' deveria ser detectado');
  }
});

const distVaquinha = join(RAIZ, 'dist/calculadoras/vaquinha-presente/index.html');
test('dist: vaquinha — <p id="saldo"> sempre no DOM, visível, vazio e com aria-live="polite"', { skip: existsSync(distVaquinha) ? false : 'dist/ não existe: rode npm run build antes' }, () => {
  const html = readFileSync(distVaquinha, 'utf8');
  const m = /<p\b[^>]*\sid="saldo"[^>]*>([\s\S]*?)<\/p>/.exec(html);
  assert.ok(m, 'falta <p id="saldo">');
  assert.match(m[0], /\saria-live="polite"/);
  assert.doesNotMatch(m[0].split('>')[0], /\shidden\b|class="[^"]*\bhidden\b/, 'saldo não pode nascer escondido');
  assert.equal(m[1].trim(), '', 'saldo deve nascer vazio');
  // Vazio não pode ocupar altura: sem margem, borda nem padding no estado inicial.
  const classes = /class="([^"]*)"/.exec(m[0])[1].split(/\s+/);
  for (const c of classes) assert.doesNotMatch(c, /^(m[trblxy]?-[1-9]|p[trblxy]?-[1-9]|border(-[trblxy])?$|min-h-\[?[1-9])/, `classe "${c}" ocupa espaço com o saldo vazio`);
});

test('fonte: vaquinha — o saldo nunca é escondido com hidden; o espaço só existe quando há texto', () => {
  const js = script(fonte('vaquinha-presente'));
  const fn = /function mostrarSaldo[\s\S]*?\n    }\n/.exec(js)?.[0] ?? '';
  assert.ok(fn, 'não achei mostrarSaldo');
  assert.doesNotMatch(fn, /hidden/, 'mostrarSaldo não deve usar hidden');
  assert.match(fn, /classList\.toggle\(c, !!texto\)/, 'margem, borda e padding só com texto');
});
