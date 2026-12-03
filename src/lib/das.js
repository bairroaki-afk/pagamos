// Atraso do DAS MEI. Funções puras, em centavos inteiros. Nada é enviado nem guardado.
// Base legal: LC 123/2006, art. 35 (multa e juros de mora do Simples seguem as normas do imposto de renda)
// https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm
// e Lei 9.430/1996, art. 61 (multa de 0,33% por dia, teto de 20%) e art. 61, § 3º, c/c art. 5º, § 3º
// (juros pela Selic acumulada mensalmente, a partir do primeiro dia do mês seguinte ao vencimento até o mês anterior
// ao do pagamento, e 1% no mês do pagamento). Pagamento no mesmo mês do vencimento: não há mês de juros, só multa.
// https://www.planalto.gov.br/ccivil_03/leis/l9430.htm
// Não há taxa Selic embutida: quem quiser juros completos informa a Selic acumulada do período.

export { parseReais, formatarReais } from './multa.js';

export class DasError extends Error {}

// Multa de mora: 0,33% por dia = 33 centésimos de ponto percentual por dia; teto de 20% = 2000 centésimos.
export const MULTA_CENTESIMOS_POR_DIA = 33;
export const MULTA_TETO_CENTESIMOS = 2000;
// Juros do mês do pagamento: 1% = 100 centésimos de ponto percentual.
export const JUROS_MES_PAGAMENTO_CENTESIMOS = 100;

function inteiroNaoNegativo(n, nome) {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) {
    throw new DasError(`${nome} deve ser um número inteiro maior ou igual a zero`);
  }
}

// "AAAA-MM-DD" -> número de dias desde 1970 (UTC, sem efeito de horário de verão). Retorna null se inválida.
export function diaNumero(texto) {
  if (typeof texto !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!m) return null;
  const [a, me, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(a, me - 1, d);
  const dt = new Date(t);
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== me - 1 || dt.getUTCDate() !== d) return null;
  return Math.round(t / 86400000);
}

// Dias de atraso: do primeiro dia após o vencimento até o dia do pagamento. Pagou até o vencimento = 0.
export function diasDeAtraso(vencimento, pagamento) {
  const v = diaNumero(vencimento);
  const p = diaNumero(pagamento);
  if (v === null || p === null) throw new DasError('datas devem estar no formato AAAA-MM-DD e existir no calendário');
  return Math.max(0, p - v);
}

// Meses de calendário entre o vencimento e o pagamento (0 = mesmo mês). Juros de mora só existem se for 1 ou mais.
export function mesesDeAtraso(vencimento, pagamento) {
  if (diaNumero(vencimento) === null || diaNumero(pagamento) === null) throw new DasError('datas devem estar no formato AAAA-MM-DD e existir no calendário');
  const mv = Number(vencimento.slice(0, 4)) * 12 + Number(vencimento.slice(5, 7));
  const mp = Number(pagamento.slice(0, 4)) * 12 + Number(pagamento.slice(5, 7));
  return Math.max(0, mp - mv);
}

// Percentual da multa em centésimos de ponto percentual (0,33% por dia, teto de 20%).
export function multaCentesimos(dias) {
  inteiroNaoNegativo(dias, 'dias');
  return Math.min(dias * MULTA_CENTESIMOS_POR_DIA, MULTA_TETO_CENTESIMOS);
}

// valor (centavos) x percentual (centésimos de ponto percentual). Meio centavo arredonda para cima.
function aplicarPercentual(valorCentavos, centesimos) {
  return Math.floor((valorCentavos * centesimos + 5000) / 10000);
}

export function multaEmCentavos(valorCentavos, dias) {
  inteiroNaoNegativo(valorCentavos, 'valor');
  return aplicarPercentual(valorCentavos, multaCentesimos(dias));
}

// "1,07" ou "1.07" ou "1,07%" -> 107 (centésimos de ponto percentual). Vazio ou inválido: null. Aceita 0.
export function parsePercentual(texto) {
  if (typeof texto !== 'string') return null;
  const s = texto.replace(/%|\s/g, '').replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return null;
  const [i, f = ''] = s.split('.');
  return Number(i) * 100 + Number(f.padEnd(2, '0'));
}

// Cálculo completo. selicCentesimos: Selic acumulada informada pelo usuário (opcional, null/undefined = não informada).
export function calcular({ valor, vencimento, pagamento, selicCentesimos = null }) {
  inteiroNaoNegativo(valor, 'valor');
  const dias = diasDeAtraso(vencimento, pagamento);
  if (dias === 0) {
    return { valor, dias, multaPercentual: 0, multa: 0, juros: 0, jurosCompletos: true, total: valor, atrasado: false, mesmoMes: true };
  }
  const multaPercentual = multaCentesimos(dias);
  const multa = aplicarPercentual(valor, multaPercentual);
  const informada = selicCentesimos !== null && selicCentesimos !== undefined;
  if (informada) inteiroNaoNegativo(selicCentesimos, 'Selic');
  if (mesesDeAtraso(vencimento, pagamento) === 0) {
    // Mesmo mês do vencimento: não há mês de juros (art. 61, § 3º). Só multa.
    return { valor, dias, multaPercentual, multa, juros: 0, jurosCompletos: true, total: valor + multa, atrasado: true, mesmoMes: true };
  }
  const jurosCompletos = informada;
  const juros = aplicarPercentual(valor, (selicCentesimos ?? 0) + JUROS_MES_PAGAMENTO_CENTESIMOS);
  return { valor, dias, multaPercentual, multa, juros, jurosCompletos, total: valor + multa + juros, atrasado: true, mesmoMes: false };
}

// Percentual em centésimos -> "3,30%"
export function formatarPercentual(centesimos) {
  inteiroNaoNegativo(centesimos, 'percentual');
  return `${Math.floor(centesimos / 100)},${String(centesimos % 100).padStart(2, '0')}%`;
}
