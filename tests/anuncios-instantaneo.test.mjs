// Instantâneo do HTML de anúncio em produção (dist/ SEM PAGAMOS_SLOTS_FALSOS).
// Prova que a leitura de PAGAMOS_SLOTS_FALSOS em src/components/Anuncio.astro não muda a saída real.
// Hoje os slots estão vazios: o esperado é nenhum bloco de anúncio. Se um dia houver slot, o teste falha
// até alguém aprovar a mudança: ATUALIZAR_INSTANTANEO=1 npm test (e revisar o diff do JSON).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const ARQ = fileURLToPath(new URL('./instantaneos/anuncios-producao.json', import.meta.url));
const temDist = existsSync(join(DIST, 'index.html'));

function htmls(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? htmls(p) : n.endsWith('.html') ? [p] : [];
  });
}
// Blocos do componente: <aside ... aria-label="Publicidade" ...>...</aside>, mais o script de carregamento do AdSense.
function extrair(html) {
  const blocos = html.match(/<aside\b[^>]*aria-label="Publicidade"[\s\S]*?<\/aside>/g) ?? [];
  const adsense = /adsbygoogle|pagead2\.googlesyndication/.test(html);
  return { blocos, adsense };
}
function coletar() {
  const out = {};
  for (const f of htmls(DIST).sort()) {
    const { blocos, adsense } = extrair(readFileSync(f, 'utf8').replace(/\r\n/g, '\n'));
    if (blocos.length || adsense) out[relative(DIST, f).split(sep).join('/')] = { blocos, adsense };
  }
  return out;
}

test('dist/ de produção: HTML dos anúncios igual ao instantâneo versionado', { skip: temDist ? false : 'dist/ não existe: rode npm run build antes' }, () => {
  assert.equal(process.env.PAGAMOS_SLOTS_FALSOS, undefined, 'rode sem PAGAMOS_SLOTS_FALSOS: este teste é do build de produção');
  const atual = { versao: 1, paginas: coletar() };
  if (process.env.ATUALIZAR_INSTANTANEO === '1') {
    mkdirSync(dirname(ARQ), { recursive: true });
    writeFileSync(ARQ, JSON.stringify(atual, null, 2) + '\n');
    return;
  }
  assert.ok(existsSync(ARQ), 'Instantâneo não existe (tests/instantaneos/anuncios-producao.json). Com um build de produção atualizado, gere com ATUALIZAR_INSTANTANEO=1 e revise o arquivo antes de versionar.');
  const esperado = JSON.parse(readFileSync(ARQ, 'utf8'));
  assert.deepEqual(atual, esperado, 'O HTML de anúncio em produção mudou. Se for intencional, revise e rode com ATUALIZAR_INSTANTANEO=1.');
});
