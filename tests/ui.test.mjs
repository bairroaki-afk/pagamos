import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatarCentavos, escaparHtml, estadoDaResposta, dataCurta, validarNomeGrupo, agruparDividas, fraseDivida,
  detalheDespesa, rotuloPessoas, chamarApi, reaisParaCentavos, saldoDoUsuario, frasesDoSaldo, montarDespesa, codigoConviteValido, linkConvite, linkWhatsApp,
} from '../app/lib/ui.js';

test('formatarCentavos usa vírgula, milhar e R$', () => {
  assert.equal(formatarCentavos(0), 'R$ 0,00');
  assert.equal(formatarCentavos(3250), 'R$ 32,50');
  assert.equal(formatarCentavos(123456), 'R$ 1.234,56');
  assert.equal(formatarCentavos(1), 'R$ 0,01');
  assert.equal(formatarCentavos('abc'), 'R$ 0,00');
  assert.equal(formatarCentavos(undefined), 'R$ 0,00');
});

test('escaparHtml neutraliza tags e aspas', () => {
  assert.equal(escaparHtml('<img src=x onerror="a()">'), '&lt;img src=x onerror=&quot;a()&quot;&gt;');
  assert.equal(escaparHtml("a&b'c"), 'a&amp;b&#39;c');
  assert.equal(escaparHtml(null), '');
});

test('estadoDaResposta: 401 vira teste fechado, nunca erro técnico', () => {
  assert.equal(estadoDaResposta(200), 'ok');
  assert.equal(estadoDaResposta(201), 'ok');
  assert.equal(estadoDaResposta(401), 'teste_fechado');
  assert.equal(estadoDaResposta(404), 'nao_membro');
  assert.equal(estadoDaResposta(500), 'erro');
});

test('chamarApi: 401, falha de rede e sucesso', async () => {
  const f401 = async () => new Response('{"erro":"Faça login"}', { status: 401 });
  assert.deepEqual((await chamarApi('/api/grupos', {}, f401)).estado, 'teste_fechado');
  const fRede = async () => { throw new TypeError('falhou'); };
  assert.equal((await chamarApi('/api/grupos', {}, fRede)).estado, 'erro');
  const fOk = async () => new Response('{"grupos":[]}', { status: 200 });
  const r = await chamarApi('/api/grupos', {}, fOk);
  assert.equal(r.estado, 'ok');
  assert.deepEqual(r.dados, { grupos: [] });
});

test('validarNomeGrupo', () => {
  assert.equal(validarNomeGrupo('   ').erro, 'Dê um nome ao grupo.');
  assert.equal(validarNomeGrupo('a'.repeat(61)).erro, 'Use até 60 caracteres.');
  assert.deepEqual(validarNomeGrupo('  Churrasco  '), { ok: true, nome: 'Churrasco' });
});

test('agruparDividas soma por par e separa pendente de pago', () => {
  const membros = [{ usuarioId: 'a', nome: 'Ana' }, { usuarioId: 'z', nome: 'Zé' }];
  const pag = [
    { de: 'a', para: 'z', valorCentavos: 1000, status: 'pendente' },
    { de: 'a', para: 'z', valorCentavos: 2250, status: 'pendente' },
    { de: 'a', para: 'z', valorCentavos: 500, status: 'pago' },
    { de: 'x', para: 'z', valorCentavos: 100, status: 'pendente' },
  ];
  const r = agruparDividas(pag, membros);
  assert.equal(r.pendentes.length, 2);
  assert.equal(fraseDivida(r.pendentes[0]), 'Ana deve R$ 32,50 a Zé');
  assert.equal(r.pendentes[1].nomeDe, 'Ex-membro');
  assert.equal(fraseDivida(r.pagos[0], true), 'Ana pagou R$ 5,00 a Zé');
});

test('dataCurta, detalheDespesa e rotuloPessoas', () => {
  assert.equal(dataCurta('2026-12-02T10:00:00Z'), '02/12');
  assert.equal(dataCurta('lixo'), '');
  assert.equal(detalheDespesa({ pagoPor: 'z', criadoEm: '2026-12-02T10:00:00Z' }, [{ usuarioId: 'z', nome: 'Zé' }]), 'pago por Zé · 02/12');
  assert.equal(rotuloPessoas(1), '1 pessoa');
  assert.equal(rotuloPessoas(5), '5 pessoas');
});

test('reaisParaCentavos: "12,50" vira 1250 sem float; entradas ruins dão erro', () => {
  assert.deepEqual(reaisParaCentavos('12,50'), { ok: true, centavos: 1250 });
  assert.equal(reaisParaCentavos('1.234,56').centavos, 123456);
  assert.equal(reaisParaCentavos('R$ 0,10').centavos, 10);
  assert.equal(reaisParaCentavos('19,9').centavos, 1990);
  assert.equal(reaisParaCentavos('0,29').centavos, 29); // 0,29 * 100 em float dá 28,999...
  assert.equal(reaisParaCentavos('1,005').ok, false);
  for (const ruim of ['', 'abc', '-5', '0', '0,00', '1,2,3']) assert.equal(reaisParaCentavos(ruim).ok, false, ruim);
  assert.ok(reaisParaCentavos('').erro);
});

test('saldoDoUsuario e frasesDoSaldo: só pendente conta, em centavos inteiros', () => {
  const pg = [
    { de: 'bia', para: 'ana', valorCentavos: 3334, status: 'pendente' },
    { de: 'caio', para: 'ana', valorCentavos: 3333, status: 'pendente' },
    { de: 'ana', para: 'bia', valorCentavos: 500, status: 'pendente' },
    { de: 'bia', para: 'ana', valorCentavos: 9999, status: 'pago' },
  ];
  assert.deepEqual(saldoDoUsuario(pg, 'ana'), { deve: 500, devem: 6667 });
  assert.deepEqual(saldoDoUsuario(pg, 'bia'), { deve: 3334, devem: 500 });
  assert.deepEqual(saldoDoUsuario([], 'ana'), { deve: 0, devem: 0 });
  assert.deepEqual(frasesDoSaldo({ deve: 500, devem: 6667 }).map((f) => f.texto), ['Você deve R$ 5,00', 'Te devem R$ 66,67']);
  assert.deepEqual(frasesDoSaldo({ deve: 0, devem: 0 }), []);
  assert.equal(frasesDoSaldo({ deve: 0, devem: 123456 })[0].texto, 'Te devem R$ 1.234,56');
});

test('montarDespesa: monta o corpo do POST e valida os campos', () => {
  const base = { grupoId: 'g1', descricao: ' Carne ', valorTexto: '100,00', pagoPor: 'ana', participantes: ['ana', 'bia'] };
  assert.deepEqual(montarDespesa(base), {
    ok: true,
    corpo: { grupoId: 'g1', descricao: 'Carne', valorCentavos: 10000, pagoPor: 'ana', participantes: ['ana', 'bia'] },
  });
  assert.equal(montarDespesa({ ...base, fotoChave: 'fotos/g1/x.jpg' }).corpo.fotoChave, 'fotos/g1/x.jpg');
  assert.equal(montarDespesa({ ...base, descricao: '  ' }).ok, false);
  assert.equal(montarDespesa({ ...base, valorTexto: 'abc' }).ok, false);
  assert.equal(montarDespesa({ ...base, pagoPor: '' }).ok, false);
  assert.equal(montarDespesa({ ...base, participantes: [] }).ok, false);
});

test('convite: valida código, monta o link e o wa.me sem número', () => {
  const tk = 'a'.repeat(22);
  assert.equal(codigoConviteValido(tk), true);
  for (const ruim of [null, '', 'curto', 'a'.repeat(22) + '!', 'a'.repeat(65)]) assert.equal(codigoConviteValido(ruim), false);
  assert.equal(linkConvite('https://pagamos.com.br/', tk), `https://pagamos.com.br/app/convite/?c=${tk}`);
  const w = linkWhatsApp('Churrasco & Cia', linkConvite('https://pagamos.com.br', tk));
  assert.ok(w.startsWith('https://wa.me/?text='));
  assert.ok(!/wa\.me\/\d/.test(w));
  const texto = decodeURIComponent(w.split('text=')[1]);
  assert.ok(texto.includes('Churrasco & Cia') && texto.includes(`/app/convite/?c=${tk}`));
});

import { dividasDoGrupo, alterarPagamentos, MSG_AGUARDANDO } from '../app/lib/ui.js';

const MEMBROS_T9 = [{ usuarioId: 'a', nome: 'Ana', papel: 'dono' }, { usuarioId: 'z', nome: 'Zé', papel: 'membro' }, { usuarioId: 'c', nome: 'Caio', papel: 'membro' }];

test('dividasDoGrupo: quem recebe vê "deve R$ X a você" com botão; quem deve vê só aguardando', () => {
  const pag = [
    { id: 'p1', de: 'a', para: 'z', valorCentavos: 1000, status: 'pendente' },
    { id: 'p2', de: 'a', para: 'z', valorCentavos: 2250, status: 'pendente' },
  ];
  const zé = dividasDoGrupo(pag, MEMBROS_T9, 'z').pendentes[0];
  assert.equal(zé.titulo, 'Ana deve R$ 32,50 a você');
  assert.equal(zé.status, 'Pendente');
  assert.equal(zé.podeMarcar, true);
  assert.deepEqual(zé.ids, ['p1', 'p2']);
  const ana = dividasDoGrupo(pag, MEMBROS_T9, 'a').pendentes[0];
  assert.equal(ana.titulo, 'Você deve R$ 32,50 a Zé');
  assert.equal(ana.status, MSG_AGUARDANDO);
  assert.equal(ana.podeMarcar, false);
  const caio = dividasDoGrupo(pag, MEMBROS_T9, 'c').pendentes[0];
  assert.equal(caio.podeMarcar, false);
  assert.equal(dividasDoGrupo(pag, MEMBROS_T9, null).pendentes[0].podeMarcar, false);
});

test('dividasDoGrupo: pago mostra "Pago em DD/MM"; Ex-membro recebedor só deixa o dono marcar', () => {
  const pagos = [{ id: 'p1', de: 'a', para: 'z', valorCentavos: 500, status: 'pago', marcadoEm: '2026-12-03T10:00:00Z' }];
  const r = dividasDoGrupo(pagos, MEMBROS_T9, 'z').pagos[0];
  assert.equal(r.titulo, 'Ana pagou R$ 5,00 a você');
  assert.equal(r.status, 'Pago em 03/12');
  const ex = [{ id: 'p9', de: 'c', para: 'fantasma', valorCentavos: 800, status: 'pendente', paraApagado: true }];
  const doDono = dividasDoGrupo(ex, MEMBROS_T9, 'a').pendentes[0];
  assert.equal(doDono.podeMarcar, true);
  assert.equal(doDono.titulo, 'Caio deve R$ 8,00 a Ex-membro');
  assert.equal(dividasDoGrupo(ex, MEMBROS_T9, 'z').pendentes[0].podeMarcar, false);
  // recebedor removido do grupo mas com conta ativa: dono NÃO ganha botão (o servidor recusaria)
  assert.equal(dividasDoGrupo([{ ...ex[0], paraApagado: false }], MEMBROS_T9, 'a').pendentes[0].podeMarcar, false);
});

test('alterarPagamentos: chama POST/DELETE por id e para no primeiro erro', async () => {
  const chamadas = [];
  const ok = async (url, o) => { chamadas.push(o.method + ' ' + url); return { estado: 'ok', dados: {} }; };
  assert.deepEqual(await alterarPagamentos(['a', 'b'], true, ok), { ok: true, feitos: 2, estado: 'ok' });
  assert.deepEqual(chamadas, ['POST /api/pagamentos/a/pago', 'POST /api/pagamentos/b/pago']);
  chamadas.length = 0;
  assert.equal((await alterarPagamentos(['a'], false, ok)).ok, true);
  assert.deepEqual(chamadas, ['DELETE /api/pagamentos/a/pago']);
  let n = 0;
  const falha2 = async () => ({ estado: ++n === 2 ? 'erro' : 'ok', dados: null });
  assert.deepEqual(await alterarPagamentos(['a', 'b', 'c'], true, falha2), { ok: false, feitos: 1, estado: 'erro' });
  assert.equal(n, 2);
});

import { AVISO_PAGAMENTO_MS, avisoDePagamento, chaveCartao } from '../app/lib/ui.js';

test('aviso de pagamento: 5 s, texto certo e chave do cartão distingue pendente de pago', () => {
  assert.equal(AVISO_PAGAMENTO_MS, 5000);
  assert.equal(avisoDePagamento(true), 'Marcado como pago.');
  assert.equal(avisoDePagamento(false), 'Voltou para pendente.');
  const d = { de: 'u1', para: 'u2' };
  assert.notEqual(chaveCartao(d, true), chaveCartao(d, false));
  assert.equal(chaveCartao(d, true), chaveCartao({ de: 'u1', para: 'u2', ids: ['x'] }, true));
});

import { valorParaCopiar, linkPagar, AVISO_PIX } from '../app/lib/ui.js';

test('valorParaCopiar: centavos viram texto com vírgula, sem float', () => {
  assert.equal(valorParaCopiar(3250), '32,50');
  assert.equal(valorParaCopiar(5), '0,05');
  assert.equal(valorParaCopiar(100000), '1000,00');
  for (const ruim of [0, -1, 1.5, NaN, null, undefined, 'x']) assert.equal(valorParaCopiar(ruim), '0,00');
});

test('linkPagar e aviso do Pix: id escapado e texto exigido pela Tela 8', () => {
  assert.equal(linkPagar('g 1', 'p&2'), '/app/pagar/?id=g%201&p=p%262');
  assert.equal(AVISO_PIX('Zé'), 'O Pix vai direto de você para Zé. O Pagamos não recebe, não guarda nem repassa nada.');
});
