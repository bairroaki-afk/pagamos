// Regras do "Destaque de parceiro nas calculadoras" (puro, testável em Node).
// Estrutura do JSON: { "<slug da calculadora>": [ { nome, descricao?, url, ativo, ate } ] }. Lista vazia = nada aparece.
export const CALCULADORAS = ['amigo-secreto', 'das-atrasado', 'desconto-multa', 'ipva-a-vista-ou-parcelado', 'racha-conta'];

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
