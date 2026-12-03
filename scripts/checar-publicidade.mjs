// Checagem de publicidade (roda antes do build): REPROVA texto de anúncio/parceiro que prometa o que não podemos provar.
// Arquivos: página /anuncie/, src/data/parceiros-*.json e componentes de parceiro.
// Proibido: número de audiência (visitas, acessos, seguidores...), "depoimento", "garantido"/"garantia de",
// "o melhor", "líder", "milhares de", "aprovado por".
// Frases negativas são aceitas: se a frase tem uma negação ANTES do termo ("não divulgamos audiência",
// "sem garantia de resultado"), o termo não conta.
// Uso: node scripts/checar-publicidade.mjs   (exit 1 com a lista de problemas)
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = new URL('../', import.meta.url);

const unidade = '(?:visitas?|visitantes?|acessos?|seguidores?|leitores|usuarios|pessoas|inscritos|cliques?|impressoes|downloads?|pageviews?|visualizacoes|views)';
const REGRAS = [
  { nome: 'número de audiência', re: new RegExp(String.raw`\d[\d.,]*\s*(?:mil|k|mi|milhao|milhoes)?\s*(?:de\s+)?${unidade}\b`) },
  { nome: 'audiência por período', re: new RegExp(String.raw`\b${unidade}\s+(?:por|ao|a cada)\s+(?:mes|dia|semana|ano)\b`) },
  { nome: '"depoimento"', re: /\bdepoimentos?\b/ },
  { nome: '"garantido"', re: /\bgarantid[oa]s?\b/ },
  { nome: '"garantia de"', re: /\bgarantia de\b/ },
  { nome: '"o melhor"', re: /\bo melhor\b/ },
  { nome: '"líder"', re: /\blider(?:es)?\b/ },
  { nome: '"milhares de"', re: /\bmilhares de\b/ },
  { nome: '"aprovado por"', re: /\baprovad[oa]s? por\b/ },
];
const NEGACAO = /\b(?:nao|nunca|jamais|sem|nenhum|nenhuma|proibid[oa]s?|vedad[oa]s?)\b/;

const normalizar = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Texto -> lista de { regra, frase }. Frases negativas (negação antes do termo) são ignoradas. */
export function checarTexto(texto) {
  const achados = [];
  const frases = String(texto).split(/(?<=[.!?;:])\s+|\n+/);
  for (const bruta of frases) {
    const frase = normalizar(bruta);
    for (const { nome, re } of REGRAS) {
      const m = re.exec(frase);
      if (!m) continue;
      // negação só vale na mesma oração (depois da última vírgula), perto do termo,
      if (NEGACAO.test(frase.slice(0, m.index).split(',').pop().slice(-60))) continue;
      achados.push({ regra: nome, frase: bruta.trim() });
    }
  }
  return achados;
}

/** Texto visível de um .astro: sem frontmatter, script, style e tags (o conteúdo dos atributos como alt/aria-label fica). */
export function textoDeAstro(src) {
  const semFront = src.replace(/^---[\s\S]*?\n---/, '');
  const atributos = [...semFront.matchAll(/\b(?:alt|aria-label|title)="([^"]*)"/g)].map((m) => m[1]).join('\n');
  const corpo = semFront
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/[{}]/g, ' ');
  return corpo + '\n' + atributos;
}

/** Todas as strings (valores, não chaves) de um JSON, uma por linha. */
export function textoDeJson(src) {
  const out = [];
  (function andar(v) {
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) v.forEach(andar);
    else if (v && typeof v === 'object') Object.values(v).forEach(andar);
  })(JSON.parse(src));
  return out.join('\n');
}

export function arquivosDePublicidade() {
  const lista = ['src/pages/anuncie.astro'];
  for (const f of readdirSync(new URL('src/data/', RAIZ)).filter((n) => /^parceiros-.*\.json$/.test(n))) lista.push('src/data/' + f);
  for (const f of readdirSync(new URL('src/components/', RAIZ)).filter((n) => /parceiro/i.test(n) && n.endsWith('.astro'))) lista.push('src/components/' + f);
  return lista;
}

export function checarArquivos(arquivos = arquivosDePublicidade()) {
  const problemas = [];
  for (const arq of arquivos) {
    const src = readFileSync(new URL(arq, RAIZ), 'utf8');
    const texto = arq.endsWith('.json') ? textoDeJson(src) : textoDeAstro(src);
    for (const a of checarTexto(texto)) problemas.push({ arquivo: arq, ...a });
  }
  return problemas;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arquivos = arquivosDePublicidade();
  const problemas = checarArquivos(arquivos);
  if (problemas.length) {
    console.error('checar-publicidade: REPROVADO. Texto de anúncio/parceiro com promessa que não podemos provar:');
    for (const p of problemas) console.error(`  - ${p.arquivo}: ${p.regra} em "${p.frase}"`);
    console.error('Reescreva sem número de audiência, depoimento, garantia ou superlativo (ver MONETIZACAO.md).');
    process.exit(1);
  }
  console.log(`checar-publicidade: ${arquivos.length} arquivo(s) conferido(s), 0 problema(s).`);
}
