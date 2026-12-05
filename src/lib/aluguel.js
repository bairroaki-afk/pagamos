// Dividir aluguel e contas da casa: funções puras. Todo dinheiro em CENTAVOS INTEIROS (nunca float).
// Usa o mesmo arredondamento de racha.js e vaquinha.js (método do "maior resto"). Nenhum número externo: só a conta
// com os valores que a pessoa digita.
//
// REGRA:
//  - Custos do imóvel = aluguel + condomínio/IPTU (opcionais, somados).
//  - Modo "igual": cada morador paga a mesma parte dos custos do imóvel. O extra de suíte NÃO entra nesse modo.
//  - Modo "proporcional": o peso de cada morador é a área do quarto (m²) x (1 + extra de suíte), com o extra
//    definido por quem usa a calculadora (0% por padrão). O extra só vale para quem marcou "quarto com banheiro / suíte".
//  - Centavos que sobram nos custos do imóvel vão 1 a 1 para quem tem o maior resto; empate: ordem da lista.
//  - Contas (luz, água, internet, gás...) são somadas e divididas igualmente entre todos. Os centavos que sobram
//    vão para quem NÃO levou centavo extra nos custos do imóvel; empate: ordem da lista. Assim o mesmo morador
//    não fica sempre com o centavo a mais.
//  - A soma do que todos pagam é sempre igual ao total, sem perder nem sobrar centavo.
import { RachaError, MAX_CENTAVOS, repartir, formatarReais } from './racha.js';

export { RachaError, parseValor, parseValorCampo, formatarReais } from './racha.js';

export const MAX_MORADORES = 30;
export const MAX_NOME = 30;
export const MAX_AREA = 100000; // 1.000,00 m², em centésimos
export const MAX_BP = 10000; // 100,00%, em pontos-base (1% = 100)

const decimal = /^\d+(?:[.,]\d{1,2})?$/;

/**
 * Converte "12", "12,5" ou "12.50" (m²) em centésimos de m² (inteiro). Mais de 2 casas, zero, negativo e letras são erro.
 * @returns {number}
 */
export function parseArea(texto, campo = 'Tamanho do quarto') {
  const s = String(texto ?? '').replace(/m²|m2/gi, '').replace(/\s/g, '');
  if (s === '') throw new RachaError(`${campo}: digite o tamanho em m².`);
  if (s.startsWith('-')) throw new RachaError(`${campo}: o tamanho não pode ser negativo.`);
  if (!decimal.test(s)) throw new RachaError(`${campo}: use um número em m², como 12 ou 12,5 (até 2 casas depois da vírgula).`);
  const [i, d = ''] = s.replace(',', '.').split('.');
  const c = Number(i) * 100 + Number(d.padEnd(2, '0'));
  if (c <= 0) throw new RachaError(`${campo}: o tamanho precisa ser maior que zero.`);
  if (c > MAX_AREA) throw new RachaError(`${campo}: o tamanho passou do limite de 1.000 m².`);
  return c;
}

/**
 * Converte o extra de suíte em % ("10", "7,5") para pontos-base (10% = 1000). Vazio = 0.
 * @returns {number}
 */
export function parsePercentual(texto, campo = 'Peso extra da suíte') {
  const s = String(texto ?? '').replace(/%/g, '').replace(/\s/g, '');
  if (s === '') return 0;
  if (s.startsWith('-')) throw new RachaError(`${campo}: o percentual não pode ser negativo.`);
  if (!decimal.test(s)) throw new RachaError(`${campo}: use um número em %, como 10 ou 7,5.`);
  const [i, d = ''] = s.replace(',', '.').split('.');
  const bp = Number(i) * 100 + Number(d.padEnd(2, '0'));
  if (bp > MAX_BP) throw new RachaError(`${campo}: o percentual não pode passar de 100%.`);
  return bp;
}

/**
 * @param {{aluguelCentavos:number, imovelExtraCentavos?:number, contasCentavos?:number[]|number,
 *          modo?:'igual'|'proporcional', suiteBp?:number,
 *          moradores:{nome?:string, areaCentesimos?:number|null, suite?:boolean}[]}} p
 * @returns {{aluguel:number, imovelExtra:number, imovel:number, contas:number, total:number, modo:string,
 *            partes:{nome:string, imovel:number, contas:number, centavos:number, suite:boolean, areaCentesimos:number|null}[]}}
 */
export function dividirAluguel({ aluguelCentavos, imovelExtraCentavos = 0, contasCentavos = 0, modo = 'igual', suiteBp = 0, moradores }) {
  if (!Number.isInteger(aluguelCentavos)) throw new RachaError('O valor do aluguel precisa estar em centavos inteiros.');
  if (aluguelCentavos <= 0) throw new RachaError('O valor do aluguel precisa ser maior que zero.');
  if (!Number.isInteger(imovelExtraCentavos) || imovelExtraCentavos < 0) throw new RachaError('Condomínio/IPTU precisa ser zero ou mais, em centavos inteiros.');
  const listaContas = Array.isArray(contasCentavos) ? contasCentavos : [contasCentavos];
  if (listaContas.some((c) => !Number.isInteger(c) || c < 0)) throw new RachaError('As contas precisam ser zero ou mais, em centavos inteiros.');
  const contas = listaContas.reduce((a, b) => a + b, 0);
  const imovel = aluguelCentavos + imovelExtraCentavos;
  const total = imovel + contas;
  if (total > MAX_CENTAVOS) throw new RachaError('O total passou do limite de R$ 10.000.000,00.');
  if (modo !== 'igual' && modo !== 'proporcional') throw new RachaError('Escolha dividir igual ou proporcional ao quarto.');
  if (!Number.isInteger(suiteBp) || suiteBp < 0 || suiteBp > MAX_BP) throw new RachaError('O peso extra da suíte precisa ficar entre 0% e 100%.');
  if (!Array.isArray(moradores) || moradores.length < 1) throw new RachaError('Informe pelo menos 1 morador.');
  if (moradores.length > MAX_MORADORES) throw new RachaError(`O limite é de ${MAX_MORADORES} moradores.`);

  const lista = moradores.map((m, i) => ({
    nome: String(m?.nome ?? '').trim().slice(0, MAX_NOME) || `Morador ${i + 1}`,
    area: m?.areaCentesimos ?? null,
    suite: Boolean(m?.suite),
  }));
  // Nomes repetidos (ignorando maiúsculas): a 2ª vira "Ana (2)", para a mensagem não ficar ambígua.
  const usados = new Set();
  const contagem = new Map();
  const chave = (x) => x.toLocaleLowerCase('pt-BR');
  for (const p of lista) {
    const base = p.nome;
    let nome = base;
    let n = contagem.get(chave(base)) ?? 0;
    while (usados.has(chave(nome))) {
      n += 1;
      nome = `${base} (${n + 1})`;
    }
    contagem.set(chave(base), n);
    usados.add(chave(nome));
    p.nome = nome;
  }

  let pesos;
  if (modo === 'proporcional') {
    for (const p of lista) {
      if (p.area === null) throw new RachaError(`Tamanho do quarto (${p.nome}): digite os m² para dividir proporcional ao quarto.`);
      if (!Number.isInteger(p.area) || p.area <= 0 || p.area > MAX_AREA) throw new RachaError(`Tamanho do quarto (${p.nome}): use um valor em m² maior que zero.`);
    }
    pesos = lista.map((p) => p.area * (10000 + (p.suite ? suiteBp : 0)));
  } else {
    pesos = lista.map(() => 1);
  }

  const imovelPartes = repartir(imovel, pesos);
  // Quem recebeu centavo extra no imóvel: piso da parte exata (BigInt) menor que o valor recebido.
  const somaPesos = pesos.reduce((a, p) => a + BigInt(p), 0n);
  const ganhouExtra = imovelPartes.map((v, i) => BigInt(v) > (BigInt(imovel) * BigInt(pesos[i])) / somaPesos);

  const n = lista.length;
  const baseConta = Math.floor(contas / n);
  const sobraConta = contas - baseConta * n;
  const ordem = lista.map((_, i) => i).sort((a, b) => (ganhouExtra[a] === ganhouExtra[b] ? a - b : ganhouExtra[a] ? 1 : -1));
  const contasPartes = lista.map(() => baseConta);
  for (let k = 0; k < sobraConta; k++) contasPartes[ordem[k]] += 1;

  const partes = lista.map((p, i) => ({
    nome: p.nome,
    imovel: imovelPartes[i],
    contas: contasPartes[i],
    centavos: imovelPartes[i] + contasPartes[i],
    suite: p.suite,
    areaCentesimos: p.area,
  }));
  return { aluguel: aluguelCentavos, imovelExtra: imovelExtraCentavos, imovel, contas, total, modo, partes };
}

/**
 * Porcentagem do imóvel (aluguel + condomínio/IPTU) que cada pessoa paga, a partir das partes JÁ calculadas em centavos.
 * Máximo 1 casa decimal, vírgula pt-BR. A soma pode não dar exatamente 100 por causa do arredondamento (ver avisoSomaPercentuais).
 * Com mais de uma pessoa pagando parte, ninguém aparece com 100%; quem paga algo mas arredonda para 0 vira "menos de 0,1%".
 * @param {number[]} partesCentavos
 * @returns {{decimos:number, texto:string}[]} decimos = % x 10 (inteiro)
 */
export function percentuaisDoImovel(partesCentavos) {
  const total = partesCentavos.reduce((a, c) => a + c, 0);
  if (!(total > 0)) return partesCentavos.map(() => ({ decimos: 0, texto: '0%' }));
  const varias = partesCentavos.filter((c) => c > 0).length > 1;
  return partesCentavos.map((c) => {
    let d = Math.round((c * 1000) / total);
    if (varias && d >= 1000) d = 999;
    if (varias && c > 0 && d === 0) return { decimos: 0, texto: 'menos de 0,1%' };
    return { decimos: d, texto: `${Math.floor(d / 10)}${d % 10 ? ',' + (d % 10) : ''}%` };
  });
}

/**
 * Rótulo da % de cada morador, usado pela tela e pelo texto do WhatsApp (uma só fonte).
 * Só existe no modo proporcional com mais de um morador; senão devolve null. Com comNome, vem como "Ana: 60% do aluguel".
 * @returns {{decimos:number, texto:string, rotulo:string}[]|null}
 */
export function rotulosPercentuais(resultado, comNome = false) {
  if (resultado.modo !== 'proporcional' || resultado.partes.length < 2) return null;
  const de = resultado.imovelExtra > 0 ? 'do aluguel e condomínio/IPTU' : 'do aluguel';
  return percentuaisDoImovel(resultado.partes.map((x) => x.imovel)).map((x, i) => ({
    ...x,
    rotulo: `${comNome ? `${resultado.partes[i].nome}: ` : ''}${x.texto} ${de}`,
  }));
}

/**
 * A soma das % MOSTRADAS (já arredondadas, como na tela) fecha exatamente 100%? Função pura sobre o que rotulosPercentuais devolve.
 * Sem % (modo igual, 1 morador): true, ou seja, nada a avisar. "menos de 0,1%" conta como 0 décimos, como aparece.
 * @param {{decimos:number}[]|null} rotulos
 * @returns {boolean}
 */
export function somaPercentuaisFechaCem(rotulos) {
  if (!rotulos || rotulos.length === 0) return true;
  return rotulos.reduce((a, x) => a + x.decimos, 0) === 1000;
}

export const AVISO_SOMA_PERCENTUAIS = 'A soma das porcentagens pode não dar exatamente 100% por causa do arredondamento. Os valores em reais fecham o total certinho.';

/**
 * Aviso curto sobre a soma das % só quando ela não fecha 100% (modo proporcional). Senão null. Não vai para o WhatsApp.
 * @returns {string|null}
 */
export function avisoSomaPercentuais(resultado) {
  return somaPercentuaisFechaCem(rotulosPercentuais(resultado)) ? null : AVISO_SOMA_PERCENTUAIS;
}

const m2 = (c) => `${String(Math.floor(c / 100))}${c % 100 ? ',' + String(c % 100).padStart(2, '0').replace(/0$/, '') : ''} m²`;

/**
 * Texto pronto para colar no WhatsApp: só valores e os nomes digitados. Sem telefone nem outro dado pessoal.
 * @param {{titulo?:string, resultado:ReturnType<typeof dividirAluguel>}} p
 */
export function montarMensagem({ titulo = 'Aluguel e contas da casa', resultado }) {
  const t = String(titulo).trim().slice(0, 60) || 'Aluguel e contas da casa';
  const linhas = [`*${t}*`];
  linhas.push(`Aluguel: ${formatarReais(resultado.aluguel)}`);
  if (resultado.imovelExtra > 0) linhas.push(`Condomínio/IPTU: ${formatarReais(resultado.imovelExtra)}`);
  if (resultado.contas > 0) linhas.push(`Contas (luz, água, internet, gás): ${formatarReais(resultado.contas)}`);
  linhas.push(`Total: ${formatarReais(resultado.total)}`);
  linhas.push(resultado.modo === 'proporcional' ? 'Aluguel dividido pelo tamanho do quarto; contas divididas igualmente.' : 'Tudo dividido igualmente.');
  linhas.push('');
  linhas.push('Quanto cada um paga:');
  const pcts = rotulosPercentuais(resultado);
  resultado.partes.forEach((p, i) => {
    const det = [];
    if (resultado.modo === 'proporcional' && p.areaCentesimos) det.push(`quarto ${m2(p.areaCentesimos)}${p.suite ? ', suíte' : ''}`);
    det.push(`imóvel ${formatarReais(p.imovel)}${pcts ? `, ${pcts[i].rotulo}` : ''}`);
    if (resultado.contas > 0) det.push(`contas ${formatarReais(p.contas)}`);
    linhas.push(`${p.nome}: ${formatarReais(p.centavos)} (${det.join(', ')})`);
  });
  linhas.push('');
  linhas.push('Calculado em pagamos.com.br/calculadoras/dividir-aluguel/');
  return linhas.join('\n');
}
