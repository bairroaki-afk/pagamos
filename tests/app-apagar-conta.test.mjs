import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const tela = readFileSync(new URL('../src/pages/app/apagar-conta.astro', import.meta.url), 'utf8');
const home = readFileSync(new URL('../src/pages/app/index.astro', import.meta.url), 'utf8');
const servico = readFileSync(new URL('../app/lib/servico.js', import.meta.url), 'utf8');
const anuncie = readFileSync(new URL('../src/pages/anuncie.astro', import.meta.url), 'utf8');

test('tela 10: layout app (sem anúncio/GA), 48 px e foco visível', () => {
  assert.match(tela, /<Base [^>]*\bapp>/);
  assert.match(tela, /min-h-\[48px\]/);
  assert.match(tela, /focus-visible:ring-4 focus-visible:ring-marca\/40/);
  assert.doesNotMatch(tela, /adsbygoogle|gtag|googletagmanager/i);
});

test('tela 10: botão só ativa com APAGAR e chama DELETE /api/conta', () => {
  assert.match(tela, /disabled/);
  assert.match(tela, /=== 'APAGAR'/);
  assert.match(tela, /chamarApi\('\/api\/conta', \{ method: 'DELETE' \}\)/);
  assert.match(tela, /teste_fechado/);
  assert.match(tela, /location\.assign\('\/'\)/);
});

test('tela 10: texto bate com o que apagarConta faz', () => {
  assert.match(tela, /Ex-membro/);
  assert.match(servico, /nome = 'Ex-membro', email = NULL/);
  assert.match(servico, /DELETE FROM chaves_pix/);
  assert.match(servico, /DELETE FROM convites WHERE criado_por/);
  assert.match(servico, /foto_chave = NULL/);
  assert.match(tela, /chave Pix é apagada/);
  assert.match(tela, /fotos de cupom/);
  assert.match(tela, /convites que você criou/);
  assert.match(tela, /membro mais antigo/);
  assert.match(servico, /ORDER BY entrou_em ASC/);
  assert.match(tela, /grupo inteiro é apagado/);
  assert.doesNotMatch(tela, /7 dias/, 'o código apaga na hora; não prometer prazo');
});

test('tela 10: link discreto em /app/ e nada de dado pedido fora do app', () => {
  assert.match(home, /Apagar minha conta[\s\S]{0,200}\/app\/apagar-conta\//);
  assert.doesNotMatch(tela, /type="(password|email|tel)"/);
});

test('anuncie: preços sugeridos, sem "sob consulta" nem promessa', () => {
  assert.doesNotMatch(anuncie, /sob consulta/i);
  assert.match(anuncie, /a partir de R\$ 90 por mês/);
  assert.match(anuncie, /a partir de R\$ 120 por mês por calculadora/);
  assert.match(anuncie, /dezembro de 2026, negociáveis/);
  assert.doesNotMatch(anuncie, /garantid/i);
});
