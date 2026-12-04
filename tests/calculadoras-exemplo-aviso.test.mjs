// Toda calculadora com botão "Usar números de exemplo" precisa do aviso "Números só de exemplo" na mesma página,
// e os números de exemplo não podem vazar para JSON-LD, <title> nem meta description (dist/, se existir).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const DIR = RAIZ + 'src/pages/calculadoras/';
const paginas = readdirSync(DIR).filter((f) => f.endsWith('.astro'));

test('botão "Usar números de exemplo" sempre vem com o aviso "Números só de exemplo"', () => {
  for (const f of paginas) {
    const src = readFileSync(DIR + f, 'utf8');
    if (src.includes('Usar números de exemplo')) {
      assert.ok(src.includes('Números só de exemplo'), `${f}: botão de exemplo sem o aviso "Números só de exemplo"`);
    }
  }
});

test('números de exemplo da combustível não aparecem em JSON-LD, title nem description (dist/)', (t) => {
  const slug = 'dividir-combustivel-viagem';
  const dist = RAIZ + `dist/calculadoras/${slug}/index.html`;
  if (!existsSync(dist)) { t.skip('dist/ não existe: rode npm run build para checar'); return; }
  const src = readFileSync(DIR + slug + '.astro', 'utf8');
  const js = src.slice(src.lastIndexOf('<script'));
  const valores = ['distancia', 'consumo', 'preco']
    .map((id) => new RegExp(String.raw`\$\('${id}'\)\.value = '([^']*)'`).exec(js)?.[1])
    .filter(Boolean);
  assert.equal(valores.length, 3, 'não achei os 3 valores de exemplo no código');
  const html = readFileSync(dist, 'utf8');
  const title = /<title>([\s\S]*?)<\/title>/.exec(html)?.[1] ?? '';
  const desc = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
  const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  const variantes = new Set(valores.flatMap((v) => [v, v.replace(',', '.')]));
  for (const [nome, texto] of [['title', title], ['description', desc], ['JSON-LD', ld]]) {
    for (const v of variantes) {
      assert.ok(!new RegExp(String.raw`(?<![\d.,])${v.replace('.', String.raw`\.`)}(?!\d)`).test(texto), `número de exemplo "${v}" apareceu em ${nome}`);
    }
  }
});
