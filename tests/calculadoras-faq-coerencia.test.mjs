// Coerência do FAQ e dos metadados das calculadoras, sobre o dist/ gerado: título e descrição existem e são únicos;
// o JSON-LD FAQPage é JSON válido e cada pergunta/resposta dele aparece na seção "Perguntas frequentes" visível
// (o texto visível é a fonte; o JSON-LD que o Google lê não pode divergir dele), com a mesma quantidade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { CALCULADORAS } from '../src/lib/parceiros-calculadora.js';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Texto normalizado: sem tags, entidades decodificadas, espaços colapsados. */
export function normalizar(html) {
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, d, h, n) =>
      d ? String.fromCodePoint(Number(d)) : h ? String.fromCodePoint(parseInt(h, 16)) : (ENTIDADES[n.toLowerCase()] ?? m))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Primeiro <title> e <meta name="description"> (texto normalizado) de um HTML. */
export function metadados(html) {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const meta = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]).find((t) => /\sname\s*=\s*"description"/i.test(t));
  const description = meta && /\scontent\s*=\s*"([^"]*)"/i.exec(meta)?.[1];
  return { title: normalizar(title ?? ''), description: normalizar(description ?? '') };
}

/** Blocos JSON-LD FAQPage (já em objeto). Lança se algum bloco JSON-LD não for JSON válido. */
export function faqJsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*"application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    const dado = JSON.parse(m[1]);
    for (const no of Array.isArray(dado) ? dado : [dado]) if (no?.['@type'] === 'FAQPage') out.push(no);
  }
  return out;
}

/** Divergências entre o FAQ do JSON-LD e o FAQ visível (seção que começa no h2 "Perguntas frequentes"). */
export function divergenciasFaq(html) {
  const blocos = faqJsonLd(html);
  if (blocos.length === 0) return [];
  const problemas = [];
  if (blocos.length > 1) problemas.push(`${blocos.length} blocos FAQPage na mesma página`);
  const itens = blocos.flatMap((b) => b.mainEntity ?? []);
  const h2 = /<h2\b[^>]*>\s*Perguntas frequentes\s*<\/h2>/i.exec(html);
  if (!h2) return [...problemas, 'JSON-LD FAQPage sem seção visível "Perguntas frequentes"'];
  const resto = html.slice(h2.index + h2[0].length);
  const secao = resto.slice(0, resto.indexOf('</section>') === -1 ? undefined : resto.indexOf('</section>'));
  // Pares (pergunta, resposta) visíveis, na ordem da página: <summary> e o texto restante de cada <details>.
  const visiveis = [...secao.matchAll(/<details\b[^>]*>([\s\S]*?)<\/details>/gi)].map((d) => ({
    // O ícone decorativo (aria-hidden, ex.: "+") não faz parte da pergunta.
    q: normalizar((/<summary\b[^>]*>([\s\S]*?)<\/summary>/i.exec(d[1])?.[1] ?? '').replace(/<span\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span>/gi, '')),
    a: normalizar(/<\/summary>([\s\S]*)$/i.exec(d[1])?.[1] ?? ''),
  }));
  if (visiveis.length !== itens.length) problemas.push(`JSON-LD tem ${itens.length} pergunta(s), a página mostra ${visiveis.length}`);
  // Igualdade exata e na mesma ordem (substring aceitaria pergunta repetida ou resposta truncada).
  itens.forEach((it, i) => {
    const q = normalizar(it?.name ?? '');
    const a = normalizar(it?.acceptedAnswer?.text ?? '');
    const v = visiveis[i];
    if (!q) problemas.push(`pergunta ${i + 1} vazia no JSON-LD`);
    else if (v && v.q !== q) problemas.push(`pergunta ${i + 1} do JSON-LD difere da página: "${q.slice(0, 70)}"`);
    if (!a) problemas.push(`resposta ${i + 1} vazia no JSON-LD`);
    else if (v && v.a !== a) problemas.push(`resposta ${i + 1} do JSON-LD difere da página: "${a.slice(0, 70)}"`);
  });
  return problemas;
}

// ---- casos sintéticos ----
const LD = (itens) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: itens.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })}</script>`;
const FAQ = (itens) => `<section><h2 class="x">Perguntas frequentes</h2>${itens.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>`;
const PAR = [['Pode  pagar?', 'Sim, &quot;pode&quot;.'], ['Quanto?', 'R$ 10']];

test('sintético: JSON-LD igual à tela passa (entidades e espaços normalizados)', () => {
  assert.deepEqual(divergenciasFaq(LD([['Pode pagar?', 'Sim, "pode".'], ['Quanto?', 'R$ 10']]) + FAQ(PAR)), []);
});
test('sintético: resposta diferente, pergunta ausente e quantidade distinta reprovam', () => {
  assert.equal(divergenciasFaq(LD([['Pode pagar?', 'Sim, "pode".'], ['Quanto?', 'R$ 11']]) + FAQ(PAR)).length, 1);
  assert.equal(divergenciasFaq(LD([['Pode pagar?', 'Sim, "pode".'], ['Outra?', 'R$ 10']]) + FAQ(PAR)).length, 1);
  assert.ok(divergenciasFaq(LD([PAR[0]]) + FAQ(PAR)).some((p) => /1 pergunta/.test(p)));
});
test('sintético: pergunta repetida, ordem trocada, resposta truncada e pergunta a mais reprovam', () => {
  assert.ok(divergenciasFaq(LD([PAR[0], PAR[0]]) + FAQ(PAR)).length > 0);
  assert.ok(divergenciasFaq(LD([PAR[1], PAR[0]]) + FAQ(PAR)).length > 0);
  assert.ok(divergenciasFaq(LD([['Pode pagar?', 'Sim'], PAR[1]]) + FAQ(PAR)).length > 0);
  assert.ok(divergenciasFaq(LD([...PAR, ['Extra?', 'x']]) + FAQ(PAR)).length > 0);
});
test('sintético: JSON-LD inválido lança; página sem FAQPage passa', () => {
  assert.throws(() => faqJsonLd('<script type="application/ld+json">{oops</script>'));
  assert.deepEqual(divergenciasFaq('<p>nada</p>'), []);
});

// ---- dist/ ----
const dist = (slug) => join(RAIZ, `dist/calculadoras/${slug}/index.html`);
const falta = CALCULADORAS.some((s) => !existsSync(dist(s))) ? 'dist/ não existe: rode npm run build antes' : false;
const paginas = falta ? {} : Object.fromEntries(CALCULADORAS.map((s) => [s, readFileSync(dist(s), 'utf8')]));

for (const slug of CALCULADORAS) {
  test(`dist: ${slug} — título e descrição preenchidos`, { skip: falta }, () => {
    const { title, description } = metadados(paginas[slug]);
    assert.ok(title, `${slug}: <title> vazio`);
    assert.ok(description, `${slug}: <meta name="description"> vazia`);
  });
  test(`dist: ${slug} — JSON-LD é JSON válido e o FAQ bate com o FAQ visível`, { skip: falta }, () => {
    assert.deepEqual(divergenciasFaq(paginas[slug]), [], `${slug}: FAQ do JSON-LD diverge da página`);
  });
}

test('dist: título e descrição únicos entre as calculadoras', { skip: falta }, () => {
  for (const campo of ['title', 'description']) {
    const vistos = new Map();
    for (const slug of CALCULADORAS) {
      const v = metadados(paginas[slug])[campo];
      assert.ok(!vistos.has(v), `${campo} repetido em ${vistos.get(v)} e ${slug}: "${v.slice(0, 70)}"`);
      vistos.set(v, slug);
    }
  }
});
