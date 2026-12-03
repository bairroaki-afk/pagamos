// Gerador de Pix Copia e Cola (BR Code estático, padrão EMV QRCPS-MPM). Função pura, sem interface pública.
// Não vai ao ar sem aprovação da Qualidade e da Consultoria.
// Referência: Manual do BR Code, Banco Central do Brasil (https://www.bcb.gov.br, seção Pix > Regulamentação / Manuais).
// O Pagamos nunca recebe, guarda ou movimenta dinheiro: o Pix vai direto de pessoa para pessoa.
// Valores em centavos inteiros.

export class PixError extends Error {}

export const MAX_CENTAVOS = 999999999999; // 9.999.999.999,99 (cabe nos 13 caracteres do campo 54)

const MAX_CAMPO = 99;

function tlv(id, valor) {
  if (valor.length > MAX_CAMPO) throw new PixError(`Campo ${id} passa de ${MAX_CAMPO} caracteres.`);
  return id + String(valor.length).padStart(2, '0') + valor;
}

// CRC16-CCITT-FALSE: polinômio 0x1021, valor inicial 0xFFFF, sem reflexão. Retorna 4 hex maiúsculos.
export function crc16(texto) {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= (texto.charCodeAt(i) & 0xff) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

// Remove acentos e tudo fora de ASCII imprimível (32 a 126).
export function normalizarTexto(texto) {
  if (typeof texto !== 'string') return '';
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\x7e]/g, '')
    .trim();
}

const RE_EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const RE_UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const RE_TELEFONE = /^\+55\d{10,11}$/;

// Aceita CPF (11 dígitos), CNPJ (14), e-mail, telefone (+55...) e chave aleatória (UUID). Retorna a chave limpa.
export function validarChave(chave) {
  if (typeof chave !== 'string') throw new PixError('Informe a chave Pix.');
  const c = chave.trim();
  if (!c) throw new PixError('Informe a chave Pix.');
  if (/^\d{11}$/.test(c) || /^\d{14}$/.test(c)) return c;
  if (RE_TELEFONE.test(c)) return c;
  if (RE_UUID.test(c)) return c.toLowerCase();
  if (c.length <= 77 && RE_EMAIL.test(c)) return c;
  throw new PixError('Chave Pix inválida.');
}

/**
 * @param {{chave:string, nome:string, cidade:string, valorCentavos?:number, txid?:string, descricao?:string}} p
 * @returns {string} payload do Pix Copia e Cola
 */
export function gerarPixCopiaECola({ chave, nome, cidade, valorCentavos, txid, descricao } = {}) {
  const chaveOk = validarChave(chave);

  const nomeOk = normalizarTexto(nome).slice(0, 25).trim();
  if (!nomeOk) throw new PixError('Informe o nome do recebedor.');
  const cidadeOk = normalizarTexto(cidade).slice(0, 15).trim();
  if (!cidadeOk) throw new PixError('Informe a cidade do recebedor.');

  let valorTxt = '';
  if (valorCentavos !== undefined && valorCentavos !== null) {
    if (!Number.isSafeInteger(valorCentavos) || valorCentavos <= 0 || valorCentavos > MAX_CENTAVOS)
      throw new PixError('Valor inválido: informe centavos inteiros maiores que zero.');
    valorTxt = `${Math.floor(valorCentavos / 100)}.${String(valorCentavos % 100).padStart(2, '0')}`;
  }

  let txidOk = '***';
  if (txid !== undefined && txid !== null && txid !== '') {
    if (typeof txid !== 'string' || !/^[A-Za-z0-9]{1,25}$/.test(txid))
      throw new PixError('O identificador (txid) aceita de 1 a 25 letras e números.');
    txidOk = txid;
  }

  let conta = tlv('00', 'br.gov.bcb.pix') + tlv('01', chaveOk);
  if (descricao !== undefined && descricao !== null && descricao !== '') {
    const d = normalizarTexto(descricao);
    if (d) conta += tlv('02', d);
  }
  if (conta.length > MAX_CAMPO) throw new PixError('Chave e descrição somam mais de 99 caracteres. Encurte a descrição.');

  const corpo =
    tlv('00', '01') +
    tlv('26', conta) +
    tlv('52', '0000') +
    tlv('53', '986') +
    (valorTxt ? tlv('54', valorTxt) : '') +
    tlv('58', 'BR') +
    tlv('59', nomeOk) +
    tlv('60', cidadeOk) +
    tlv('62', tlv('05', txidOk)) +
    '6304';
  return corpo + crc16(corpo);
}
