import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarPixCopiaECola, crc16, validarChave, normalizarTexto, PixError } from '../app/lib/pix.js';

// Lê o payload como lista de campos TLV de primeiro nível.
function ler(payload) {
  const campos = {};
  let i = 0;
  while (i < payload.length) {
    const id = payload.slice(i, i + 2);
    const len = Number(payload.slice(i + 2, i + 4));
    assert.ok(Number.isInteger(len), 'tamanho numérico');
    campos[id] = payload.slice(i + 4, i + 4 + len);
    assert.equal(campos[id].length, len, 'valor completo');
    i += 4 + len;
  }
  assert.equal(i, payload.length, 'sem sobra');
  return campos;
}

const base = { chave: '12345678901', nome: 'Maria Silva', cidade: 'Sao Paulo' };

test('CRC16-CCITT-FALSE de "123456789" é 29B1', () => {
  assert.equal(crc16('123456789'), '29B1');
});

test('estrutura TLV e CRC do payload', () => {
  const p = gerarPixCopiaECola({ ...base, valorCentavos: 1050, txid: 'ABC123' });
  assert.ok(p.startsWith('000201'));
  const c = ler(p);
  assert.equal(c['00'], '01');
  assert.equal(c['26'], '0014br.gov.bcb.pix0111' + '12345678901');
  assert.equal(c['52'], '0000');
  assert.equal(c['53'], '986');
  assert.equal(c['54'], '10.50');
  assert.equal(c['58'], 'BR');
  assert.equal(c['59'], 'Maria Silva');
  assert.equal(c['60'], 'Sao Paulo');
  assert.equal(c['62'], '0506ABC123');
  assert.match(c['63'], /^[0-9A-F]{4}$/);
  assert.equal(c['63'], crc16(p.slice(0, -4)));
  assert.ok(p.slice(0, -4).endsWith('6304'));
});

test('sem valor omite o campo 54; sem txid usa ***', () => {
  const c = ler(gerarPixCopiaECola(base));
  assert.equal(c['54'], undefined);
  assert.equal(c['62'], '0503***');
});

test('valores 0,01 e 1.234,56', () => {
  assert.equal(ler(gerarPixCopiaECola({ ...base, valorCentavos: 1 }))['54'], '0.01');
  assert.equal(ler(gerarPixCopiaECola({ ...base, valorCentavos: 123456 }))['54'], '1234.56');
  assert.equal(ler(gerarPixCopiaECola({ ...base, valorCentavos: 500 }))['54'], '5.00');
});

test('descrição entra no campo 26 (subcampo 02)', () => {
  const c = ler(gerarPixCopiaECola({ ...base, descricao: 'Churrasco' }));
  assert.equal(c['26'], '0014br.gov.bcb.pix011112345678901' + '0209Churrasco');
});

test('acentos e caracteres fora de ASCII são normalizados', () => {
  const c = ler(gerarPixCopiaECola({ ...base, nome: 'José da Conceição ✓', cidade: 'São Luís' }));
  assert.equal(c['59'], 'Jose da Conceicao');
  assert.equal(c['60'], 'Sao Luis');
  assert.equal(normalizarTexto('Ação ñ'), 'Acao n');
});

test('nome corta em 25 e cidade em 15', () => {
  const c = ler(gerarPixCopiaECola({ ...base, nome: 'A'.repeat(40), cidade: 'B'.repeat(40) }));
  assert.equal(c['59'].length, 25);
  assert.equal(c['60'].length, 15);
});

test('chaves válidas', () => {
  for (const k of ['12345678901', '12345678000199', 'a@b.com', '+5511999998888', '123e4567-e89b-12d3-a456-426614174000'])
    assert.doesNotThrow(() => validarChave(k), k);
  assert.doesNotThrow(() => gerarPixCopiaECola({ ...base, chave: 'fulano@exemplo.com.br' }));
});

test('chave inválida dá erro', () => {
  for (const k of ['', '   ', '123', '1234567890a', 'sem-arroba', '+4411999998888', 'xyz-uuid', null, undefined, 12345678901])
    assert.throws(() => gerarPixCopiaECola({ ...base, chave: k }), PixError, String(k));
});

test('valor negativo, zero ou não inteiro dá erro', () => {
  for (const v of [-1, 0, 10.5, NaN, Infinity, '100', 1e15])
    assert.throws(() => gerarPixCopiaECola({ ...base, valorCentavos: v }), PixError, String(v));
});

test('nome ou cidade vazios dão erro', () => {
  assert.throws(() => gerarPixCopiaECola({ ...base, nome: '' }), PixError);
  assert.throws(() => gerarPixCopiaECola({ ...base, nome: '   ' }), PixError);
  assert.throws(() => gerarPixCopiaECola({ ...base, nome: '✓✓' }), PixError);
  assert.throws(() => gerarPixCopiaECola({ ...base, cidade: '' }), PixError);
});

test('txid inválido dá erro', () => {
  assert.throws(() => gerarPixCopiaECola({ ...base, txid: 'com espaco' }), PixError);
  assert.throws(() => gerarPixCopiaECola({ ...base, txid: 'A'.repeat(26) }), PixError);
  assert.doesNotThrow(() => gerarPixCopiaECola({ ...base, txid: 'A'.repeat(25) }));
});

test('descrição que estoura 99 caracteres no campo 26 dá erro', () => {
  // 0014br.gov.bcb.pix (18) + 0111+11 (15) = 33; descrição de 62 + 4 = 66 -> 99 cabe; 63 -> 100 estoura
  assert.doesNotThrow(() => gerarPixCopiaECola({ ...base, descricao: 'x'.repeat(62) }));
  assert.throws(() => gerarPixCopiaECola({ ...base, descricao: 'x'.repeat(63) }), PixError);
  assert.throws(() => gerarPixCopiaECola({ ...base, descricao: 'x'.repeat(200) }), PixError);
});

test('quebras de linha e tabs viram espaço; só ASCII no payload', () => {
  assert.equal(normalizarTexto(String.fromCharCode(65, 10, 66, 9, 67)), "A B C");
  const p = gerarPixCopiaECola({ ...base, nome: 'Zé  Ção', descricao: 'Pizza 🍕 grande' });
  assert.ok(/^[ -~]+$/.test(p));
  assert.equal(ler(p)['59'], 'Ze Cao');
});

test('telefone sem DDD ou com 9 dígitos é inválido; e-mail no limite de 77 cabe no campo 26', () => {
  assert.throws(() => validarChave('+55999998888'), PixError);
  assert.throws(() => validarChave('11999998888a'), PixError);
  const email = 'a'.repeat(77 - '@b.co'.length) + '@b.co';
  const c = ler(gerarPixCopiaECola({ ...base, chave: email }));
  assert.equal(c['26'].length, 99);
});

test('UUID em maiúsculas sai em minúsculas', () => {
  assert.equal(validarChave('123E4567-E89B-12D3-A456-426614174000'), '123e4567-e89b-12d3-a456-426614174000');
});
