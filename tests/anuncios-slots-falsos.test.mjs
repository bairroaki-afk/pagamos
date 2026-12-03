// Guarda de monetização com slots LIGADOS. tests/anuncios-dist.test.mjs só varre o dist/ sem slot de AdSense
// (nenhum bloco aparece), então uma violação só surgiria depois de configurar os slots (aconteceu às 17h).
// Aqui o build roda com PAGAMOS_SLOTS_FALSOS=1 (lido em src/components/Anuncio.astro, só neste build) numa pasta
// separada (dist-slots-falsos/, no .gitignore) e as mesmas regras de posição de scripts/anuncios-regras.mjs são aplicadas.
// src/config.ts não é tocado e o dist/ de produção não muda. Build demora ~1 min: roda no `npm test` e sozinho em `npm run test:slots`.
// Para reaproveitar um build já feito: PAGAMOS_SLOTS_REUSAR=1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checarAnuncios, checarPaginaApp } from '../scripts/anuncios-regras.mjs';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const SAIDA = join(RAIZ, 'dist-slots-falsos');

function htmls(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? htmls(p) : n.endsWith('.html') ? [p] : [];
  });
}

test('build com slots falsos: nenhuma página viola as regras de anúncio e há blocos reais para conferir', { timeout: 600_000 }, () => {
  if (process.env.PAGAMOS_SLOTS_REUSAR !== '1' || !existsSync(join(SAIDA, 'index.html'))) {
    rmSync(SAIDA, { recursive: true, force: true });
    execFileSync(process.execPath, [join(RAIZ, 'node_modules/astro/astro.js'), 'build', '--outDir', 'dist-slots-falsos'], {
      cwd: RAIZ,
      env: { ...process.env, PAGAMOS_SLOTS_FALSOS: '1' },
      stdio: 'pipe',
      maxBuffer: 64 * 1024 * 1024,
    });
  }
  const falhas = [];
  let paginasComAnuncio = 0;
  let blocos = 0;
  for (const f of htmls(SAIDA)) {
    const rel = relative(SAIDA, f);
    const html = readFileSync(f, 'utf8');
    if (rel.split(/[\/]/)[0] === 'app') {
      for (const p of checarPaginaApp(html)) falhas.push(`${rel}: ${p}`);
      continue;
    }
    const n = (html.match(/aria-label="Publicidade"/g) ?? []).length;
    if (n) { paginasComAnuncio++; blocos += n; }
    for (const p of checarAnuncios(html)) falhas.push(`${rel}: ${p}`);
  }
  // sem isto o teste seria vazio (slots não ligaram) e passaria à toa
  assert.ok(paginasComAnuncio > 0 && blocos > 0, 'o build com slots falsos não gerou nenhum bloco de anúncio: o teste não prova nada');
  assert.deepEqual(falhas, []);
});
