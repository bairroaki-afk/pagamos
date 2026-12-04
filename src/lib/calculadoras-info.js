// Fonte única dos metadados das calculadoras, usada pelo bloco "Outras calculadoras" (OutrasCalculadoras.astro).
// Para incluir uma calculadora nova: slug em CALCULADORAS (parceiros-calculadora.js) + uma entrada aqui. O teste exige as duas.
// Descrições: honestas, sem promessa de resultado.
import { CALCULADORAS } from './parceiros-calculadora.js';

export const INFO_CALCULADORAS = {
  'racha-conta': { titulo: 'Racha conta', descricao: 'Divide a conta do restaurante, igual ou por item, com taxa de serviço opcional.', tema: 'dividir' },
  'acerto-de-contas': { titulo: 'Acerto de contas', descricao: 'Mostra quem deve a quem depois de gastos feitos por várias pessoas.', tema: 'dividir' },
  'vaquinha-presente': { titulo: 'Vaquinha de presente', descricao: 'Calcula quanto cada pessoa coloca para juntar o valor de um presente.', tema: 'dividir' },
  'dividir-aluguel': { titulo: 'Dividir aluguel', descricao: 'Divide aluguel e contas da casa entre moradores, igual ou pelo tamanho do quarto, com peso extra opcional para suíte.', tema: 'dividir' },
  'dividir-combustivel-viagem': { titulo: 'Dividir combustível da viagem', descricao: 'Divide a gasolina, os pedágios e o estacionamento da viagem ou da carona entre as pessoas do carro.', tema: 'dividir' },
  'amigo-secreto': { titulo: 'Amigo secreto', descricao: 'Sorteia quem tira quem e gera uma mensagem para cada participante.', tema: 'dividir' },
  'das-atrasado': { titulo: 'DAS atrasado (MEI)', descricao: 'Estima multa e juros de uma guia do DAS paga com atraso.', tema: 'contas' },
  'desconto-multa': { titulo: 'Desconto de multa de trânsito', descricao: 'Mostra quanto fica uma multa de trânsito com 20% ou 40% de desconto.', tema: 'contas' },
  'ipva-a-vista-ou-parcelado': { titulo: 'IPVA à vista ou parcelado', descricao: 'Compara pagar o IPVA de uma vez ou em cotas, com os números que você informar.', tema: 'contas' },
};

/**
 * Escolhe até `n` (3) slugs para o bloco "Outras calculadoras": primeiro o mesmo tema do `atual`, depois o outro tema.
 * Ordem determinística (a de CALCULADORAS), nunca o próprio slug, sem repetição.
 */
export function escolherOutras(atual, n = 3, lista = CALCULADORAS, info = INFO_CALCULADORAS) {
  const tema = info[atual]?.tema;
  const outras = lista.filter((s) => s !== atual && info[s]);
  const mesmo = outras.filter((s) => info[s].tema === tema);
  const resto = outras.filter((s) => info[s].tema !== tema);
  return [...mesmo, ...resto].slice(0, n);
}
