// Dividir combustível da viagem: funções puras. Dinheiro em CENTAVOS INTEIROS; km e km/l com até 2 casas, em BigInt (sem float no dinheiro).
// Nenhum número embutido: distância, consumo, preço do litro e pedágios são sempre informados pelo usuário.
//
// REGRA:
//  - distância efetiva = distância informada (x2 se "ida e volta");
//  - litros = distância / consumo; custo do combustível = litros x preço do litro, arredondado ao centavo mais próximo (meio centavo sobe);
//  - total = combustível + pedágios e estacionamento (opcional);
//  - divide entre as pessoas (mínimo 2); com "motorista não paga", só entre os passageiros (pessoas - 1);
//  - centavos que sobram vão 1 a 1 para as primeiras pessoas que pagam (mesma regra de racha.js): a soma das partes é o total.
import { RachaError, MAX_CENTAVOS, repartir, formatarReais } from './racha.js';

export { RachaError, parseValor, formatarReais } from './racha.js';

export const MAX_PESSOAS = 30;
export const MAX_KM = 100000;
export const MAX_CONSUMO = 100;
export const MAX_PRECO_LITRO = 10000; // centavos (R$ 100,00)

// Limite real do campo na mensagem de entrada gigante (mesmos limites e texto das mensagens de dividirCombustivel).
function textoLimite(rotulo) {
  if (/consumo/i.test(rotulo)) return `${rotulo}: passou do limite de ${MAX_CONSUMO} km/l.`;
  if (/dist/i.test(rotulo)) return `${rotulo}: passou do limite de ${MAX_KM.toLocaleString('pt-BR')} km.`;
  return `${rotulo}: passou do limite.`;
}

/**
 * Converte "1.234,5", "12,5", "12.5" ou "320" em centésimos (inteiro). Rejeita vazio, zero, negativo, letras e mais de 2 casas.
 * @param {string} texto
 * @param {string} rotulo nome do campo, citado na mensagem de erro
 * @returns {number} valor x 100
 */
export function parseNumero(texto, rotulo = 'valor') {
  if (typeof texto !== 'string') throw new RachaError(`${rotulo}: digite um número.`);
  const s = texto.replace(/\s/g, '').replace(/(km\/l|km)$/i, '');
  if (s === '') throw new RachaError(`${rotulo}: digite um número.`);
  if (s.startsWith('-')) throw new RachaError(`${rotulo}: o número não pode ser negativo.`);
  let inteiro = s;
  let dec = '';
  if (s.includes(',')) {
    const p = s.split(',');
    if (p.length !== 2 || !/^\d{1,3}(\.\d{3})*$|^\d*$/.test(p[0])) throw new RachaError(`${rotulo}: número inválido. Use o formato 1.234,5.`);
    inteiro = p[0].replace(/\./g, '');
    dec = p[1];
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    [inteiro, dec] = s.split('.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    inteiro = s.replace(/\./g, '');
  }
  if (!/^\d+$/.test(inteiro || '0') || !/^\d{0,2}$/.test(dec)) throw new RachaError(`${rotulo}: número inválido. Use no máximo 2 casas decimais.`);
  const semZeros = (inteiro || '0').replace(/^0+(?=\d)/, '');
  if (semZeros.length > 12) throw new RachaError(textoLimite(rotulo));
  const v = Number(semZeros) * 100 + Number((dec + '00').slice(0, 2));
  if (!Number.isSafeInteger(v)) throw new RachaError(textoLimite(rotulo));
  if (v <= 0) throw new RachaError(`${rotulo}: precisa ser maior que zero.`);
  return v;
}

/**
 * @param {{distanciaCent:number, consumoCent:number, precoLitroCentavos:number, extrasCentavos?:number,
 *          pessoas:number, motoristaNaoPaga?:boolean, idaVolta?:boolean}} p  (distanciaCent e consumoCent em centésimos)
 * @returns {{km:number, litros:number, combustivel:number, extras:number, total:number, pessoas:number, pagantes:number,
 *            motoristaNaoPaga:boolean, partes:{rotulo:string, centavos:number}[]}}
 */
export function dividirCombustivel({ distanciaCent, consumoCent, precoLitroCentavos, extrasCentavos = 0, pessoas, motoristaNaoPaga = false, idaVolta = false }) {
  if (!Number.isInteger(distanciaCent) || distanciaCent <= 0) throw new RachaError('A distância precisa ser maior que zero.');
  if (distanciaCent > MAX_KM * 100) throw new RachaError(`A distância passou do limite de ${MAX_KM.toLocaleString('pt-BR')} km.`);
  if (!Number.isInteger(consumoCent) || consumoCent <= 0) throw new RachaError('O consumo do carro precisa ser maior que zero.');
  if (consumoCent > MAX_CONSUMO * 100) throw new RachaError(`O consumo informado passou do limite de ${MAX_CONSUMO} km/l.`);
  if (!Number.isInteger(precoLitroCentavos) || precoLitroCentavos <= 0) throw new RachaError('O preço do litro precisa ser maior que zero.');
  if (precoLitroCentavos > MAX_PRECO_LITRO) throw new RachaError(`O preço do litro passou do limite de ${formatarReais(MAX_PRECO_LITRO)}.`);
  if (!Number.isInteger(extrasCentavos) || extrasCentavos < 0) throw new RachaError('Pedágios e estacionamento precisam ser zero ou mais, em centavos inteiros.');
  if (!Number.isInteger(pessoas) || pessoas < 2) throw new RachaError('Informe pelo menos 2 pessoas.');
  if (pessoas > MAX_PESSOAS) throw new RachaError(`O limite é de ${MAX_PESSOAS} pessoas.`);

  const dist = BigInt(distanciaCent) * (idaVolta ? 2n : 1n); // km x 100
  const cons = BigInt(consumoCent); // km/l x 100
  const preco = BigInt(precoLitroCentavos);
  const den = cons;
  const combustivel = Number((2n * dist * preco + den) / (2n * den)); // arredonda meio centavo para cima
  const litros = Number((dist * 100n) / cons) / 100; // 2 casas, só para exibir
  const total = combustivel + extrasCentavos;
  if (total > MAX_CENTAVOS) throw new RachaError('O total passou do limite de R$ 10.000.000,00.');
  if (total <= 0) throw new RachaError('O custo ficou em zero. Confira distância, consumo e preço do litro.');

  const pagantes = motoristaNaoPaga ? pessoas - 1 : pessoas;
  const valores = repartir(total, Array(pagantes).fill(1));
  const partes = [];
  if (motoristaNaoPaga) partes.push({ rotulo: 'Motorista', centavos: 0 });
  valores.forEach((c, i) => partes.push({ rotulo: motoristaNaoPaga ? `Passageiro ${i + 1}` : `Pessoa ${i + 1}`, centavos: c }));
  return { km: Number(dist) / 100, litros, combustivel, extras: extrasCentavos, total, pessoas, pagantes, motoristaNaoPaga, partes };
}

/** Texto para colar no WhatsApp. Sem nome, telefone ou qualquer dado pessoal; só os números que o usuário informou. */
export function montarMensagem({ resultado, formatar }) {
  const r = resultado;
  const linhas = ['*Racha da gasolina da viagem*'];
  linhas.push(`Distância: ${String(r.km).replace('.', ',')} km | Combustível estimado: ${String(r.litros).replace('.', ',')} L`);
  linhas.push(`Combustível: ${formatar(r.combustivel)}`);
  if (r.extras > 0) linhas.push(`Pedágios e estacionamento: ${formatar(r.extras)}`);
  linhas.push(`Total: ${formatar(r.total)}`);
  linhas.push('');
  linhas.push(r.motoristaNaoPaga ? `Dividido entre ${r.pagantes} passageiro(s); o motorista não paga.` : `Dividido entre ${r.pessoas} pessoas.`);
  for (const p of r.partes) linhas.push(`${p.rotulo}: ${p.centavos === 0 ? 'não paga' : formatar(p.centavos)}`);
  linhas.push('');
  linhas.push('Estimativa: o consumo real varia com trânsito, carga e ar-condicionado.');
  linhas.push('Calculado em pagamos.com.br/calculadoras/dividir-combustivel-viagem/');
  return linhas.join('\n');
}
