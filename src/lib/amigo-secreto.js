// Amigo secreto: funções puras (sem DOM, sem rede). O sorteio roda só no navegador.
// Escrito em JS para rodar direto no `node --test` e ser importado pela página.

export class AmigoError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AmigoError';
  }
}

export const MIN_PESSOAS = 3;
export const MAX_PESSOAS = 40;

const chave = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

/**
 * Limpa a lista de nomes: tira espaços, descarta linhas vazias e recusa nomes repetidos.
 * @param {string|string[]} entrada texto (um nome por linha ou separado por vírgula) ou lista
 * @returns {string[]}
 */
export function limparNomes(entrada) {
  const bruto = Array.isArray(entrada) ? entrada : String(entrada ?? '').split(/[\n,;]+/);
  const nomes = bruto.map((n) => String(n ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const vistos = new Set();
  for (const n of nomes) {
    const k = chave(n);
    if (vistos.has(k)) throw new AmigoError(`O nome "${n}" aparece mais de uma vez. Diferencie com sobrenome ou inicial (ex.: ${n} S.).`);
    vistos.add(k);
  }
  if (nomes.length < MIN_PESSOAS) throw new AmigoError(`Digite pelo menos ${MIN_PESSOAS} nomes para sortear.`);
  if (nomes.length > MAX_PESSOAS) throw new AmigoError(`O limite é de ${MAX_PESSOAS} pessoas por sorteio.`);
  return nomes;
}

/**
 * Lê pares que não podem se tirar. Uma linha por par, com "+" entre os nomes (ex.: "Ana + Bruno").
 * Linhas vazias são ignoradas. Nomes precisam estar na lista.
 * @param {string} texto
 * @param {string[]} nomes lista já limpa
 * @returns {Array<[number, number]>} pares de índices
 */
export function lerPares(texto, nomes) {
  const idx = new Map(nomes.map((n, i) => [chave(n), i]));
  const pares = [];
  for (const linha of String(texto ?? '').split(/\n+/)) {
    const l = linha.trim();
    if (!l) continue;
    const partes = l.split('+').map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (partes.length !== 2) throw new AmigoError(`Escreva cada par assim: "Ana + Bruno". Linha com problema: "${l}".`);
    const [a, b] = partes.map((p) => idx.get(chave(p)));
    if (a === undefined || b === undefined) {
      const faltou = idx.has(chave(partes[0])) ? partes[1] : partes[0];
      throw new AmigoError(`O nome "${faltou}" dos pares não está na lista de participantes.`);
    }
    if (a === b) throw new AmigoError(`O par "${l}" repete a mesma pessoa.`);
    pares.push([a, b]);
  }
  return pares;
}

/** Inteiro uniforme em [0, n) com crypto.getRandomValues (rejeição para evitar viés). */
export function inteiroAleatorio(n, cripto = globalThis.crypto) {
  if (!cripto || typeof cripto.getRandomValues !== 'function') throw new AmigoError('Este navegador não tem gerador aleatório seguro.');
  const buf = new Uint32Array(1);
  const limite = Math.floor(0x100000000 / n) * n;
  do cripto.getRandomValues(buf); while (buf[0] >= limite);
  return buf[0] % n;
}

function embaralhar(lista, aleatorio) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = aleatorio(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const TENTATIVAS = 5000;

/** Emparelhamento perfeito (Kuhn) com ordem aleatória; devolve destino[] ou null se não existir. */
function emparelhar(n, proibido, aleatorio) {
  const dono = new Array(n).fill(-1); // dono[para] = de
  const ordemPara = Array.from({ length: n }, (_, de) =>
    embaralhar([...Array(n).keys()].filter((p) => !proibido[de].has(p)), aleatorio));
  const tenta = (de, visto) => {
    for (const para of ordemPara[de]) {
      if (visto[para]) continue;
      visto[para] = true;
      if (dono[para] === -1 || tenta(dono[para], visto)) {
        dono[para] = de;
        return true;
      }
    }
    return false;
  };
  for (const de of embaralhar([...Array(n).keys()], aleatorio)) {
    if (!tenta(de, new Array(n).fill(false))) return null;
  }
  const destino = new Array(n).fill(-1);
  dono.forEach((de, para) => { destino[de] = para; });
  return destino;
}

/**
 * Sorteia quem tira quem. Ninguém tira a si mesmo nem alguém de um par proibido (nos dois sentidos),
 * e cada pessoa dá e recebe exatamente um presente.
 * Método: embaralha a lista inteira e aceita só se for válida (toda combinação válida tem a mesma chance).
 * Se as restrições forem tão apertadas que isso não acontece em 5000 tentativas, usa um
 * emparelhamento exato com ordem aleatória, que acha uma solução sempre que ela existe.
 * @param {string[]} nomes lista já limpa (use limparNomes)
 * @param {Array<[number, number]>} [pares] pares de índices que não podem se tirar
 * @param {(n:number)=>number} [aleatorio] inteiro em [0,n); padrão usa crypto.getRandomValues
 * @returns {Array<{de:string, para:string}>} na ordem da lista de nomes
 */
export function sortear(nomes, pares = [], aleatorio = inteiroAleatorio) {
  const n = nomes.length;
  if (n < MIN_PESSOAS) throw new AmigoError(`Digite pelo menos ${MIN_PESSOAS} nomes para sortear.`);
  const proibido = Array.from({ length: n }, (_, i) => new Set([i]));
  for (const [a, b] of pares) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= n || b >= n) throw new AmigoError('Par inválido.');
    proibido[a].add(b);
    proibido[b].add(a);
  }
  const base = [...Array(n).keys()];
  let destino = null;
  for (let t = 0; t < TENTATIVAS && !destino; t++) {
    const cand = embaralhar(base, aleatorio);
    if (cand.every((para, de) => !proibido[de].has(para))) destino = cand;
  }
  if (!destino) destino = emparelhar(n, proibido, aleatorio);
  if (!destino) throw new AmigoError('Não existe sorteio possível com essas restrições. Tire alguns pares proibidos ou inclua mais participantes.');
  return nomes.map((de, i) => ({ de, para: nomes[destino[i]] }));
}

/**
 * Mensagem para mandar no privado a cada pessoa.
 * @param {{de:string, para:string}} par
 * @param {string} [valorTexto] ex.: "R$ 50,00" (já formatado) ou vazio
 */
export function montarMensagem(par, valorTexto = '') {
  const valor = valorTexto ? ` Valor combinado: ${valorTexto}.` : '';
  return `Oi, ${par.de}! No amigo secreto você tirou: ${par.para}.${valor} Não conte para ninguém!`;
}

/** Link do WhatsApp sem número: o usuário escolhe o contato no próprio app. */
export function linkWhatsApp(texto) {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}
