// Regras de posição de anúncio, compartilhadas por tests/anuncios-dist.test.mjs e tests/anuncios-slots-falsos.test.mjs.
// As regras (a)-(d) estão descritas no topo de tests/anuncios-dist.test.mjs.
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

