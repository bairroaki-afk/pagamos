// UX/UI: o botão "Usar números de exemplo" da dividir-combustivel-viagem só preenche os campos (sem salvar nada,
// sem agir antes do toque), vem com o aviso de que os números não são preço de hoje e leva a um resultado sem erro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dividirCombustivel, parseNumero, parseValor } from '../src/lib/combustivel.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const fonte = readFileSync(RAIZ + 'src/pages/calculadoras/dividir-combustivel-viagem.astro', 'utf8');
const html = fonte.slice(0, fonte.lastIndexOf('<script'));
const js = fonte.slice(fonte.lastIndexOf('<script'));

test('botão de exemplo existe, com alvo de 48 px e rótulo claro', () => {
  const tag = /<button\b[^>]*\bid="exemplo"[^>]*>/.exec(html)?.[0];
  assert.ok(tag, 'botão #exemplo não encontrado');
  assert.match(tag, /type="button"/);
  assert.match(tag, /min-h-\[48px\]/);
  assert.match(html, /id="exemplo"[^>]*>Usar números de exemplo<\/button>/);
});

test('aviso visível ao lado do botão, com o texto combinado', () => {
  const aviso = /<p id="aviso-exemplo"([^>]*)>([^<]*)<\/p>/.exec(html);
  assert.ok(aviso, 'aviso não encontrado');
  assert.equal(aviso[2], 'Números só de exemplo: troque pelos da sua viagem. Não são preço de combustível nem de pedágio de hoje.');
  assert.doesNotMatch(aviso[1], /hidden|display\s*:\s*none/);
});

test('o exemplo só roda no clique, preenche os campos, calcula e não salva nada', () => {
  const clique = /\$\('exemplo'\)\.addEventListener\('click', \(\) => \{([\s\S]*?)\n    \}\);/.exec(js)?.[1];
  assert.ok(clique, 'handler de clique do exemplo não encontrado');
  assert.match(clique, /calcular\(\)/);
  assert.doesNotMatch(js, /localStorage|sessionStorage|indexedDB|document\.cookie/);
  // fora do handler, ninguém chama o preenchimento: o exemplo não aparece sozinho
  assert.equal([...js.matchAll(/\$\('exemplo'\)/g)].length, 1);
});

test('os números de exemplo produzem resultado sem erro', () => {
  const v = (id) => { const k = "$('" + id + "').value = '"; const i = js.indexOf(k); return i < 0 ? undefined : js.slice(i + k.length, js.indexOf("'", i + k.length)); };
  const r = dividirCombustivel({
    distanciaCent: parseNumero(v('distancia')),
    consumoCent: parseNumero(v('consumo')),
    precoLitroCentavos: parseValor(v('preco')),
    extrasCentavos: v('extras') ? parseValor(v('extras')) : 0,
    pessoas: 4,
    motoristaNaoPaga: false,
    idaVolta: false,
  });
  assert.ok(r.total > 0);
  assert.equal(r.partes.reduce((a, p) => a + p.centavos, 0), r.total);
});
