// Bloco "Outras calculadoras": metadado de toda calculadora, uso nas 8 páginas e função de escolha.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CALCULADORAS, VEDADAS } from '../src/lib/parceiros-calculadora.js';
import { INFO_CALCULADORAS, escolherOutras } from '../src/lib/calculadoras-info.js';

const ler = (p) => readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8');

test('toda calculadora de CALCULADORAS tem metadado completo, e só elas', () => {
  assert.deepEqual(Object.keys(INFO_CALCULADORAS).sort(), [...CALCULADORAS].sort());
  for (const s of CALCULADORAS) {
    const i = INFO_CALCULADORAS[s];
    assert.ok(i.titulo && i.descricao, `${s}: falta título ou descrição`);
    assert.ok(['dividir', 'contas'].includes(i.tema), `${s}: tema inválido`);
    assert.doesNotMatch(`${i.titulo} ${i.descricao}`, VEDADAS, `${s}: texto com categoria vedada`);
  }
});

test('temas conforme combinado', () => {
  for (const s of ['racha-conta', 'acerto-de-contas', 'vaquinha-presente', 'dividir-aluguel', 'amigo-secreto']) assert.equal(INFO_CALCULADORAS[s].tema, 'dividir');
  for (const s of ['das-atrasado', 'desconto-multa', 'ipva-a-vista-ou-parcelado']) assert.equal(INFO_CALCULADORAS[s].tema, 'contas');
});

test('cada página usa <OutrasCalculadoras atual="slug-dela" /> depois do anúncio "fim"', () => {
  for (const s of CALCULADORAS) {
    const src = ler(`src/pages/calculadoras/${s}.astro`);
    assert.match(src, /import OutrasCalculadoras from '\.\.\/\.\.\/components\/OutrasCalculadoras\.astro'/, `${s}: falta o import`);
    assert.equal(src.split(`<OutrasCalculadoras atual="${s}" />`).length - 1, 1, `${s}: precisa de exatamente um <OutrasCalculadoras atual="${s}" />`);
    assert.ok(src.indexOf('<OutrasCalculadoras') > src.indexOf('<Anuncio posicao="fim" />'), `${s}: o bloco deve vir depois do anúncio fim`);
  }
});

test('escolherOutras: 3 itens, sem a própria, sem repetição, mesmo tema primeiro, determinística', () => {
  for (const s of CALCULADORAS) {
    const r = escolherOutras(s);
    assert.equal(r.length, 3, s);
    assert.ok(!r.includes(s), `${s}: inclui a própria`);
    assert.equal(new Set(r).size, 3, `${s}: repetição`);
    assert.deepEqual(r, escolherOutras(s), `${s}: não determinística`);
    const mesmo = CALCULADORAS.filter((x) => x !== s && INFO_CALCULADORAS[x].tema === INFO_CALCULADORAS[s].tema).length;
    const esperadoMesmo = Math.min(3, mesmo);
    assert.equal(r.filter((x) => INFO_CALCULADORAS[x].tema === INFO_CALCULADORAS[s].tema).length, esperadoMesmo, `${s}: mesmo tema primeiro`);
    r.slice(0, esperadoMesmo).forEach((x) => assert.equal(INFO_CALCULADORAS[x].tema, INFO_CALCULADORAS[s].tema));
  }
});

test('escolherOutras: valores exatos (ordem de CALCULADORAS)', () => {
  assert.deepEqual(escolherOutras('racha-conta'), ['acerto-de-contas', 'amigo-secreto', 'dividir-aluguel']);
  assert.deepEqual(escolherOutras('das-atrasado'), ['desconto-multa', 'ipva-a-vista-ou-parcelado', 'acerto-de-contas']);
  assert.deepEqual(escolherOutras('desconto-multa'), ['das-atrasado', 'ipva-a-vista-ou-parcelado', 'acerto-de-contas']);
});

test('escolherOutras: slug desconhecido completa com as primeiras e não quebra', () => {
  assert.equal(escolherOutras('nao-existe').length, 3);
});

test('racha-conta e vaquinha-presente: erro durante a digitação é aria-live polite, não role="alert"', () => {
  for (const s of ['racha-conta', 'vaquinha-presente']) {
    const src = ler(`src/pages/calculadoras/${s}.astro`);
    assert.match(src, /id="erro" aria-live="polite"/, s);
    assert.doesNotMatch(src, /id="erro" role="alert"/, s);
    assert.doesNotMatch(src, /id="erro"[^>]*hidden/, `${s}: região viva não pode nascer com display:none`);
  }
});
