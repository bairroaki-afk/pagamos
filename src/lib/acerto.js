// Acerto de contas do rolê (ceia, viagem, churrasco, réveillon): funções puras. Todo dinheiro em CENTAVOS INTEIROS (nunca float).
// Nenhum número externo: só a conta com o que a pessoa digita.
//
// REGRA:
//  - Cada gasto é dividido igualmente entre quem participou dele. Centavos que não dividem exato vão 1 a 1 para quem
//    tem menos centavos extras acumulados até ali (empate: ordem da lista), para o mesmo nome não ficar sempre com o a mais.
//  - saldo = quanto a pessoa pagou - quanto devia. Positivo: tem a receber. Negativo: deve. A soma dos saldos é sempre 0.
//  - Transferências: algoritmo guloso, o maior devedor paga ao maior credor o menor dos dois valores; repete até zerar.
//    Empate de valor: ordem da lista. Cada passo zera pelo menos uma pessoa, então são no máximo (pessoas com saldo) - 1 transferências.
//  - Nomes repetidos (ignorando maiúsculas) viram "Ana", "Ana (2)"; nome vazio vira "Pessoa N".
import { RachaError, MAX_CENTAVOS, formatarReais } from './racha.js';

export { RachaError, parseValor, parseValorCampo, formatarReais } from './racha.js';

export const MAX_PESSOAS = 30;
export const MAX_GASTOS = 100;
export const MAX_NOME = 30;
export const MAX_DESC = 40;

const chave = (x) => x.toLocaleLowerCase('pt-BR');

/** Nomes finais: aparados, sem vazio e sem repetição ("Ana", "Ana (2)"). */
export function nomesUnicos(nomes) {
  const usados = new Set();
  const contagem = new Map();
  return nomes.map((bruto, i) => {
    const base = String(bruto ?? '').trim().slice(0, MAX_NOME) || `Pessoa ${i + 1}`;
    let nome = base;
    let n = contagem.get(chave(base)) ?? 0;
    while (usados.has(chave(nome))) {
      n += 1;
      nome = `${base} (${n + 1})`;
    }
    contagem.set(chave(base), n);
    usados.add(chave(nome));
    return nome;
  });
}

/**
 * Lista enxuta de transferências que zera os saldos (guloso: maior devedor -> maior credor; no máximo pessoas com saldo - 1,
 * sem garantia de ser a menor possível em todos os casos).
 * @param {number[]} saldos centavos, soma 0 (positivo recebe, negativo paga)
 * @returns {{de:number, para:number, centavos:number}[]} índices das pessoas
 */
export function transferenciasMinimas(saldos) {
  if (saldos.reduce((a, b) => a + b, 0) !== 0) throw new RachaError('Os saldos precisam somar zero.');
  const s = saldos.slice();
  const out = [];
  const ordem = (sinal) => (a, b) => (s[a] === s[b] ? a - b : sinal * (s[b] - s[a]));
  for (;;) {
    const idx = s.map((_, i) => i);
    const devedor = idx.filter((i) => s[i] < 0).sort(ordem(-1))[0]; // mais negativo primeiro
    const credor = idx.filter((i) => s[i] > 0).sort(ordem(1))[0]; // mais positivo primeiro
    if (devedor === undefined || credor === undefined) break;
    const v = Math.min(-s[devedor], s[credor]);
    out.push({ de: devedor, para: credor, centavos: v });
    s[devedor] += v;
    s[credor] -= v;
  }
  return out;
}

/**
 * @param {{pessoas:string[], gastos:{descricao?:string, centavos:number, pagador:number, participantes:number[]}[]}} p
 *   `pagador` e `participantes` são índices em `pessoas`.
 * @returns {{total:number, pessoas:{nome:string, pagou:number, devia:number, saldo:number}[],
 *            gastos:{descricao:string, centavos:number}[], transferencias:{de:string, para:string, centavos:number}[]}}
 */
export function acertarContas({ pessoas, gastos }) {
  if (!Array.isArray(pessoas) || pessoas.length < 2) throw new RachaError('Informe pelo menos 2 pessoas.');
  if (pessoas.length > MAX_PESSOAS) throw new RachaError(`O limite é de ${MAX_PESSOAS} pessoas.`);
  if (!Array.isArray(gastos) || gastos.length < 1) throw new RachaError('Adicione pelo menos 1 gasto.');
  if (gastos.length > MAX_GASTOS) throw new RachaError(`O limite é de ${MAX_GASTOS} gastos.`);
  const nomes = nomesUnicos(pessoas);
  const n = nomes.length;
  const pagou = Array(n).fill(0);
  const devia = Array(n).fill(0);
  const extras = Array(n).fill(0);
  let total = 0;
  const lista = [];

  gastos.forEach((g, gi) => {
    const rot = `Gasto ${gi + 1}`;
    if (!Number.isInteger(g?.centavos) || g.centavos <= 0) throw new RachaError(`${rot}: o valor precisa ser maior que zero, em centavos inteiros.`);
    if (g.centavos > MAX_CENTAVOS) throw new RachaError(`${rot}: o valor passou do limite de R$ 10.000.000,00.`);
    if (!Number.isInteger(g.pagador) || g.pagador < 0 || g.pagador >= n) throw new RachaError(`${rot}: escolha quem pagou.`);
    const part = [...new Set(g.participantes ?? [])].filter((i) => Number.isInteger(i) && i >= 0 && i < n).sort((a, b) => a - b);
    if (part.length < 1) throw new RachaError(`${rot}: marque pelo menos uma pessoa que participou.`);

    const base = Math.floor(g.centavos / part.length);
    const sobra = g.centavos - base * part.length;
    const quem = part.slice().sort((a, b) => (extras[a] === extras[b] ? a - b : extras[a] - extras[b])).slice(0, sobra);
    for (const i of part) devia[i] += base;
    for (const i of quem) { devia[i] += 1; extras[i] += 1; }
    pagou[g.pagador] += g.centavos;
    total += g.centavos;
    lista.push({ descricao: String(g.descricao ?? '').trim().slice(0, MAX_DESC) || rot, centavos: g.centavos });
  });

  const saldos = pagou.map((p, i) => p - devia[i]);
  const trs = transferenciasMinimas(saldos);
  // conferência: transferências zeram todos os saldos e a soma do que sai é a soma do que entra
  const apos = saldos.slice();
  for (const t of trs) { apos[t.de] += t.centavos; apos[t.para] -= t.centavos; }
  if (apos.some((v) => v !== 0) || devia.reduce((a, b) => a + b, 0) !== total) throw new RachaError('Erro interno na conferência da soma. Revise os valores.');

  return {
    total,
    pessoas: nomes.map((nome, i) => ({ nome, pagou: pagou[i], devia: devia[i], saldo: saldos[i] })),
    gastos: lista,
    transferencias: trs.map((t) => ({ de: nomes[t.de], para: nomes[t.para], centavos: t.centavos })),
  };
}

/** Texto pronto para o WhatsApp: só nomes e valores digitados. Sem telefone nem outro dado pessoal. */
export function montarMensagem({ titulo = 'Acerto de contas', resultado }) {
  const t = String(titulo).trim().slice(0, 60) || 'Acerto de contas';
  const linhas = [`*${t}*`, `Total gasto: ${formatarReais(resultado.total)}`, '', 'Quem pagou e quanto devia:'];
  for (const p of resultado.pessoas) linhas.push(`${p.nome}: pagou ${formatarReais(p.pagou)}, devia ${formatarReais(p.devia)}`);
  linhas.push('');
  if (resultado.transferencias.length === 0) linhas.push('Ninguém deve nada: as contas já fecharam.');
  else {
    linhas.push('Para acertar:');
    for (const x of resultado.transferencias) linhas.push(`${x.de} paga ${formatarReais(x.centavos)} para ${x.para}`);
  }
  linhas.push('');
  linhas.push('Calculado em pagamos.com.br/calculadoras/acerto-de-contas/');
  return linhas.join('\n');
}
