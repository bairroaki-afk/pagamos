import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatarCentavos, escaparHtml, estadoDaResposta, dataCurta, validarNomeGrupo, agruparDividas, fraseDivida,
  detalheDespesa, rotuloPessoas, chamarApi,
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
