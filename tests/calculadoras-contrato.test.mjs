// Contrato das calculadoras: toda página nova em src/pages/calculadoras/ precisa constar em todas as listas que a protegem.
// A mensagem de falha diz o slug e a lista que falta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { CALCULADORAS } from '../src/lib/parceiros-calculadora.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const ler = (p) => readFileSync(join(RAIZ, p), 'utf8');
const slugs = readdirSync(join(RAIZ, 'src/pages/calculadoras'), { withFileTypes: true })
  .filter((d) => (d.isFile() && /\.astro$/.test(d.name) && d.name !== 'index.astro') || (d.isDirectory() && existsSync(join(RAIZ, 'src/pages/calculadoras', d.name, 'index.astro'))))
  .map((d) => d.name.replace(/\.astro$/, ''))
  .sort();

/** Devolve as faltas no formato "slug: falta na lista X". */
export function faltas(slug, listas) {
  return Object.entries(listas).filter(([, ok]) => !ok).map(([nome]) => `${slug}: falta na lista "${nome}"`);
}

test('sintético: a mensagem cita o slug e a lista faltante', () => {
  assert.deepEqual(faltas('nova', { a: true, 'sitemap.xml.ts': false }), ['nova: falta na lista "sitemap.xml.ts"']);
});

test('há calculadoras para varrer', () => assert.ok(slugs.length >= 6, slugs.join(',')));

const indice = ler('src/pages/calculadoras/index.astro');
const sitemap = ler('src/pages/sitemap.xml.ts');
const botao = ler('tests/calculadoras-botao-principal.test.mjs');
const meio = ler('tests/aviso-e-anuncio-meio.test.mjs');
const sitemapDist = existsSync(join(RAIZ, 'dist/sitemap.xml')) ? ler('dist/sitemap.xml') : null;

test('cada calculadora consta em todas as listas (parceiros, anúncio meio, botão principal, índice, sitemap)', () => {
  const problemas = [];
  for (const s of slugs) {
    problemas.push(...faltas(s, {
      'CALCULADORAS em src/lib/parceiros-calculadora.js': CALCULADORAS.includes(s),
      'botão principal (PRINCIPAIS/SEM_BOTAO em tests/calculadoras-botao-principal.test.mjs)': new RegExp(`['"]${s}['"]`).test(botao),
      'índice /calculadoras/ (slug em src/pages/calculadoras/index.astro)': new RegExp(`slug: *['"]${s}['"]`).test(indice),
      'sitemap (src/pages/sitemap.xml.ts)': sitemap.includes(`/calculadoras/${s}/`),
      ...(sitemapDist ? { 'dist/sitemap.xml': sitemapDist.includes(`/calculadoras/${s}/`) } : {}),
    }));
  }
  for (const c of CALCULADORAS) if (!slugs.includes(c)) problemas.push(`${c}: está em CALCULADORAS mas não tem página em src/pages/calculadoras/`);
  assert.deepEqual(problemas, []);
});

test('os testes de anúncio "meio" e de botão principal leem a lista da fonte única', () => {
  assert.match(meio, /CALCULADORAS as CALCS[\s\S]{0,40}parceiros-calculadora/, 'aviso-e-anuncio-meio.test.mjs deve importar CALCULADORAS');
  assert.match(botao, /import \{ CALCULADORAS \}/, 'calculadoras-botao-principal.test.mjs deve importar CALCULADORAS');
  for (const s of slugs) assert.ok(CALCULADORAS.includes(s), `${s}: falta na lista "CALCULADORAS" (usada pelo teste de anúncio meio)`);
});

test('functions/api não importa nem chama apagarFotosVencidas', () => {
  const achados = [];
  const varrer = (dir) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, d.name);
      if (d.isDirectory()) varrer(p);
      else if (/\.(js|mjs|ts)$/.test(d.name) && /apagarFotosVencidas/.test(readFileSync(p, 'utf8'))) achados.push(p.replace(RAIZ, ''));
    }
  };
  const base = join(RAIZ, 'functions/api');
  if (existsSync(base)) varrer(base);
  assert.deepEqual(achados, [], 'apagarFotosVencidas só pode rodar no worker agendado, nunca em rota de API');
});
