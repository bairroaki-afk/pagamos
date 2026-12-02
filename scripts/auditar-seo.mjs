// Auditoria de SEO do site gerado (rodar depois de npm run build): node scripts/auditar-seo.mjs
// Verifica em cada HTML de dist/: title (≤60), description (≤160), canonical absoluto e coerente,
// exatamente um H1, hierarquia de títulos sem saltos (H2 → H4), imagens com alt, og:title e JSON-LD válido.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const SITE = 'https://pagamos.com.br';
const ignorar = ['404.html'];

const arquivos = [];
(function andar(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) { if (!['_astro', 'pagefind'].includes(f)) andar(p); }
    else if (f.endsWith('.html')) arquivos.push(p);
  }
})(DIST);

const texto = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
let problemas = 0;
const titulos = new Map();

for (const arq of arquivos) {
  const rel = relative(DIST, arq).split(sep).join('/');
  if (ignorar.includes(rel)) continue;
  const html = readFileSync(arq, 'utf8');
  const url = '/' + rel.replace(/index\.html$/, '');
  const erros = [];

  const title = texto(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
  if (!title) erros.push('sem <title>');
  else if (title.length > 60 && !html.includes('name="robots" content="noindex')) erros.push(`title com ${title.length} caracteres`);
  if (title) titulos.set(title, [...(titulos.get(title) ?? []), url]);

  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1];
  if (!desc) erros.push('sem meta description');
  else if (texto(desc).length > 160) erros.push(`description com ${texto(desc).length} caracteres`);

  const canon = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (!canon) erros.push('sem canonical');
  else if (canon !== SITE + url) erros.push(`canonical diferente da URL: ${canon}`);

  const h1s = html.match(/<h1[\s>]/g)?.length ?? 0;
  if (h1s !== 1) erros.push(`${h1s} H1 na página`);

  // Hierarquia dentro do conteúdo principal
  const main = html.match(/<main[\s\S]*<\/main>/)?.[0] ?? html;
  let anterior = 1;
  for (const m of main.matchAll(/<h([1-6])[\s>]/g)) {
    const n = Number(m[1]);
    if (n > anterior + 1) { erros.push(`salto de H${anterior} para H${n}`); break; }
    anterior = n;
  }

  for (const img of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\balt="/.test(img[0])) { erros.push('imagem sem alt'); break; }
  }
  if (!html.includes('property="og:title"')) erros.push('sem og:title');
  for (const j of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(j[1]); } catch { erros.push('JSON-LD inválido'); }
  }

  if (erros.length) {
    problemas += erros.length;
    console.log(`✗ ${url}\n   - ${erros.join('\n   - ')}`);
  }
}

for (const [t, urls] of titulos) {
  if (urls.length > 1) { problemas++; console.log(`✗ title repetido "${t}": ${urls.join(', ')}`); }
}

console.log(`\n${arquivos.length} páginas auditadas, ${problemas} problema(s).`);
process.exit(problemas ? 1 : 0);
