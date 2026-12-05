// Desconto de multa de trânsito. Funções puras, em centavos inteiros.
// Fonte: CTB (Lei 9.503/1997), art. 258 (valores por natureza) e art. 284 (caput: pagar 80%; § 1º: pagar 60%).
// Conferido em 02/12/2026 em https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm

import { formatarReais as formatarReaisBase } from './racha.js';

export class MultaError extends Error {}

// Art. 258, incisos I a IV (redação da Lei 13.281/2016).
export const VALOR_NATUREZA = Object.freeze({
  leve: 8838,
  media: 13016,
  grave: 19523,
  gravissima: 29347,
});

// Percentual do valor que se paga: art. 284, caput (80%) e § 1º (60%).
export const PERCENTUAL_PAGO = Object.freeze({ 20: 80, 40: 60 });

function inteiroNaoNegativo(n, nome) {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) {
    throw new MultaError(`${nome} deve ser um número inteiro de centavos, maior ou igual a zero`);
  }
}

// Converte "293,47", "R$ 1.234,50" ou "88.38" em centavos. Retorna null se inválido.
export function parseReais(texto) {
  if (typeof texto !== 'string') return null;
  let s = texto.replace(/R\$|\s/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [r, c = ''] = s.split('.');
  const centavos = Number(r) * 100 + Number(c.padEnd(2, '0'));
  return Number.isSafeInteger(centavos) ? centavos : null;
}

export function formatarReais(centavos) {
  // Fonte única em racha.js; aqui fica só a trava de inteiro >= 0 da multa.
  inteiroNaoNegativo(centavos, 'centavos');
  return formatarReaisBase(centavos);
}

// Valor base de uma natureza, multiplicado pelo fator (inteiro >= 1) quando a infração tem fator multiplicador.
export function valorPorNatureza(natureza, fator = 1) {
  if (!Object.hasOwn(VALOR_NATUREZA, natureza)) throw new MultaError(`natureza desconhecida: ${natureza}`);
  if (!Number.isSafeInteger(fator) || fator < 1) throw new MultaError('fator multiplicador deve ser inteiro maior ou igual a 1');
  return VALOR_NATUREZA[natureza] * fator;
}

// Valor a pagar com 20% ou 40% de desconto. Meio centavo arredonda para cima.
export function aplicarDesconto(valorCentavos, desconto) {
  inteiroNaoNegativo(valorCentavos, 'valor');
  if (!Object.hasOwn(PERCENTUAL_PAGO, desconto)) throw new MultaError('desconto deve ser 20 ou 40');
  return Math.floor((valorCentavos * PERCENTUAL_PAGO[desconto] + 50) / 100);
}

export function calcular(valorCentavos) {
  inteiroNaoNegativo(valorCentavos, 'valor');
  const com20 = aplicarDesconto(valorCentavos, 20);
  const com40 = aplicarDesconto(valorCentavos, 40);
  return { valor: valorCentavos, com20, com40, economia20: valorCentavos - com20, economia40: valorCentavos - com40 };
}
