import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { checarTexto, checarArquivos, textoDeAstro, textoDeJson } from '../scripts/checar-publicidade.mjs';

const regras = (t) => checarTexto(t).map((a) => a.regra);

test('reprova número de audiência', () => {
  for (const t of ['Mais de 10 mil visitas por mês.', 'Temos 50.000 acessos.', '2 milhões de leitores', '15k seguidores', 'acessos por mês crescendo', '1,5 mil usuários']) {
    assert.ok(checarTexto(t).length > 0, t);
  }
});

test('reprova depoimento, garantia, superlativo e prova social vaga', () => {
  assert.deepEqual(regras('Veja o depoimento de quem contratou.'), ['"depoimento"']);
  assert.deepEqual(regras('Resultado garantido para o seu MEI.'), ['"garantido"']);
  assert.deepEqual(regras('Oferecemos garantia de satisfação.'), ['"garantia de"']);
  assert.deepEqual(regras('Somos o melhor escritório da cidade.'), ['"o melhor"']);
  assert.deepEqual(regras('Contador líder em MEI.'), ['"líder"']);
  assert.deepEqual(regras('Milhares de clientes confiam.'), ['"milhares de"']);
  assert.deepEqual(regras('Aprovado por contadores.'), ['"aprovado por"']);
});

test('aceita frases negativas óbvias e texto limpo', () => {
  for (const t of [
    'Não divulgamos audiência.', 'O Pagamos não mostra depoimentos.', 'Nunca prometemos resultado garantido.',
    'Sem garantia de resultado.', 'Não aceitamos anúncio com "o melhor preço".',
    'O site é novo, no ar desde dezembro de 2026. Dados de audiência são enviados sob pedido.',
    'Valores: sob consulta. Parceiro marcado como "Parceiro".',
  ]) assert.deepEqual(checarTexto(t), [], t);
});

test('a negação só vale na mesma frase e antes do termo', () => {
  assert.ok(checarTexto('Não temos taxa. Somos o melhor.').length > 0);
  assert.ok(checarTexto('Somos o melhor, sem dúvida.').length > 0);
});

test('extrai texto de .astro (sem frontmatter/script) e de JSON (só valores)', () => {
  const astro = '---\nconst x = "o melhor";\n---\n<p>Olá <b>mundo</b></p><script>const y = "líder"</script>';
  assert.deepEqual(checarTexto(textoDeAstro(astro)), []);
  assert.deepEqual(regras(textoDeAstro('<p>Contador <b>líder</b> em MEI</p>')), ['"líder"']);
  assert.deepEqual(regras(textoDeAstro('<img alt="aprovado por 3 mil clientes" />')), ['"aprovado por"']);
  assert.deepEqual(regras(textoDeJson('[{"nome":"X","descricao":"Resultado garantido"}]')), ['"garantido"']);
  assert.deepEqual(checarTexto(textoDeJson('{"depoimento":"ok"}')), []); // chave não conta, só o valor
});

test('arquivos atuais de publicidade passam (anuncie, parceiros-*.json, componentes de parceiro)', () => {
  assert.deepEqual(checarArquivos(), []);
});

test('rodando como script: exit 0 hoje e mensagem de contagem', () => {
  const r = spawnSync(process.execPath, ['scripts/checar-publicidade.mjs'], { encoding: 'utf8', cwd: new URL('../', import.meta.url) });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /0 problema\(s\)/);
});

test('unidades extras de audiência; negação em outra oração não vale', () => {
  assert.ok(checarTexto('Mais de 5 mil pessoas já usam.').length > 0);
  assert.ok(checarTexto('Foram 30 mil impressões.').length > 0);
  assert.ok(checarTexto('Sem custo, resultado garantido.').length > 0);
  assert.deepEqual(checarTexto('Não divulgamos número de visitas por mês.'), []);
});
