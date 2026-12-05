// Contrato do limite do nome do grupo (tela 3 do app): uma fonte só para validação, maxlength e texto de ajuda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_NOME_GRUPO, AJUDA_NOME_GRUPO, validarNomeGrupo } from '../app/lib/ui.js';

const tela = readFileSync(new URL('../src/pages/app/novo-grupo.astro', import.meta.url), 'utf8');
const servico = readFileSync(new URL('../app/lib/servico.js', import.meta.url), 'utf8');

test('limite do nome fixado em 60 (mudar exige decisão do CEO)', () => {
  assert.equal(MAX_NOME_GRUPO, 60);
});

test('validação aceita exatamente o limite e recusa um a mais, citando a constante', () => {
  assert.deepEqual(validarNomeGrupo('a'.repeat(MAX_NOME_GRUPO)), { ok: true, nome: 'a'.repeat(MAX_NOME_GRUPO) });
  assert.equal(validarNomeGrupo('a'.repeat(MAX_NOME_GRUPO + 1)).erro, `Use até ${MAX_NOME_GRUPO} caracteres.`);
});

test('texto de ajuda cita o limite real', () => {
  assert.ok(AJUDA_NOME_GRUPO.includes(`${MAX_NOME_GRUPO} caracteres`));
});

test('tela usa a constante no maxlength e liga a ajuda ao campo, sem número escrito à mão', () => {
  assert.match(tela, /maxlength=\{MAX_NOME_GRUPO\}/);
  assert.doesNotMatch(tela, /maxlength="\d+"/);
  assert.match(tela, /aria-describedby="ajuda-nome erro"/);
  assert.match(tela, /id="ajuda-nome"[^>]*>\{AJUDA_NOME_GRUPO\}</);
});

test('servidor nunca é mais estrito que a tela (nome aceito na tela não pode dar erro no servidor)', () => {
  const m = /texto\(nome,\s*(\d+),\s*'O nome do grupo'\)/.exec(servico);
  assert.ok(m, 'limite do servidor não encontrado em criarGrupo');
  assert.ok(Number(m[1]) >= MAX_NOME_GRUPO);
});
