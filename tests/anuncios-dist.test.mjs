// Guarda de monetização: varre o dist/ já construído e reprova anúncio fora das regras.
//
// Marcadores reais (src/components/Anuncio.astro): bloco = <aside aria-label="Publicidade"> com um
// <p>Publicidade</p> e um <ins class="adsbygoogle">. Alerta de golpe = <Dica tipo="alerta"> (src/components/mdx/Dica.astro),
// que gera <aside ... bg-rose-50 ...>; também vale qualquer elemento com class "alerta-golpe" ou data-alerta.
//
// Regras:
//  a) nenhum bloco de anúncio antes do primeiro <h1> da página;
//  b) entre um bloco de anúncio e um alerta de golpe deve haver ao menos 2 elementos de bloco
//     (p, div, h1-h6, ul, ol, table, section, aside, form, figure, blockquote, pre, hr, details, nav) que estejam
//     por inteiro no intervalo e sejam "irmãos de topo" dele (filhos e ancestrais não contam);
//  c) nada de AdSense, GA ou GTM em dist/app/** (telas logadas);
//  d) todo bloco de anúncio exibe o rótulo "Publicidade" (ou "Parceiro").
// Hoje os slots estão vazios (sem blocos): os casos sintéticos provam que cada checagem pega o erro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { validarParceiros, itensAtivos, CALCULADORAS } from '../src/lib/parceiros-calculadora.js';

const BLOCOS = new Set('p div h1 h2 h3 h4 h5 h6 ul ol table section aside form figure blockquote pre hr details nav article header footer main'.split(' '));
const VOID = new Set('area base br col embed hr img input link meta source track wbr'.split(' '));

/** Lista elementos com início, fim (posição após o fechamento), tag, atributos, pai e rótulo/texto. */
function elementos(html) {
  const limpo = html
    .replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length))
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (m) => ' '.repeat(m.length));
  const els = [];
  const pilha = [];
  const re = /<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g;
  let m;
  while ((m = re.exec(limpo))) {
    const [tag, fecha, nome, attrs] = m;
    const n = nome.toLowerCase();
    if (!fecha) {
      const el = { tag: n, attrs, ini: m.index, fimAbre: m.index + tag.length, fim: null, pai: pilha.length ? pilha[pilha.length - 1] : null };
      els.push(el);
      if (!VOID.has(n) && !/\/\s*$/.test(attrs)) pilha.push(el);
      else el.fim = el.fimAbre;
    } else {
      for (let i = pilha.length - 1; i >= 0; i--) {
        if (pilha[i].tag === n) { pilha[i].fim = m.index + tag.length; pilha.length = i; break; }
      }
    }
  }
  for (const e of els) if (e.fim == null) e.fim = limpo.length;
  return { els, limpo };
}

const textoDe = (limpo, e) => limpo.slice(e.fimAbre, e.fim).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
const ancestral = (a, b) => { for (let p = b.pai; p; p = p.pai) if (p === a) return true; return false; };

/** Bloco de anúncio: elemento com aria-label="Publicidade"/"Parceiro" ou que contém <ins class="adsbygoogle">. Fica o mais externo. */
function blocosDeAnuncio(els) {
  const eAd = (e) => /aria-label\s*=\s*["'](Publicidade|Parceiro)["']/i.test(e.attrs) || (e.tag === 'ins' && /adsbygoogle/.test(e.attrs));
  const cand = els.filter(eAd);
  return cand.filter((e) => !cand.some((o) => o !== e && ancestral(o, e)));
}

const ehAlerta = (e) => (e.tag === 'aside' && /bg-rose-50/.test(e.attrs)) || /alerta-golpe|data-alerta/.test(e.attrs);

/** Função pura: devolve a lista de problemas (strings) de um HTML de página. */
export function checarAnuncios(html) {
  const { els, limpo } = elementos(html);
  const problemas = [];
  const anuncios = blocosDeAnuncio(els);
  const h1 = els.find((e) => e.tag === 'h1');
  const alertas = els.filter(ehAlerta);

  for (const a of anuncios) {
    if (!h1 || a.ini < h1.ini) problemas.push('anúncio antes do primeiro <h1>');
    if (!/(Publicidade|Parceiro)/i.test(textoDe(limpo, a))) problemas.push('anúncio sem o rótulo "Publicidade" visível');

    for (const g of alertas) {
      if (ancestral(a, g) || ancestral(g, a)) continue;
      const [ini, fim] = a.fim <= g.ini ? [a.fim, g.ini] : g.fim <= a.ini ? [g.fim, a.ini] : [0, 0];
      const dentro = els.filter((e) => BLOCOS.has(e.tag) && e.ini >= ini && e.fim <= fim && e !== a && e !== g);
      const topo = dentro.filter((e) => !dentro.includes(e.pai));
      if (topo.length < 2) problemas.push(`anúncio a menos de 2 elementos de bloco de um alerta de golpe (${topo.length})`);
    }
  }
  return problemas;
}

const PADROES_APP = [/adsbygoogle/i, /googlesyndication|pagead2|adsense/i, /googletagmanager|google-analytics|gtag\(|\bgtag\b/i];
/** Para páginas de dist/app/: devolve os padrões proibidos achados. */
export function checarPaginaApp(html) {
  return PADROES_APP.filter((r) => r.test(html)).map((r) => `página do app contém ${r.source}`);
}

// ---- casos sintéticos (provam que cada checagem pega o erro) ----
const AD = '<aside class="my-8" aria-label="Publicidade"><p>Publicidade</p><ins class="adsbygoogle" data-ad-slot="1"></ins></aside>';
const ALERTA = '<aside class="rounded bg-rose-50 border-rose-200"><p>Golpe do boleto falso</p></aside>';
const pagina = (corpo) => `<html><body><main>${corpo}</main></body></html>`;

test('sintético: página boa passa', () => {
  assert.deepEqual(checarAnuncios(pagina(`<h1>T</h1><p>a</p>${AD}<p>b</p><p>c</p>${ALERTA}`)), []);
  assert.deepEqual(checarAnuncios(pagina('<h1>T</h1><p>sem anúncio</p>')), []);
});
test('sintético (a): anúncio antes do h1 reprova', () => {
  const p = checarAnuncios(pagina(`${AD}<h1>T</h1><p>a</p>`));
  assert.ok(p.some((x) => /antes do primeiro <h1>/.test(x)), p.join('|'));
});
test('sintético (a): anúncio em página sem h1 reprova', () => {
  assert.ok(checarAnuncios(pagina(`<p>x</p>${AD}`)).some((x) => /h1/.test(x)));
});
test('sintético (b): anúncio colado no alerta reprova, antes e depois', () => {
  assert.ok(checarAnuncios(pagina(`<h1>T</h1>${AD}${ALERTA}`)).some((x) => /alerta de golpe/.test(x)));
  assert.ok(checarAnuncios(pagina(`<h1>T</h1>${ALERTA}<p>só um</p>${AD}`)).some((x) => /alerta de golpe/.test(x)));
  assert.ok(checarAnuncios(pagina(`<h1>T</h1>${ALERTA}<div>${AD}</div>`)).some((x) => /alerta de golpe/.test(x)));
});
test('sintético (b): dois elementos de bloco de folga passam; wrapper do alerta não conta como folga', () => {
  assert.deepEqual(checarAnuncios(pagina(`<h1>T</h1>${ALERTA}<p>1</p><ul><li>2</li></ul>${AD}`)), []);
  assert.ok(checarAnuncios(pagina(`<h1>T</h1>${AD}<p>1</p><div class="mt-6">${ALERTA}</div>`)).some((x) => /alerta de golpe/.test(x)));
});
test('sintético (d): anúncio sem rótulo reprova', () => {
  const sem = '<aside class="my-8"><ins class="adsbygoogle" data-ad-slot="1"></ins></aside>';
  assert.ok(checarAnuncios(pagina(`<h1>T</h1><p>a</p>${sem}`)).some((x) => /rótulo/.test(x)));
  const soAria = '<aside aria-label="Publicidade"><ins class="adsbygoogle"></ins></aside>';
  assert.ok(checarAnuncios(pagina(`<h1>T</h1><p>a</p>${soAria}`)).some((x) => /rótulo/.test(x)));
  const parceiro = '<aside aria-label="Parceiro"><p>Parceiro</p><ins class="adsbygoogle"></ins></aside>';
  assert.deepEqual(checarAnuncios(pagina(`<h1>T</h1><p>a</p>${parceiro}`)), []);
});
test('sintético (c): página do app com AdSense, script ou GA reprova', () => {
  assert.ok(checarPaginaApp('<ins class="adsbygoogle"></ins>').length);
  assert.ok(checarPaginaApp('<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"></script>').length);
  assert.ok(checarPaginaApp('<script src="https://www.googletagmanager.com/gtag/js?id=G-X"></script>').length);
  assert.deepEqual(checarPaginaApp('<html><body><h1>Meus grupos</h1></body></html>'), []);
});

// ---- varredura do dist/ real ----
const DIST = new URL('../dist/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1').replace(/%20/g, ' ');
function htmls(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? htmls(p) : n.endsWith('.html') ? [p] : [];
  });
}
const temDist = existsSync(DIST) && existsSync(join(DIST, 'index.html'));

test('dist/: nenhuma página viola as regras de anúncio (a, b, d)', { skip: temDist ? false : 'dist/ não existe: rode npm run build antes' }, () => {
  const falhas = [];
  for (const f of htmls(DIST)) {
    if (relative(DIST, f).split(/[\\/]/)[0] === 'app') continue;
    for (const p of checarAnuncios(readFileSync(f, 'utf8'))) falhas.push(`${relative(DIST, f)}: ${p}`);
  }
  assert.deepEqual(falhas, []);
});

test('dist/app/: sem AdSense nem GA (c)', { skip: temDist ? false : 'dist/ não existe: rode npm run build antes' }, () => {
  const falhas = [];
  for (const f of htmls(join(DIST, 'app'))) for (const p of checarPaginaApp(readFileSync(f, 'utf8'))) falhas.push(`${relative(DIST, f)}: ${p}`);
  assert.deepEqual(falhas, []);
});

// ---- bloco "Parceiro" das calculadoras ----
const PARCEIRO = '<aside class="my-8" aria-label="Parceiro"><p>Parceiro</p><ul><li><a href="https://ex.com.br" rel="sponsored nofollow noopener">X</a></li></ul></aside>';

test('parceiro: lista vazia no JSON real não gera nada e o JSON é válido', () => {
  const real = JSON.parse(readFileSync(new URL('../src/data/parceiros-calculadora.json', import.meta.url), 'utf8'));
  validarParceiros(real);
  for (const c of CALCULADORAS) assert.deepEqual(itensAtivos(real, c), []);
});

test('parceiro: categorias vedadas reprovam a validação do build', () => {
  const item = (nome, descricao = '') => ({ 'racha-conta': [{ nome, descricao, url: 'https://ex.com.br', ativo: true, ate: '2099-01-01' }] });
  assert.doesNotThrow(() => validarParceiros(item('Contabilidade Silva', 'Abertura e contabilidade para MEI')));
  for (const ruim of ['Despachante Rápido', 'Limpa nome já', 'Crédito fácil', 'Parcelamento de dívidas', 'Empréstimo pessoal'])
    assert.throws(() => validarParceiros(item(ruim)), /vedada/i, ruim);
  assert.throws(() => validarParceiros(item('Ok', 'oferecemos crédito')), /vedada/i);
  assert.throws(() => validarParceiros({ 'racha-conta': [{ nome: 'X', url: 'http://ex.com', ativo: true, ate: '2099-01-01' }] }), /https/);
  assert.throws(() => validarParceiros({ 'outra-calc': [] }), /desconhecida/);
});

test('parceiro: só item ativo e não vencido aparece', () => {
  const d = { 'racha-conta': [
    { nome: 'A', url: 'https://a.com.br', ativo: true, ate: '2099-01-01' },
    { nome: 'B', url: 'https://b.com.br', ativo: false, ate: '2099-01-01' },
    { nome: 'C', url: 'https://c.com.br', ativo: true, ate: '2020-01-01' },
  ] };
  assert.deepEqual(itensAtivos(d, 'racha-conta', '2026-12-03').map((p) => p.nome), ['A']);
});

test('sintético: bloco Parceiro depois do resultado passa; antes do h1 ou colado ao alerta reprova', () => {
  assert.deepEqual(checarAnuncios(pagina(`<h1>T</h1><section><p>resultado</p></section>${PARCEIRO}<p>a</p><p>b</p>${ALERTA}`)), []);
  assert.ok(checarAnuncios(pagina(`${PARCEIRO}<h1>T</h1>`)).some((x) => /h1/.test(x)));
  assert.ok(checarAnuncios(pagina(`<h1>T</h1>${PARCEIRO}${ALERTA}`)).some((x) => /alerta/.test(x)));
});

test('dist/: calculadoras com parceiro usam selo Parceiro e rel sponsored nofollow noopener', { skip: temDist ? false : 'dist/ não existe: rode npm run build antes' }, () => {
  for (const c of CALCULADORAS) {
    const f = join(DIST, 'calculadoras', c, 'index.html');
    if (!existsSync(f)) continue;
    const html = readFileSync(f, 'utf8');
    const bloco = /<aside[^>]*aria-label="Parceiro"[\s\S]*?<\/aside>/.exec(html);
    if (!bloco) continue; // lista vazia: nada aparece
    assert.match(bloco[0], />\s*Parceiro\s*</, c);
    for (const a of bloco[0].match(/<a\b[^>]*>/g) ?? []) assert.match(a, /rel="sponsored nofollow noopener"/, c);
  }
});

test('sintético: bloco "meio" aguardando resultado (visibility oculto, rótulo presente) segue as mesmas regras', () => {
  const aguarda = '<aside class="anuncio-aguarda my-8 min-h-[280px]" aria-label="Publicidade" data-anuncio-aguarda><p>Publicidade</p><ins class="adsbygoogle"></ins></aside>';
  assert.deepEqual(checarAnuncios(pagina(`<h1>T</h1><section><p>resultado</p></section>${aguarda}<p>a</p><p>b</p>${ALERTA}`)), []);
  assert.ok(checarAnuncios(pagina(`${aguarda}<h1>T</h1>`)).some((x) => /h1/.test(x)));
  assert.ok(checarAnuncios(pagina(`<h1>T</h1>${aguarda}${ALERTA}`)).some((x) => /alerta/.test(x)));
  assert.ok(checarAnuncios(pagina('<h1>T</h1><aside aria-label="Publicidade" data-anuncio-aguarda><ins class="adsbygoogle"></ins></aside>')).some((x) => /rótulo/.test(x)));
});
