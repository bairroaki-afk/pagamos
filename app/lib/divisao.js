// Gera as linhas de `divisoes` (e os pagamentos pendentes) de uma despesa.
// Reaproveita a regra do maior resto de src/lib/racha.js (repartir); aqui NÃO há lógica de arredondamento própria.
import { repartir, RachaError, MAX_CENTAVOS } from '../../src/lib/racha.js';

export { repartir, RachaError };

/**
 * @param {{valorCentavos:number, participantes:string[], pesos?:number[]}} p
 *   participantes = ids dos usuários que dividem (inclui quem pagou, se ele também consumiu).
 *   Divisão igual por padrão; `pesos` inteiros opcionais (v1 usa só igual).
 * @returns {{usuarioId:string, valorCentavos:number}[]} soma == valorCentavos
 */
export function gerarDivisoes({ valorCentavos, participantes, pesos }) {
  if (!Number.isInteger(valorCentavos) || valorCentavos <= 0 || valorCentavos > MAX_CENTAVOS)
    throw new RachaError('Valor da despesa inválido.');
  if (!Array.isArray(participantes) || participantes.length < 1) throw new RachaError('Informe quem divide a despesa.');
  if (new Set(participantes).size !== participantes.length) throw new RachaError('Participante repetido.');
  const p = pesos ?? participantes.map(() => 1);
  if (p.length !== participantes.length || p.some((x) => !Number.isInteger(x) || x < 0))
    throw new RachaError('Pesos inválidos.');
  const valores = repartir(valorCentavos, p);
  return participantes.map((usuarioId, i) => ({ usuarioId, valorCentavos: valores[i] }));
}

/**
 * Pagamentos pendentes: cada participante (menos quem pagou) deve a sua parte a quem pagou.
 * A parte de quem pagou é dele mesmo e não gera cobrança.
 * @returns {{de:string, para:string, valorCentavos:number, status:'pendente'}[]}
 */
export function gerarPagamentos({ pagoPor, divisoes }) {
  return divisoes
    .filter((d) => d.usuarioId !== pagoPor && d.valorCentavos > 0)
    .map((d) => ({ de: d.usuarioId, para: pagoPor, valorCentavos: d.valorCentavos, status: 'pendente' }));
}
