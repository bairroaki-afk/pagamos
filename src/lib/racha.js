// Racha-conta: funções puras. Todo dinheiro em CENTAVOS INTEIROS (nunca float).
// Escrito em JS com JSDoc (e não TS) para rodar direto no `node --test`, sem build nem dependência,
// e ser importado pelo navegador via Astro/Vite sem mudança.
//
// REGRA DO CENTAVO EXTRA (valem para toda a lib):
//  - A divisão usa "maior resto": cada pessoa recebe o piso da sua parte e os centavos que sobram
//    vão, 1 a 1, para quem tem o maior resto; em empate, quem aparece primeiro na lista.
//  - Dividir igual: R$ 100,00 / 3 -> 33,34 (1ª pessoa) + 33,33 + 33,33. Sobram r centavos (r < N):
//    pagam 1 centavo a mais as r primeiras pessoas da lista. A soma é sempre igual ao total.
//  - Por item: o item é dividido entre quem consumiu; para não cobrar sempre a mesma pessoa, o
//    centavo extra de cada item vai para quem recebeu menos centavos extras até ali (empate: ordem da lista).
//  - Taxa de serviço: calculada sobre o total (arredondada para o centavo mais próximo, meio centavo
//    sobe) e dividida na mesma proporção do consumo de cada pessoa.

export class RachaError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RachaError';
  }
}

/** Maior valor aceito: R$ 10.000.000,00 (evita números absurdos por engano). */
export const MAX_CENTAVOS = 1_000_000_000;

function exigirCentavos(v, rotulo = 'valor') {
  if (!Number.isInteger(v)) throw new RachaError(`O ${rotulo} precisa estar em centavos inteiros.`);
  if (v <= 0) throw new RachaError(`O ${rotulo} precisa ser maior que zero.`);
  if (v > MAX_CENTAVOS) throw new RachaError(`O ${rotulo} passou do limite de R$ 10.000.000,00.`);
}

/**
 * Converte texto em formato brasileiro para centavos.
 * Aceita "1.234,56", "12,5", "12", "R$ 12,00", "12.5" (ponto com 1-2 casas = decimal).
 * Rejeita vazio, negativo, zero, letras e mais de 2 casas decimais.
 * @param {string} texto
 * @returns {number} centavos
 */
export function parseValor(texto) {
  if (typeof texto !== 'string') throw new RachaError('Digite um valor.');
  let s = texto.replace(/R\$/gi, '').replace(/\s/g, '');
  if (s === '') throw new RachaError('Digite um valor.');
  if (s.startsWith('-')) throw new RachaError('O valor não pode ser negativo.');
  let inteiro, dec = '';
  if (s.includes(',')) {
    const partes = s.split(',');
    if (partes.length !== 2) throw new RachaError('Valor inválido. Use o formato 1.234,56.');
    [inteiro, dec] = partes;
    if (!/^\d{1,3}(\.\d{3})*$|^\d*$/.test(inteiro)) throw new RachaError('Valor inválido. Use o formato 1.234,56.');
    inteiro = inteiro.replace(/\./g, '');
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    [inteiro, dec] = s.split('.');
  } else if (/^\d{1,3}(\.\d{3})+$|^\d+$/.test(s)) {
    inteiro = s.replace(/\./g, '');
  } else {
    throw new RachaError('Valor inválido. Use o formato 1.234,56.');
  }
  if (!/^\d{0,2}$/.test(dec)) throw new RachaError('Use no máximo 2 casas depois da vírgula.');
  if (inteiro === '' && dec === '') throw new RachaError('Digite um valor.');
  if (inteiro === '') inteiro = '0';
  if (inteiro.length > 10) throw new RachaError('O valor passou do limite de R$ 10.000.000,00.');
  const centavos = Number(inteiro) * 100 + Number(dec.padEnd(2, '0') || 0);
  exigirCentavos(centavos);
  return centavos;
}

/**
 * Formata centavos como "R$ 1.234,56" (sem Intl, para o resultado ser idêntico em qualquer aparelho).
 * @param {number} centavos
 */
export function formatarReais(centavos) {
  if (!Number.isInteger(centavos)) throw new RachaError('Valor em centavos precisa ser inteiro.');
  const neg = centavos < 0;
  const abs = Math.abs(centavos);
  const reais = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const cent = String(abs % 100).padStart(2, '0');
  return `${neg ? '-' : ''}R$ ${reais},${cent}`;
}

/**
 * Taxa de serviço em centavos: round-half-up de total * pct. Percentual com até 2 casas (ex.: 10, 12,5).
 * @param {number} totalCentavos
 * @param {number} percentual ex.: 10 para 10%
 */
export function calcularTaxa(totalCentavos, percentual = 0) {
  if (typeof percentual !== 'number' || !Number.isFinite(percentual) || percentual < 0)
    throw new RachaError('A taxa de serviço precisa ser um percentual igual ou maior que zero.');
  if (percentual > 100) throw new RachaError('A taxa de serviço não pode passar de 100%.');
  const bp = Math.round(percentual * 100); // pontos-base: 10% = 1000
  return Number((BigInt(totalCentavos) * BigInt(bp) + 5000n) / 10000n);
}

/**
 * Reparte `total` (centavos) proporcionalmente a `pesos` inteiros, pelo método do maior resto.
 * Soma do resultado == total sempre. Peso 0 recebe 0. Empate no resto: menor índice primeiro.
 * @param {number} total
 * @param {number[]} pesos inteiros >= 0, com soma > 0
 * @returns {number[]}
 */
export function repartir(total, pesos) {
  const soma = pesos.reduce((a, p) => a + BigInt(p), 0n);
  if (soma <= 0n) throw new RachaError('Ninguém para dividir.');
  const T = BigInt(total);
  const base = pesos.map((p) => (T * BigInt(p)) / soma);
  const restos = pesos.map((p, i) => ({ i, r: (T * BigInt(p)) % soma, p }));
  let sobra = Number(T - base.reduce((a, b) => a + b, 0n));
  restos.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  const out = base.map(Number);
  for (const { i, p } of restos) {
    if (sobra <= 0) break;
    if (p === 0) continue;
    out[i] += 1;
    sobra -= 1;
  }
  return out;
}

function validarPessoas(pessoas) {
  if (!Array.isArray(pessoas) || pessoas.length < 1) throw new RachaError('Informe pelo menos 1 pessoa.');
  if (pessoas.length > 100) throw new RachaError('O limite é de 100 pessoas.');
}

/**
 * Divisão igual. Quem está em `excluidos` (índices) não paga nada.
 * @param {{totalCentavos:number, pessoas:string[], taxaPercent?:number, excluidos?:number[]}} p
 * @returns {{subtotal:number, taxa:number, total:number, partes:{nome:string, centavos:number}[]}}
 */
export function dividirIgual({ totalCentavos, pessoas, taxaPercent = 0, excluidos = [] }) {
  exigirCentavos(totalCentavos, 'total da conta');
  validarPessoas(pessoas);
  const fora = new Set(excluidos);
  for (const i of fora) if (!Number.isInteger(i) || i < 0 || i >= pessoas.length) throw new RachaError('Pessoa excluída não existe na lista.');
  const pesos = pessoas.map((_, i) => (fora.has(i) ? 0 : 1));
  if (pesos.every((p) => p === 0)) throw new RachaError('Pelo menos uma pessoa precisa dividir a conta.');
  const taxa = calcularTaxa(totalCentavos, taxaPercent);
  const total = totalCentavos + taxa;
  const valores = repartir(total, pesos);
  return { subtotal: totalCentavos, taxa, total, partes: pessoas.map((nome, i) => ({ nome, centavos: valores[i] })) };
}

/**
 * Divisão por itens. Cada item: valor em centavos e índices de quem consumiu.
 * @param {{pessoas:string[], itens:{nome:string, valorCentavos:number, consumidores:number[]}[], taxaPercent?:number}} p
 * @returns {{subtotal:number, taxa:number, total:number, partes:{nome:string, centavos:number}[]}}
 */
export function dividirPorItens({ pessoas, itens, taxaPercent = 0 }) {
  validarPessoas(pessoas);
  if (!Array.isArray(itens) || itens.length < 1) throw new RachaError('Adicione pelo menos 1 item.');
  const consumo = pessoas.map(() => 0);
  const extras = pessoas.map(() => 0);
  let subtotal = 0;
  itens.forEach((item, k) => {
    const rotulo = `item "${item.nome || k + 1}"`;
    exigirCentavos(item.valorCentavos, `valor do ${rotulo}`);
    const quem = [...new Set(item.consumidores ?? [])];
    if (quem.length === 0) throw new RachaError(`Ninguém foi marcado no ${rotulo}. Marque quem consumiu.`);
    for (const i of quem) if (!Number.isInteger(i) || i < 0 || i >= pessoas.length) throw new RachaError(`Pessoa inexistente no ${rotulo}.`);
    const n = quem.length;
    const base = Math.floor(item.valorCentavos / n);
    let sobra = item.valorCentavos - base * n;
    // centavo extra: quem recebeu menos extras até aqui; empate pela ordem da lista
    const ordem = [...quem].sort((a, b) => extras[a] - extras[b] || a - b);
    for (const i of quem) consumo[i] += base;
    for (const i of ordem) {
      if (sobra <= 0) break;
      consumo[i] += 1;
      extras[i] += 1;
      sobra -= 1;
    }
    subtotal += item.valorCentavos;
  });
  if (subtotal > MAX_CENTAVOS) throw new RachaError('A soma dos itens passou do limite de R$ 10.000.000,00.');
  const taxa = calcularTaxa(subtotal, taxaPercent);
  const partilhaTaxa = taxa > 0 ? repartir(taxa, consumo) : consumo.map(() => 0);
  const partes = pessoas.map((nome, i) => ({ nome, centavos: consumo[i] + partilhaTaxa[i] }));
  return { subtotal, taxa, total: subtotal + taxa, partes };
}

/**
 * Texto pronto para colar no WhatsApp. Sem Pix por enquanto.
 * @param {{titulo?:string, resultado:{subtotal:number,taxa:number,total:number,partes:{nome:string,centavos:number}[]}, taxaPercent?:number}} p
 */
export function montarResumo({ titulo = 'Conta dividida', resultado, taxaPercent = 0 }) {
  const linhas = [`*${titulo}*`];
  linhas.push(`Total: ${formatarReais(resultado.total)}` + (resultado.taxa > 0 ? ` (inclui ${formatarReais(resultado.taxa)} de taxa de serviço, ${String(taxaPercent).replace('.', ',')}%)` : ''));
  linhas.push('');
  for (const p of resultado.partes) if (p.centavos > 0) linhas.push(`${p.nome}: ${formatarReais(p.centavos)}`);
  linhas.push('');
  linhas.push('Calculado em pagamos.com.br/calculadoras/racha-conta/');
  return linhas.join('\n');
}

/** parseValor que cita o campo no erro ("Total da conta: Digite um valor."), para a tela dizer qual campo corrigir. */
export function parseValorCampo(texto, campo) {
  try {
    return parseValor(texto);
  } catch (e) {
    if (e instanceof RachaError) throw new RachaError(`${campo}: ${e.message}`);
    throw e;
  }
}
