// Vaquinha de presente: funções puras. Todo dinheiro em CENTAVOS INTEIROS (nunca float).
// Reaproveita parseValor, formatarReais, repartir e RachaError de racha.js (mesma regra de centavos).
//
// REGRA:
//  - total = presente + embrulho/frete (opcional).
//  - Quem já deu um valor fixo paga exatamente esse valor.
//  - O resto (total menos a soma dos valores fixos) é dividido igualmente entre quem NÃO tem valor fixo.
//  - Centavos que sobram vão 1 a 1 para as primeiras pessoas da lista (maior resto, empate pela ordem).
//  - A soma das partes é sempre igual ao total, sem perder nem sobrar centavo.
import { RachaError, MAX_CENTAVOS, repartir, formatarReais } from './racha.js';

export { RachaError, parseValor, formatarReais } from './racha.js';

export const MAX_PESSOAS = 100;
export const MAX_NOME = 30;

/**
 * @param {{presenteCentavos:number, extraCentavos?:number, pessoas:{nome?:string, fixoCentavos?:number|null}[]}} p
 * @returns {{presente:number, extra:number, total:number, fixos:number, resto:number, quemDivide:number,
 *            partes:{nome:string, centavos:number, fixo:boolean}[]}}
 */
export function dividirVaquinha({ presenteCentavos, extraCentavos = 0, pessoas }) {
  if (!Number.isInteger(presenteCentavos)) throw new RachaError('O valor do presente precisa estar em centavos inteiros.');
  if (presenteCentavos <= 0) throw new RachaError('O valor do presente precisa ser maior que zero.');
  if (!Number.isInteger(extraCentavos) || extraCentavos < 0) throw new RachaError('Embrulho ou frete precisa ser zero ou mais, em centavos inteiros.');
  const total = presenteCentavos + extraCentavos;
  if (total > MAX_CENTAVOS) throw new RachaError('O total passou do limite de R$ 10.000.000,00.');
  if (!Array.isArray(pessoas) || pessoas.length < 1) throw new RachaError('Informe pelo menos 1 pessoa.');
  if (pessoas.length > MAX_PESSOAS) throw new RachaError(`O limite é de ${MAX_PESSOAS} pessoas.`);

  const lista = pessoas.map((p, i) => {
    const nome = String(p?.nome ?? '').trim().slice(0, MAX_NOME) || `Pessoa ${i + 1}`;
    const f = p?.fixoCentavos;
    const temFixo = f !== undefined && f !== null;
    if (temFixo && (!Number.isInteger(f) || f < 0)) throw new RachaError(`O valor de ${nome} precisa ser zero ou mais, em centavos inteiros.`);
    return { nome, fixo: temFixo, fixoCentavos: temFixo ? f : 0 };
  });

  // Nomes repetidos (ignorando maiúsculas): a 2ª vira "Ana (2)", a 3ª "Ana (3)", para a mensagem não ficar ambígua.
  const vistos = new Map();
  for (const p of lista) {
    const k = p.nome.toLocaleLowerCase('pt-BR');
    const n = (vistos.get(k) ?? 0) + 1;
    vistos.set(k, n);
    if (n > 1) p.nome = `${p.nome} (${n})`;
  }

  const fixos = lista.reduce((a, p) => a + p.fixoCentavos, 0);
  if (fixos > total) {
    throw new RachaError(`Os valores já combinados (${formatarReais(fixos)}) passam do total (${formatarReais(total)}). Diminua algum valor.`);
  }
  const resto = total - fixos;
  const quemDivide = lista.filter((p) => !p.fixo).length;
  if (quemDivide === 0 && resto > 0) {
    throw new RachaError(`Todos já têm valor combinado, mas faltam ${formatarReais(resto)} para fechar o total. Deixe pelo menos uma pessoa sem valor para dividir o resto.`);
  }

  const partesResto = quemDivide > 0 ? repartir(resto, lista.map((p) => (p.fixo ? 0 : 1))) : lista.map(() => 0);
  const partes = lista.map((p, i) => ({ nome: p.nome, fixo: p.fixo, centavos: p.fixo ? p.fixoCentavos : partesResto[i] }));
  return { presente: presenteCentavos, extra: extraCentavos, total, fixos, resto, quemDivide, partes };
}

/**
 * Mensagem pronta para colar no WhatsApp. Sem número de telefone: o Pix é o texto que o usuário escrever (opcional).
 * @param {{titulo?:string, resultado:ReturnType<typeof dividirVaquinha>, pixPara?:string}} p
 */
export function montarMensagem({ titulo = 'Vaquinha do presente', resultado, pixPara = '' }) {
  const t = String(titulo).trim().slice(0, 60) || 'Vaquinha do presente';
  const linhas = [`*${t}*`];
  linhas.push(`Presente: ${formatarReais(resultado.presente)}`);
  if (resultado.extra > 0) linhas.push(`Embrulho/frete: ${formatarReais(resultado.extra)}`);
  linhas.push(`Total: ${formatarReais(resultado.total)}`);
  linhas.push('');
  linhas.push('Quanto cada um paga:');
  for (const p of resultado.partes) if (p.centavos > 0) linhas.push(`${p.nome}: ${formatarReais(p.centavos)}${p.fixo ? ' (valor combinado)' : ''}`);
  const pix = String(pixPara).replace(/\s+/g, ' ').trim().slice(0, 80);
  if (pix) {
    linhas.push('');
    linhas.push(`Pix para: ${pix}`);
  }
  linhas.push('');
  linhas.push('Calculado em pagamos.com.br/calculadoras/vaquinha-presente/');
  return linhas.join('\n');
}

/**
 * Quando TODAS as pessoas têm valor fixo, diz quanto falta (ou sobra) para a soma fechar o total, em centavos exatos.
 * Devolve null se alguém não tem valor fixo (o resto é dividido, então não há diferença) ou se os dados não servem.
 * @returns {{tipo:'falta'|'sobra'|'fecha', centavos:number, texto:string}|null}
 */
export function saldoFixos({ presenteCentavos, extraCentavos = 0, pessoas }) {
  if (!Number.isInteger(presenteCentavos) || presenteCentavos <= 0) return null;
  if (!Number.isInteger(extraCentavos) || extraCentavos < 0) return null;
  if (!Array.isArray(pessoas) || pessoas.length < 1) return null;
  let soma = 0;
  for (const p of pessoas) {
    const f = p?.fixoCentavos;
    if (f === undefined || f === null || !Number.isInteger(f) || f < 0) return null;
    soma += f;
  }
  const dif = presenteCentavos + extraCentavos - soma;
  if (dif > 0) return { tipo: 'falta', centavos: dif, texto: `Falta combinar: ${formatarReais(dif)}` };
  if (dif < 0) return { tipo: 'sobra', centavos: -dif, texto: `Sobram: ${formatarReais(-dif)}` };
  return { tipo: 'fecha', centavos: 0, texto: '' };
}
