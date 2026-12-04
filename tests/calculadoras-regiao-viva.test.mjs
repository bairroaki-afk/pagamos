// Região viva de erro (aria-live ou role="alert") precisa estar sempre no DOM e visível: um elemento que nasce com
// hidden ou display:none e vira visível junto com o texto nem sempre é anunciado pelo leitor de tela.
// Confere o fonte (.astro) e o HTML do dist/ de TODAS as calculadoras.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { CALCULADORAS } from '../src/lib/parceiros-calculadora.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));

/** Devolve as regiões vivas de erro (aria-live com id "erro" ou role=alert) que nascem ocultas, como "<tag ...>" (puro, testável). */
export function regioesVivasOcultas(html) {
  const achadas = [];
  for (const m of html.matchAll(/<([a-z][a-z0-9]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    const attrs = m[2];
    // Região viva de erro: aria-live com id contendo "erro" ou role="alert".
    const vivaErro = (/\saria-live\s*=\s*["']?(polite|assertive)/i.test(attrs) && /\sid\s*=\s*["']?[a-z-]*erro/i.test(attrs)) || /\srole\s*=\s*["']?alert\b/i.test(attrs);
    // O aviso de cookies é um diálogo que nasce oculto de propósito.
    if (!vivaErro || /\srole\s*=\s*["']?dialog\b/i.test(attrs)) continue;
    const hidden = /(^|\s)hidden(\s|=|\/|$)/i.test(attrs);
    const classe = /\sclass\s*=\s*"([^"]*)"/i.exec(attrs)?.[1] ?? '';
    const estilo = /\sstyle\s*=\s*"([^"]*)"/i.exec(attrs)?.[1] ?? '';
    if (hidden || /(^|\s)(?:[a-z]+:)?hidden(\s|$)/.test(classe) || /display\s*:\s*none/i.test(estilo)) achadas.push(m[0]);
  }
  return achadas;
}

test('sintético: reprova hidden, classe hidden e display:none; aprova região visível', () => {
  assert.equal(regioesVivasOcultas('<div id="erro" aria-live="polite" hidden></div>').length, 1);
  assert.equal(regioesVivasOcultas('<p id="erro" role="alert" class="mt-3 hidden"></p>').length, 1);
  assert.equal(regioesVivasOcultas('<div id="erro" aria-live="polite" style="display: none"></div>').length, 1);
  assert.equal(regioesVivasOcultas('<div id="erro" aria-live="polite" class="rounded-xl"></div>').length, 0);
  assert.equal(regioesVivasOcultas('<div id="resultado" aria-live="polite" hidden></div>').length, 0);
  assert.equal(regioesVivasOcultas('<div hidden role="dialog" aria-live="polite"></div>').length, 0);
});

for (const slug of CALCULADORAS) {
  const fonte = readFileSync(join(RAIZ, `src/pages/calculadoras/${slug}.astro`), 'utf8');
  test(`fonte: ${slug} — nenhuma região viva nasce oculta e o JS não a esconde`, () => {
    const corte = fonte.lastIndexOf('<script');
    assert.deepEqual(regioesVivasOcultas(fonte.slice(0, corte)), []);
    const js = fonte.slice(corte);
    assert.doesNotMatch(js, /\$\('erro'\)\.hidden|getElementById\('erro'\)\.hidden/, `${slug}: o JS não pode esconder #erro com .hidden`);
    const fn = (/function mostrarErro\b[\s\S]*?\n\s{2,4}\}/.exec(js)?.[0] ?? '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(fn, /'hidden'|\.hidden\b|display/, `${slug}: mostrarErro não pode usar hidden/display`);
  });
  const dist = join(RAIZ, `dist/calculadoras/${slug}/index.html`);
  test(`dist: ${slug} — nenhuma região viva nasce oculta`, { skip: existsSync(dist) ? false : 'dist/ não existe: rode npm run build antes' }, () => {
    assert.deepEqual(regioesVivasOcultas(readFileSync(dist, 'utf8')), []);
  });
}
