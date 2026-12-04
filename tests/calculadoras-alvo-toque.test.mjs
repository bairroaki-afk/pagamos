// Alvo de toque mínimo de 48 px nas calculadoras: botões, resumos (summary), links em botão, checkboxes (pelo rótulo
// que os envolve) e campos. Reprova min-h-[Npx] com N < 48 e h-N / w-N abaixo de h-12 nas classes do fonte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { CALCULADORAS } from '../src/lib/parceiros-calculadora.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const OK48 = /min-h-\[48px\]|min-h-12(?:\s|$)|(?:^|\s)h-12(?:\s|$)/;

/** Problemas de alvo de toque num fonte .astro (puro, testável). */
export function alvosPequenos(fonte) {
  const ruins = [];
  for (const m of fonte.matchAll(/min-h-\[(\d+)px\]/g)) if (Number(m[1]) < 48) ruins.push(m[0]);
  for (const m of fonte.matchAll(/(?:^|[\s"'])(h-(?:[1-9]|10|11))(?=[\s"'])/g)) {
    // h-5/h-6 em <input type=checkbox> é o desenho da caixa; o alvo é o rótulo (conferido abaixo)
    if (/^h-[56]$/.test(m[1])) continue;
    ruins.push(m[1]);
  }
  for (const m of fonte.matchAll(/<(button|summary)\b([^>]*)>/g)) {
    const classe = /class="([^"]*)"/.exec(m[2])?.[1] ?? '';
    if (!OK48.test(classe)) ruins.push(`<${m[1]}> sem 48 px: ${m[0].slice(0, 70)}`);
  }
  // rótulo estático que envolve um checkbox
  for (const m of fonte.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/g)) {
    if (/type="checkbox"/.test(m[2]) && !OK48.test(/class="([^"]*)"/.exec(m[1])?.[1] ?? '')) ruins.push(`rótulo de checkbox sem 48 px: ${m[0].slice(0, 70)}`);
  }
  // rótulo criado por JS antes de um checkbox
  const linhas = fonte.split('\n');
  linhas.forEach((l, i) => {
    if (!/\.type = 'checkbox'/.test(l)) return;
    const antes = linhas.slice(Math.max(0, i - 6), i).join('\n');
    const lab = [...antes.matchAll(/\w+\.className = '([^']*)'/g)].map((x) => x[1]).filter((c) => /cursor-pointer|items-center/.test(c)).pop();
    if (!lab || !OK48.test(lab)) ruins.push(`checkbox criado por JS sem rótulo de 48 px (linha ${i + 1})`);
  });
  // botões e links criados por JS (b.className, w.className, rm.className...)
  for (const m of fonte.matchAll(/(\w+)\.className = '([^']*)'/g)) {
    const criadoComo = new RegExp(String.raw`\b${m[1]}\s*=\s*document\.createElement\('(button|a)'\)`).test(fonte);
    if (criadoComo && !OK48.test(m[2])) ruins.push(`botão criado por JS sem 48 px: ${m[2].slice(0, 60)}`);
  }
  return ruins;
}

test('sintético: reprova alvos de 44 px e aprova 48 px', () => {
  assert.equal(alvosPequenos('<button type="button" class="min-h-[44px] w-full">x</button>').length >= 1, true);
  assert.equal(alvosPequenos('<button type="button" class="h-11 w-11">x</button>').length >= 1, true);
  assert.equal(alvosPequenos('<summary class="cursor-pointer">x</summary>').length, 1);
  assert.equal(alvosPequenos('<label class="flex items-center"><input type="checkbox" class="h-6 w-6" /></label>').length, 1);
  assert.deepEqual(alvosPequenos('<button type="button" class="min-h-[48px] w-full">x</button><label class="flex min-h-[48px]"><input type="checkbox" class="h-6 w-6" /></label>'), []);
});

for (const slug of CALCULADORAS) {
  test(`${slug}: nenhum botão, resumo ou checkbox abaixo de 48 px`, () => {
    const fonte = readFileSync(join(RAIZ, `src/pages/calculadoras/${slug}.astro`), 'utf8');
    assert.deepEqual(alvosPequenos(fonte), []);
  });
}
