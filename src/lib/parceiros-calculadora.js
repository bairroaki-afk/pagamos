// Regras do "Destaque de parceiro nas calculadoras" (puro, testável em Node).
// Estrutura do JSON: { "<slug da calculadora>": [ { nome, descricao?, url, ativo, ate } ] }. Lista vazia = nada aparece.
export const CALCULADORAS = ['acerto-de-contas', 'amigo-secreto', 'das-atrasado', 'desconto-multa', 'dividir-aluguel', 'dividir-combustivel-viagem', 'ipva-a-vista-ou-parcelado', 'racha-conta', 'vaquinha-presente'];

// Categorias vedadas (ver /anuncie/): despachante, limpa nome, crédito, parcelamento, empréstimo.
export const VEDADAS = /despachant|limpa[\s-]*nome|limpar[\s-]*(o\s+)?nome|cr[eé]dito|parcelament|empr[eé]stimo|financiament|consignado|negativad|score/i;

const https = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };

/** Lança Error se algum item violar as regras (usado no build e nos testes). */
export function validarParceiros(dados) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new Error('parceiros-calculadora.json precisa ser um objeto { slug: [itens] }.');
  for (const [slug, lista] of Object.entries(dados)) {
    if (!CALCULADORAS.includes(slug)) throw new Error(`parceiros-calculadora.json: calculadora desconhecida "${slug}".`);
    if (!Array.isArray(lista)) throw new Error(`parceiros-calculadora.json: "${slug}" precisa ser uma lista.`);
    for (const p of lista) {
      if (!p?.nome || !https(p.url)) throw new Error(`parceiros-calculadora.json: item de "${slug}" sem nome ou sem link https.`);
      const texto = `${p.nome} ${p.descricao ?? ''} ${p.url}`;
      if (VEDADAS.test(texto)) throw new Error(`parceiros-calculadora.json: categoria vedada em "${p.nome}" (despachante, limpa nome, crédito, parcelamento, empréstimo).`);
    }
  }
}

/** Itens exibíveis hoje: ativo === true, https e `ate` (AAAA-MM-DD) ainda não vencido. */
export function itensAtivos(dados, slug, hoje = new Date().toISOString().slice(0, 10)) {
  validarParceiros(dados);
  return (dados[slug] ?? []).filter((p) => p.ativo === true && /^\d{4}-\d{2}-\d{2}$/.test(p.ate ?? '') && p.ate >= hoje);
}

/**
 * Acrescenta utm_source=pagamos, utm_medium=parceiro e utm_campaign=<campanha> ao link de parceiro, para o PARCEIRO medir
 * os cliques no analytics dele (o Pagamos não coleta nada do leitor). Preserva query e hash; não mexe em utm_* já presentes
 * (cada parâmetro utm_* ausente é acrescentado, os existentes ficam como estão). URL que não é https devolve inalterada.
 */
export function comUtm(url, campanha) {
  let u;
  try { u = new URL(url); } catch { return url; }
  if (u.protocol !== 'https:') return url;
  const camp = String(campanha ?? '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  const tem = [...u.searchParams.keys()].some((k) => k.toLowerCase().startsWith('utm_'));
  if (tem) return u.toString();
  u.searchParams.set('utm_source', 'pagamos');
  u.searchParams.set('utm_medium', 'parceiro');
  if (camp) u.searchParams.set('utm_campaign', camp);
  return u.toString();
}

/**
 * Itens do bloco "Contador parceiro": mesmas regras de ParceiroCalculadora (https, ativo, `ate` não vencido)
 * e a MESMA lista de categorias vedadas (VEDADAS). Item vedado derruba o build.
 */
export function itensContador(lista, hoje = new Date().toISOString().slice(0, 10)) {
  if (!Array.isArray(lista)) throw new Error('parceiros-contador.json precisa ser uma lista.');
  for (const p of lista) {
    if (VEDADAS.test(`${p?.nome ?? ''} ${p?.descricao ?? ''} ${p?.url ?? ''}`)) {
      throw new Error(`parceiros-contador.json: categoria vedada em "${p?.nome}" (despachante, limpa nome, crédito, parcelamento, empréstimo).`);
    }
  }
  return lista.filter((p) => p.ativo === true && !!p.nome && https(p.url) && /^\d{4}-\d{2}-\d{2}$/.test(p.ate ?? '') && p.ate >= hoje);
}
