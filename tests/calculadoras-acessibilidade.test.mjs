// Acessibilidade das calculadoras: (1) no dist/, todo input/select/textarea/button tem nome acessível (label, aria-label,
// aria-labelledby ou texto visível); (2) no fonte, controles criados por JS também têm nome e as mensagens de erro
// citam o campo (nada de "Valor inválido" solto).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { CALCULADORAS } from '../src/lib/parceiros-calculadora.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const attr = (tag, nome) => new RegExp(`\\s${nome}\\s*=\\s*"([^"]*)"`).exec(tag)?.[1];

/** Controles sem nome acessível em um HTML. */
export function controlesSemNome(html) {
  const sem = [];
  const re = /<(input|select|textarea|button)\b([^>]*)>/gi;
  let m;
  while ((m = re.exec(html))) {
    const [tag, nome] = [m[0], m[1].toLowerCase()];
    if (nome === 'input' && /^(hidden|submit|reset)$/i.test(attr(tag, 'type') ?? '')) continue;
    if ((attr(tag, 'aria-label') ?? '').trim() || (attr(tag, 'aria-labelledby') ?? '').trim()) continue;
    const id = attr(tag, 'id');
    if (id && new RegExp(`<label\\b[^>]*\\sfor="${id}"`).test(html)) continue;
    const antes = html.slice(0, m.index);
    if (antes.lastIndexOf('<label') > antes.lastIndexOf('</label>')) continue; // dentro de <label>
    if (nome === 'button') {
      const fim = html.indexOf('</button>', m.index);
      const texto = html.slice(m.index + tag.length, fim).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
      if (texto) continue;
    }
    sem.push(tag.slice(0, 90));
  }
  return sem;
}

/** Mensagens de erro genéricas (sem dizer o campo). */
export const GENERICA = /^\s*(valor|dado|campo|entrada|número|data|par|texto|nome)s?\s+inválid[oa]s?\s*[.!]?\s*$/i;

test('sintético: controles sem nome reprovam, com nome passam', () => {
  assert.equal(controlesSemNome('<input id="a" type="text">').length, 1);
  assert.equal(controlesSemNome('<button type="button"><svg></svg></button>').length, 1);
  assert.deepEqual(controlesSemNome('<label for="a">A</label><input id="a"><button>Ok</button><input type="hidden"><input aria-label="x"><label>B <input></label>'), []);
});
test('sintético: mensagem genérica reprova, com campo passa', () => {
  assert.ok(GENERICA.test('Valor inválido.'));
  assert.ok(!GENERICA.test('Valor do presente: Digite um valor.'));
  assert.ok(!GENERICA.test('Taxa de serviço inválida. Use um número, como 10 ou 12,5.'));
});

for (const slug of CALCULADORAS) {
  const dist = join(RAIZ, `dist/calculadoras/${slug}/index.html`);
  test(`dist: ${slug} — todo controle tem nome acessível`, { skip: existsSync(dist) ? false : 'dist/ não existe: rode npm run build antes' }, () => {
    assert.deepEqual(controlesSemNome(readFileSync(dist, 'utf8')), [], `${slug}: controles sem label/aria-label/texto`);
  });

  const fonte = readFileSync(join(RAIZ, `src/pages/calculadoras/${slug}.astro`), 'utf8');
  const script = fonte.slice(fonte.lastIndexOf('<script'));

  test(`fonte: ${slug} — controles criados por JS têm aria-label, label ou texto`, () => {
    const faltam = [];
    for (const m of script.matchAll(/(?:const|let)\s+(\w+)\s*=\s*document\.createElement\('(input|button|select|textarea)'\)/g)) {
      const v = m[1];
      const nomeado = new RegExp(`\\b${v}\\.setAttribute\\('aria-label(?:ledby)?'|\\b${v}\\.(?:textContent|ariaLabel)\\s*=|\\b${v}\\.id\\s*=|\\.(?:append|appendChild)\\([^)]*\\b${v}\\b`).test(script);
      // textarea temporária de cópia (readonly, fora da tela) não é controle do usuário
      if (!nomeado && !(v === 'ta' && /readonly/.test(script))) faltam.push(`${v} (${m[2]})`);
    }
    assert.deepEqual(faltam, [], `${slug}: controle criado sem nome acessível`);
  });

  test(`fonte: ${slug} — mensagens de erro não são genéricas e valores da tela citam o campo`, () => {
    const msgs = [...script.matchAll(/(?:erro|mostrarErro|(?:Racha|Amigo)Error)\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2]);
    for (const msg of msgs) assert.ok(!GENERICA.test(msg), `${slug}: mensagem genérica "${msg}"`);
    // parseValor direto devolve "Digite um valor." sem o campo: a tela deve usar parseValorCampo / valorDoCampo
    const semAuxiliar = script.replace(/import \{[^}]*\}/g, '').replace(/function valorDoCampo[\s\S]*?\n {4}\}\n/, '');
    assert.ok(!/(^|[^\w.])parseValor\(/.test(semAuxiliar), `${slug}: parseValor direto sem citar o campo`);
  });
}
