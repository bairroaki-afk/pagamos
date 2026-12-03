// IPVA à vista ou parcelado. Funções puras, em centavos inteiros. Nada é enviado nem guardado.
// O IPVA é um imposto estadual (Constituição Federal, art. 155, III): alíquota, desconto à vista, número de parcelas
// e calendário mudam por estado e por ano. Por isso NÃO há alíquota, desconto nem data embutidos aqui:
// o usuário informa o valor do IPVA, o desconto e as parcelas que aparecem no site da Sefaz do estado.
// https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm
//
// Modelo da comparação (simples e explícito): a primeira parcela vence na mesma data do pagamento à vista e as
// seguintes uma por mês. Quem parcela mantém guardado o valor que pagaria à vista, menos o que sai a cada parcela,
// rendendo a taxa mensal informada sobre o saldo positivo. Compara-se a economia do desconto com o rendimento obtido.

export { parseReais, formatarReais } from './multa.js';
export { parsePercentual, formatarPercentual } from './das.js';

export class IpvaError extends Error {}

export const MAX_CENTAVOS = 100000000; // R$ 1.000.000,00
export const MAX_PARCELAS = 12;
export const MAX_PERCENTUAL_CENTESIMOS = 10000; // 100%

function inteiro(n, nome, min, max) {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < min || n > max) {
    throw new IpvaError(`${nome} inválido`);
  }
}

// valor (centavos) x percentual (centésimos de ponto percentual). Meio centavo arredonda para cima.
function aplicarPercentual(valorCentavos, centesimos) {
  return Math.floor((valorCentavos * centesimos + 5000) / 10000);
}

// "3" ou "12" -> inteiro de 1 a 12. Qualquer outra coisa: null.
export function parseParcelas(texto) {
  if (typeof texto !== 'string') return null;
  const s = texto.trim();
  if (!/^\d{1,2}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= MAX_PARCELAS ? n : null;
}

// Divide o valor em n parcelas sem perder centavo: as primeiras parcelas levam 1 centavo a mais.
export function dividirParcelas(valorCentavos, n) {
  inteiro(valorCentavos, 'valor', 0, MAX_CENTAVOS);
  inteiro(n, 'parcelas', 1, MAX_PARCELAS);
  const base = Math.floor(valorCentavos / n);
  const resto = valorCentavos % n;
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0));
}

/**
 * @param {{valor:number, descontoCentesimos?:number, parcelas:number, rendimentoCentesimos?:number|null}} p
 *   valor: IPVA cheio em centavos. descontoCentesimos: desconto à vista (0 a 10000 = 0% a 100%).
 *   rendimentoCentesimos: rendimento mensal opcional (null = não informado).
 */
export function calcular({ valor, descontoCentesimos = 0, parcelas, rendimentoCentesimos = null }) {
  inteiro(valor, 'valor', 0, MAX_CENTAVOS);
  inteiro(descontoCentesimos, 'desconto', 0, MAX_PERCENTUAL_CENTESIMOS);
  inteiro(parcelas, 'parcelas', 1, MAX_PARCELAS);
  const informado = rendimentoCentesimos !== null && rendimentoCentesimos !== undefined;
  if (informado) inteiro(rendimentoCentesimos, 'rendimento', 0, MAX_PERCENTUAL_CENTESIMOS);

  const desconto = aplicarPercentual(valor, descontoCentesimos);
  const aVista = valor - desconto;
  const economia = valor - aVista;
  const lista = dividirParcelas(valor, parcelas);

  const r = { valor, descontoCentesimos, aVista, economia, parcelas: lista, parcelaMaior: lista[0], parcelaMenor: lista[lista.length - 1], rendimentoInformado: informado };
  if (!informado) return { ...r, rendimento: null, saldoFinal: null, vale: null };

  // Saldo guardado: começa com o valor à vista; a cada mês rende (só se positivo) e depois paga a parcela do mês.
  let saldo = aVista;
  let rendimento = 0;
  for (let k = 0; k < lista.length; k++) {
    if (k > 0 && saldo > 0) {
      const ganho = aplicarPercentual(saldo, rendimentoCentesimos);
      rendimento += ganho;
      saldo += ganho;
    }
    saldo -= lista[k];
  }
  const vale = economia > rendimento ? 'avista' : economia < rendimento ? 'parcelado' : 'empate';
  return { ...r, rendimento, saldoFinal: saldo, vale };
}
