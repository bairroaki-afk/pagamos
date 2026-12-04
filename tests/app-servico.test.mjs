import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  criarGrupo, criarConvite, entrarPorConvite, verConvite, lancarDespesa, marcarPago, apagarDespesa, apagarConta, ServicoError,
  salvarChavePix, apagarChavePix, lerChavePix, montarPixDoPagamento,
} from '../app/lib/servico.js';

// Adaptador mínimo com a forma do D1 (prepare().bind().run()/all()/first(), batch() em transação) sobre node:sqlite.
function criarBanco() {
  const raw = new DatabaseSync(':memory:');
  const pasta = new URL('../app/db/migrations/', import.meta.url);
  for (const arq of readdirSync(pasta).filter((a) => a.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(arq, pasta), 'utf8'));
  const stmt = (sql, params = []) => ({
    bind: (...p) => stmt(sql, p),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...params).changes) } }),
    all: async () => ({ results: raw.prepare(sql).all(...params).map((r) => ({ ...r })) }),
    first: async () => {
      const r = raw.prepare(sql).get(...params);
      return r ? { ...r } : null;
    },
    _exec: () => ({ meta: { changes: Number(raw.prepare(sql).run(...params).changes) } }),
  });
  return {
    raw,
    prepare: (sql) => stmt(sql),
    batch: async (lista) => {
      raw.exec('BEGIN');
      try {
        const out = lista.map((s) => s._exec());
        raw.exec('COMMIT');
        return out;
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

const T0 = '2026-12-03T10:00:00Z';
function usuario(db, id, nome = id, email = `${id}@ex.com`) {
  db.raw.prepare('INSERT INTO usuarios (id, nome, email, criado_em) VALUES (?, ?, ?, ?)').run(id, nome, email, T0);
}
const conta = (db, sql, ...p) => db.raw.prepare(sql).get(...p);
const falha = (codigo) => (e) => e instanceof ServicoError && e.codigo === codigo;

/** Grupo g1 com ana (dono), bia e caio (membros). */
async function cenario() {
  const db = criarBanco();
  ['ana', 'bia', 'caio', 'zeca'].forEach((u) => usuario(db, u));
  const { grupoId } = await criarGrupo(db, { usuarioId: 'ana', nome: 'Churrasco', gerarId: () => 'g1', agora: T0 });
  for (const [u, tk] of [['bia', 't'.repeat(22) + 'b'], ['caio', 't'.repeat(22) + 'c']]) {
    await criarConvite(db, { usuarioId: 'ana', grupoId, token: tk, agora: T0 });
    await entrarPorConvite(db, { usuarioId: u, token: tk, agora: '2026-12-03T11:00:00Z' });
  }
  return { db, grupoId };
}
let seq = 0;
const ids = () => `id${++seq}`;

test('criarGrupo: dono entra junto, na mesma operação', async () => {
  const db = criarBanco();
  usuario(db, 'ana');
  const { grupoId } = await criarGrupo(db, { usuarioId: 'ana', nome: '  Viagem  ', agora: T0 });
  assert.equal(conta(db, 'SELECT nome FROM grupos WHERE id = ?', grupoId).nome, 'Viagem');
  assert.equal(conta(db, 'SELECT papel FROM membros WHERE grupo_id = ?', grupoId).papel, 'dono');
  await assert.rejects(criarGrupo(db, { usuarioId: 'ana', nome: '   ' }), falha('invalido'));
  await assert.rejects(criarGrupo(db, { usuarioId: 'fantasma', nome: 'X' }), falha('sem_permissao'));
});

test('convite: uso único, vence e não vale para quem já está', async () => {
  const { db, grupoId } = await cenario();
  const tk = 'u'.repeat(22) + '1';
  await criarConvite(db, { usuarioId: 'ana', grupoId, token: tk, agora: T0, validadeMs: 3600_000 });
  assert.deepEqual(await entrarPorConvite(db, { usuarioId: 'zeca', token: tk, agora: '2026-12-03T10:30:00Z' }), { grupoId, jaMembro: false });
  await assert.rejects(entrarPorConvite(db, { usuarioId: 'zeca', token: tk, agora: '2026-12-03T10:31:00Z' }), falha('convite_invalido'));
  const tk2 = 'u'.repeat(22) + '2';
  await criarConvite(db, { usuarioId: 'ana', grupoId, token: tk2, agora: T0, validadeMs: 3600_000 });
  await assert.rejects(entrarPorConvite(db, { usuarioId: 'zeca', token: tk2, agora: '2026-12-03T11:00:00Z' }), falha('convite_invalido')); // venceu
  // quem não é do grupo não convida
  await assert.rejects(criarConvite(db, { usuarioId: 'zeca2', grupoId, token: 'x'.repeat(30) }), falha('sem_permissao'));
});

test('centavos não somem: R$ 100,00 em 3 = 3334 + 3333 + 3333, e pagamentos batem', async () => {
  const { db, grupoId } = await cenario();
  const r = await lancarDespesa(db, {
    usuarioId: 'ana', grupoId, descricao: 'Carne', valorCentavos: 10000, participantes: ['ana', 'bia', 'caio'], gerarId: ids, agora: T0,
  });
  const div = db.raw.prepare('SELECT usuario_id u, valor_centavos v FROM divisoes WHERE despesa_id = ? ORDER BY u').all(r.despesaId);
  assert.equal(div.reduce((s, d) => s + d.v, 0), 10000);
  assert.equal(div.find((d) => d.u === 'ana').v, 3334);
  const pg = db.raw.prepare('SELECT de, para, valor_centavos v, status FROM pagamentos WHERE despesa_id = ?').all(r.despesaId);
  assert.equal(pg.length, 2);
  assert.ok(pg.every((p) => p.para === 'ana' && p.status === 'pendente' && p.v === 3333));
  // 1 centavo para 2 pessoas: nada some
  const r2 = await lancarDespesa(db, { usuarioId: 'bia', grupoId, descricao: 'Bala', valorCentavos: 1, participantes: ['bia', 'caio'], gerarId: ids });
  const soma = conta(db, 'SELECT SUM(valor_centavos) s FROM divisoes WHERE despesa_id = ?', r2.despesaId).s;
  assert.equal(soma, 1);
});

test('quem não é do grupo (ou foi removido) não lança; participante de fora é recusado', async () => {
  const { db, grupoId } = await cenario();
  const base = { grupoId, descricao: 'X', valorCentavos: 1000, participantes: ['ana', 'bia'] };
  await assert.rejects(lancarDespesa(db, { ...base, usuarioId: 'zeca' }), falha('sem_permissao'));
  await assert.rejects(lancarDespesa(db, { ...base, usuarioId: 'ana', participantes: ['ana', 'zeca'] }), falha('invalido'));
  await assert.rejects(lancarDespesa(db, { ...base, usuarioId: 'ana', pagoPor: 'zeca' }), falha('sem_permissao'));
  await assert.rejects(lancarDespesa(db, { ...base, usuarioId: 'ana', valorCentavos: 10.5 }), falha('invalido'));
  db.raw.prepare("UPDATE membros SET removido_em = ? WHERE usuario_id = 'caio'").run(T0);
  await assert.rejects(lancarDespesa(db, { ...base, usuarioId: 'caio' }), falha('sem_permissao'));
  assert.equal(conta(db, 'SELECT COUNT(*) n FROM despesas').n, 0);
});

test('só quem recebe marca pago; quem deve não se autoconfirma; recebedor pode desfazer', async () => {
  const { db, grupoId } = await cenario();
  const r = await lancarDespesa(db, { usuarioId: 'ana', grupoId, descricao: 'Gás', valorCentavos: 3000, participantes: ['ana', 'bia', 'caio'], gerarId: ids });
  const pgBia = r.pagamentos.find((p) => p.de === 'bia');
  const idBia = conta(db, "SELECT id FROM pagamentos WHERE de = 'bia'").id;
  assert.ok(pgBia);
  await assert.rejects(marcarPago(db, { usuarioId: 'bia', grupoId, pagamentoId: idBia }), falha('sem_permissao'));
  await assert.rejects(marcarPago(db, { usuarioId: 'caio', grupoId, pagamentoId: idBia }), falha('sem_permissao'));
  await assert.rejects(marcarPago(db, { usuarioId: 'zeca', grupoId, pagamentoId: idBia }), falha('sem_permissao'));
  await marcarPago(db, { usuarioId: 'ana', grupoId, pagamentoId: idBia, agora: T0 });
  const p = conta(db, 'SELECT status, marcado_em, marcado_por FROM pagamentos WHERE id = ?', idBia);
  assert.deepEqual({ ...p }, { status: 'pago', marcado_em: T0, marcado_por: 'ana' });
  await marcarPago(db, { usuarioId: 'ana', grupoId, pagamentoId: idBia, pago: false });
  assert.equal(conta(db, 'SELECT status FROM pagamentos WHERE id = ?', idBia).status, 'pendente');
  await assert.rejects(marcarPago(db, { usuarioId: 'ana', grupoId, pagamentoId: 'nao-existe' }), falha('nao_encontrado'));
});

test('despesa gravada inteira ou nada: falha no meio não deixa despesa sem partes', async () => {
  const { db, grupoId } = await cenario();
  // gerarId constante: o 2º pagamento repete o id do 1º e quebra no fim do batch
  await assert.rejects(
    lancarDespesa(db, { usuarioId: 'ana', grupoId, descricao: 'Quebra', valorCentavos: 3000, participantes: ['ana', 'bia', 'caio'], gerarId: () => 'igual' }),
  );
  for (const t of ['despesas', 'divisoes', 'pagamentos']) assert.equal(conta(db, `SELECT COUNT(*) n FROM ${t}`).n, 0, t);
});

test('apagar despesa: lançador ou dono; some com os pagamentos; devolve a foto; bloqueia se já pago', async () => {
  const { db, grupoId } = await cenario();
  const mk = (usuarioId, fotoChave) =>
    lancarDespesa(db, { usuarioId, grupoId, descricao: 'D', valorCentavos: 2000, participantes: ['ana', 'bia', 'caio'], fotoChave, gerarId: ids });
  const d1 = await mk('bia', 'fotos/g1/a.jpg');
  await assert.rejects(apagarDespesa(db, { usuarioId: 'caio', grupoId, despesaId: d1.despesaId }), falha('sem_permissao'));
  const r = await apagarDespesa(db, { usuarioId: 'bia', grupoId, despesaId: d1.despesaId, agora: T0 });
  assert.deepEqual(r.fotosParaRemover, ['fotos/g1/a.jpg']);
  assert.equal(conta(db, 'SELECT COUNT(*) n FROM pagamentos WHERE despesa_id = ?', d1.despesaId).n, 0);
  assert.equal(conta(db, 'SELECT foto_chave f FROM despesas WHERE id = ?', d1.despesaId).f, null);
  await assert.rejects(apagarDespesa(db, { usuarioId: 'bia', grupoId, despesaId: d1.despesaId }), falha('sem_permissao')); // já apagada
  // dono apaga a de outro
  const d2 = await mk('caio');
  await apagarDespesa(db, { usuarioId: 'ana', grupoId, despesaId: d2.despesaId });
  // com pagamento já pago, ninguém apaga
  const d3 = await mk('caio');
  const pid = conta(db, "SELECT id FROM pagamentos WHERE despesa_id = ? AND de = 'ana'", d3.despesaId).id;
  await marcarPago(db, { usuarioId: 'caio', grupoId, pagamentoId: pid });
  await assert.rejects(apagarDespesa(db, { usuarioId: 'caio', grupoId, despesaId: d3.despesaId }), falha('sem_permissao'));
});

test('apagar conta: anonimiza, apaga Pix, devolve fotos, passa dono e mantém a soma', async () => {
  const { db, grupoId } = await cenario();
  db.raw.prepare('INSERT INTO chaves_pix (usuario_id, chave, atualizado_em) VALUES (?, ?, ?)').run('ana', 'ana@ex.com', T0);
  const d = await lancarDespesa(db, {
    usuarioId: 'ana', grupoId, descricao: 'Mercado', valorCentavos: 9999, participantes: ['ana', 'bia', 'caio'], fotoChave: 'fotos/g1/m.jpg', gerarId: ids,
  });
  const somaAntes = conta(db, 'SELECT SUM(valor_centavos) s FROM divisoes WHERE despesa_id = ?', d.despesaId).s;
  const r = await apagarConta(db, { usuarioId: 'ana', agora: '2026-12-04T00:00:00Z' });
  assert.deepEqual(r.fotosParaRemover, ['fotos/g1/m.jpg']);
  const u = conta(db, "SELECT nome, email, apagado_em a FROM usuarios WHERE id = 'ana'");
  assert.deepEqual({ ...u }, { nome: 'Ex-membro', email: null, a: '2026-12-04T00:00:00Z' });
  assert.equal(conta(db, 'SELECT COUNT(*) n FROM chaves_pix').n, 0);
  assert.equal(conta(db, 'SELECT foto_chave f FROM despesas WHERE id = ?', d.despesaId).f, null);
  assert.equal(conta(db, 'SELECT valor_centavos v FROM despesas WHERE id = ?', d.despesaId).v, 9999);
  assert.equal(conta(db, 'SELECT SUM(valor_centavos) s FROM divisoes WHERE despesa_id = ?', d.despesaId).s, somaAntes);
  assert.equal(conta(db, "SELECT removido_em r FROM membros WHERE usuario_id = 'ana'").r !== null, true);
  // bia entrou antes de caio: vira dona
  assert.equal(conta(db, "SELECT papel FROM membros WHERE usuario_id = 'bia'").papel, 'dono');
  // pagamentos pendentes continuam, agora com "Ex-membro" como recebedor; o dono (bia) pode marcar pago
  const pid = conta(db, "SELECT id FROM pagamentos WHERE de = 'caio'").id;
  await assert.rejects(marcarPago(db, { usuarioId: 'caio', grupoId, pagamentoId: pid }), falha('sem_permissao'));
  await marcarPago(db, { usuarioId: 'bia', grupoId, pagamentoId: pid });
  assert.equal(conta(db, 'SELECT status FROM pagamentos WHERE id = ?', pid).status, 'pago');
  // ex-membro não lança mais; repetir não quebra
  await assert.rejects(lancarDespesa(db, { usuarioId: 'ana', grupoId, descricao: 'X', valorCentavos: 100, participantes: ['bia'] }), falha('sem_permissao'));
  assert.deepEqual(await apagarConta(db, { usuarioId: 'ana' }), { fotosParaRemover: [] });
});

test('apagar conta do único membro apaga o grupo e devolve as fotos dele', async () => {
  const db = criarBanco();
  usuario(db, 'sol');
  const { grupoId } = await criarGrupo(db, { usuarioId: 'sol', nome: 'Solo', gerarId: () => 'gs', agora: T0 });
  await lancarDespesa(db, { usuarioId: 'sol', grupoId, descricao: 'Café', valorCentavos: 500, participantes: ['sol'], fotoChave: 'fotos/gs/c.jpg', gerarId: ids });
  const r = await apagarConta(db, { usuarioId: 'sol' });
  assert.deepEqual(r.fotosParaRemover, ['fotos/gs/c.jpg']);
  for (const t of ['grupos', 'membros', 'despesas', 'divisoes']) assert.equal(conta(db, `SELECT COUNT(*) n FROM ${t}`).n, 0, t);
  assert.equal(conta(db, "SELECT nome FROM usuarios WHERE id = 'sol'").nome, 'Ex-membro');
});

test('foto: a chave precisa estar no prefixo do próprio grupo (não anexa foto de outro grupo)', async () => {
  const { db, grupoId } = await cenario();
  const base = { usuarioId: 'ana', grupoId, descricao: 'F', valorCentavos: 1000, participantes: ['ana', 'bia'], gerarId: ids };
  for (const f of ['fotos/outro/x.jpg', 'fotos/g1/../outro/x.jpg', 'fotos/g1/', 'x.jpg', 42]) {
    await assert.rejects(lancarDespesa(db, { ...base, fotoChave: f }), falha('invalido'), String(f));
  }
  await lancarDespesa(db, { ...base, fotoChave: 'fotos/g1/ok.jpg' });
  assert.equal(conta(db, 'SELECT COUNT(*) n FROM despesas').n, 1);
});

test('foto de uso único: a segunda despesa com a mesma chave é recusada (conflito) e nada é gravado', async () => {
  const { db, grupoId } = await cenario();
  const base = { usuarioId: 'ana', grupoId, descricao: 'F', valorCentavos: 1000, participantes: ['ana', 'bia'], gerarId: ids, fotoChave: 'fotos/g1/uma.jpg' };
  await lancarDespesa(db, base);
  await assert.rejects(lancarDespesa(db, { ...base, usuarioId: 'bia' }), falha('conflito'));
  assert.equal(conta(db, 'SELECT COUNT(*) n FROM despesas').n, 1);
  // sem foto não conflita
  await lancarDespesa(db, { ...base, fotoChave: null });
  await lancarDespesa(db, { ...base, fotoChave: null });
  assert.equal(conta(db, 'SELECT COUNT(*) n FROM despesas').n, 3);
});

test('foto de uso único: o índice único do banco barra a mesma chave mesmo sem passar pelo serviço', async () => {
  const { db, grupoId } = await cenario();
  const base = { usuarioId: 'ana', grupoId, descricao: 'F', valorCentavos: 1000, participantes: ['ana', 'bia'], gerarId: ids, fotoChave: 'fotos/g1/corrida.jpg' };
  await lancarDespesa(db, base);
  assert.throws(
    () => db.raw.prepare("INSERT INTO despesas (id, grupo_id, pago_por, descricao, valor_centavos, foto_chave, criado_em) VALUES ('x', ?, 'ana', 'd', 100, 'fotos/g1/corrida.jpg', ?)").run(grupoId, T0),
    /UNIQUE/,
  );
});

test('foto de uso único: depois de apagar a despesa a chave pode voltar a ser usada (decisão: o objeto já saiu do R2)', async () => {
  const { db, grupoId } = await cenario();
  const base = { usuarioId: 'ana', grupoId, descricao: 'F', valorCentavos: 1000, participantes: ['ana', 'bia'], gerarId: ids, fotoChave: 'fotos/g1/volta.jpg' };
  const d = await lancarDespesa(db, base);
  const r = await apagarDespesa(db, { usuarioId: 'ana', grupoId, despesaId: d.despesaId });
  assert.deepEqual(r.fotosParaRemover, ['fotos/g1/volta.jpg']);
  // aceito: a chave fica livre; na prática o upload gera chave nova (aleatória) a cada foto, então não há reuso real
  await lancarDespesa(db, base);
  assert.equal(conta(db, 'SELECT COUNT(*) n FROM despesas WHERE foto_chave IS NOT NULL').n, 1);
});

test('verConvite: mostra grupo e primeiro nome de quem convidou, sem consumir o convite', async () => {
  const db = criarBanco();
  usuario(db, 'ana', 'Ana Souza', 'ana@ex.com');
  usuario(db, 'bia');
  const { grupoId } = await criarGrupo(db, { usuarioId: 'ana', nome: 'Churrasco', agora: T0 });
  const tk = 'v'.repeat(22) + '1';
  await criarConvite(db, { usuarioId: 'ana', grupoId, token: tk, agora: T0 });
  const v = await verConvite(db, { usuarioId: 'bia', token: tk, agora: '2026-12-03T11:00:00Z' });
  assert.deepEqual(v, { grupoNome: 'Churrasco', convidadoPor: 'Ana', jaMembro: false });
  assert.equal(JSON.stringify(v).includes('ana@ex.com'), false);
  assert.equal(conta(db, 'SELECT usado_em FROM convites WHERE token = ?', tk).usado_em, null);
  assert.equal((await verConvite(db, { usuarioId: 'ana', token: tk, agora: '2026-12-03T11:00:00Z' })).jaMembro, true);
});

test('verConvite: inexistente, vencido e já usado = convite_invalido; usuário desconhecido = sem_permissao', async () => {
  const db = criarBanco();
  ['ana', 'bia', 'caio'].forEach((u) => usuario(db, u));
  const { grupoId } = await criarGrupo(db, { usuarioId: 'ana', nome: 'G', agora: T0 });
  const tk = 'w'.repeat(22) + '1';
  await criarConvite(db, { usuarioId: 'ana', grupoId, token: tk, agora: T0, validadeMs: 3600_000 });
  await assert.rejects(verConvite(db, { usuarioId: 'bia', token: 'nao-existe', agora: T0 }), falha('convite_invalido'));
  await assert.rejects(verConvite(db, { usuarioId: 'bia', token: tk, agora: '2026-12-04T00:00:00Z' }), falha('convite_invalido'));
  await entrarPorConvite(db, { usuarioId: 'bia', token: tk, agora: '2026-12-03T10:30:00Z' });
  await assert.rejects(verConvite(db, { usuarioId: 'caio', token: tk, agora: '2026-12-03T10:40:00Z' }), falha('convite_invalido'));
  await assert.rejects(verConvite(db, { usuarioId: 'fantasma', token: tk, agora: T0 }), falha('sem_permissao'));
});

test('recebedor virou Ex-membro: o dono do grupo marca como pago (e desfaz); membro comum e o devedor não', async () => {
  const { db, grupoId } = await cenario(); // ana é dono; bia e caio são membros
  await lancarDespesa(db, { usuarioId: 'bia', grupoId, descricao: 'Pizza', valorCentavos: 4000, participantes: ['ana', 'bia', 'caio'], gerarId: ids });
  const pid = conta(db, "SELECT id FROM pagamentos WHERE de = 'caio' AND para = 'bia'").id;
  // com bia ainda ativa, o dono NÃO pode marcar no lugar dela
  await assert.rejects(marcarPago(db, { usuarioId: 'ana', grupoId, pagamentoId: pid }), falha('sem_permissao'));
  await apagarConta(db, { usuarioId: 'bia', agora: '2026-12-04T00:00:00Z' });
  await assert.rejects(marcarPago(db, { usuarioId: 'caio', grupoId, pagamentoId: pid }), falha('sem_permissao')); // devedor
  await assert.rejects(marcarPago(db, { usuarioId: 'zeca', grupoId, pagamentoId: pid }), falha('sem_permissao')); // de fora
  assert.equal(conta(db, 'SELECT status FROM pagamentos WHERE id = ?', pid).status, 'pendente');
  const r = await marcarPago(db, { usuarioId: 'ana', grupoId, pagamentoId: pid, agora: T0 });
  assert.deepEqual(r, { alterado: true, status: 'pago' });
  assert.equal(conta(db, 'SELECT marcado_por m FROM pagamentos WHERE id = ?', pid).m, 'ana');
  assert.equal((await marcarPago(db, { usuarioId: 'ana', grupoId, pagamentoId: pid, pago: false })).status, 'pendente');
});

test('dono que passou o papel deixa de poder marcar pagamento de Ex-membro; o novo dono pode', async () => {
  const { db, grupoId } = await cenario();
  await lancarDespesa(db, { usuarioId: 'bia', grupoId, descricao: 'Pizza', valorCentavos: 4000, participantes: ['bia', 'caio'], gerarId: ids });
  const pid = conta(db, "SELECT id FROM pagamentos WHERE para = 'bia'").id;
  await apagarConta(db, { usuarioId: 'bia', agora: '2026-12-04T00:00:00Z' });
  await apagarConta(db, { usuarioId: 'ana', agora: '2026-12-04T00:00:00Z' }); // o papel passa a caio, o único ativo que sobrou
  await assert.rejects(marcarPago(db, { usuarioId: 'ana', grupoId, pagamentoId: pid }), falha('sem_permissao'));
  assert.equal((await marcarPago(db, { usuarioId: 'caio', grupoId, pagamentoId: pid, agora: T0 })).status, 'pago');
});

// ---- Chave Pix e Pix Copia e Cola (Tela 8) ----
const CPF = '12345678909';

async function comDivida() {
  const { db, grupoId } = await cenario();
  await lancarDespesa(db, { usuarioId: 'ana', grupoId, descricao: 'Carne', valorCentavos: 10000, participantes: ['ana', 'bia', 'caio'], gerarId: ids, agora: T0 });
  const pg = (de) => conta(db, "SELECT id FROM pagamentos WHERE de = ? AND para = 'ana'", de).id;
  return { db, grupoId, pg };
}

test('chave Pix: salva só a própria, valida, troca e apaga', async () => {
  const { db } = await cenario();
  assert.deepEqual(await lerChavePix(db, { usuarioId: 'ana' }), { chave: null });
  assert.deepEqual(await salvarChavePix(db, { usuarioId: 'ana', chave: ` ${CPF} `, agora: T0 }), { chave: CPF });
  await salvarChavePix(db, { usuarioId: 'ana', chave: 'ana@ex.com', agora: T0 });
  assert.equal(conta(db, 'SELECT COUNT(*) n FROM chaves_pix').n, 1, 'trocar não duplica');
  assert.equal((await lerChavePix(db, { usuarioId: 'ana' })).chave, 'ana@ex.com');
  assert.equal((await lerChavePix(db, { usuarioId: 'bia' })).chave, null, 'a chave da Ana não aparece para a Bia');
  for (const ruim of ['', '   ', '123', 'abc', 'a@b', undefined, null, 42, {}]) {
    await assert.rejects(salvarChavePix(db, { usuarioId: 'bia', chave: ruim }), falha('invalido'), String(ruim));
  }
  assert.equal(conta(db, 'SELECT COUNT(*) n FROM chaves_pix WHERE usuario_id = ?', 'bia').n, 0);
  await assert.rejects(salvarChavePix(db, { usuarioId: 'fantasma', chave: CPF }), falha('sem_permissao'));
  assert.deepEqual(await apagarChavePix(db, { usuarioId: 'ana' }), { apagada: true });
  assert.deepEqual(await apagarChavePix(db, { usuarioId: 'ana' }), { apagada: false });
  assert.equal(conta(db, 'SELECT COUNT(*) n FROM chaves_pix').n, 0);
});

test('Pix do pagamento: só quem deve, só membro; valor em centavos inteiros e chave do recebedor', async () => {
  const { db, grupoId, pg } = await comDivida();
  await salvarChavePix(db, { usuarioId: 'ana', chave: CPF, agora: T0 });
  const r = await montarPixDoPagamento(db, { usuarioId: 'bia', grupoId, pagamentoId: pg('bia') });
  assert.equal(r.valorCentavos, 3333);
  assert.equal(r.recebedorNome, 'ana');
  assert.match(r.copiaECola, /^000201/);
  assert.ok(r.copiaECola.includes('br.gov.bcb.pix0111' + CPF), 'usa a chave da Ana');
  assert.ok(r.copiaECola.includes('540533.33'), 'valor 33,33 em centavos exatos');
  assert.ok(r.copiaECola.includes('5903ana'));
  // quem recebe, outro devedor e quem é de fora não montam o Pix desta dívida
  await assert.rejects(montarPixDoPagamento(db, { usuarioId: 'ana', grupoId, pagamentoId: pg('bia') }), falha('sem_permissao'));
  await assert.rejects(montarPixDoPagamento(db, { usuarioId: 'caio', grupoId, pagamentoId: pg('bia') }), falha('sem_permissao'));
  await assert.rejects(montarPixDoPagamento(db, { usuarioId: 'zeca', grupoId, pagamentoId: pg('bia') }), falha('sem_permissao'));
  await assert.rejects(montarPixDoPagamento(db, { usuarioId: 'bia', grupoId, pagamentoId: 'nao-existe' }), falha('nao_encontrado'));
  await assert.rejects(montarPixDoPagamento(db, { usuarioId: 'bia', grupoId: 'nao-existe', pagamentoId: pg('bia') }), falha('nao_encontrado'));
  // ex-membro (saiu do grupo) não monta
  db.raw.prepare("UPDATE membros SET removido_em = ? WHERE usuario_id = 'bia'").run(T0);
  await assert.rejects(montarPixDoPagamento(db, { usuarioId: 'bia', grupoId, pagamentoId: pg('bia') }), falha('sem_permissao'));
});

test('Pix do pagamento: soma as dívidas pendentes do par e ignora as já pagas', async () => {
  const { db, grupoId, pg } = await comDivida();
  await lancarDespesa(db, { usuarioId: 'ana', grupoId, descricao: 'Gás', valorCentavos: 1001, participantes: ['ana', 'bia'], gerarId: ids, agora: T0 });
  await salvarChavePix(db, { usuarioId: 'ana', chave: CPF, agora: T0 });
  const primeiro = conta(db, "SELECT id, valor_centavos v FROM pagamentos WHERE de = 'bia' ORDER BY rowid LIMIT 1");
  const total = db.raw.prepare("SELECT SUM(valor_centavos) s FROM pagamentos WHERE de = 'bia'").get().s;
  assert.equal((await montarPixDoPagamento(db, { usuarioId: 'bia', grupoId, pagamentoId: primeiro.id })).valorCentavos, total);
  await marcarPago(db, { usuarioId: 'ana', grupoId, pagamentoId: pg('bia') === primeiro.id ? pg('bia') : primeiro.id, agora: T0 });
  const outro = conta(db, "SELECT id, valor_centavos v FROM pagamentos WHERE de = 'bia' AND status = 'pendente'");
  const r = await montarPixDoPagamento(db, { usuarioId: 'bia', grupoId, pagamentoId: outro.id });
  assert.equal(r.valorCentavos, outro.v, 'só o que falta pagar');
});

test('Pix do pagamento: pagamento já pago = erro ja_pago', async () => {
  const { db, grupoId, pg } = await comDivida();
  await salvarChavePix(db, { usuarioId: 'ana', chave: CPF, agora: T0 });
  await marcarPago(db, { usuarioId: 'ana', grupoId, pagamentoId: pg('bia'), agora: T0 });
  await assert.rejects(montarPixDoPagamento(db, { usuarioId: 'bia', grupoId, pagamentoId: pg('bia') }), falha('ja_pago'));
});

test('Pix do pagamento: recebedor sem chave, apagado ou com chave fora do padrão = copiaECola null, valor mantido', async () => {
  const { db, grupoId, pg } = await comDivida();
  const sem = await montarPixDoPagamento(db, { usuarioId: 'bia', grupoId, pagamentoId: pg('bia') });
  assert.deepEqual(sem, { valorCentavos: 3333, recebedorNome: 'ana', copiaECola: null });
  // chave antiga inválida gravada direto no banco: não quebra a tela
  db.raw.prepare("INSERT INTO chaves_pix (usuario_id, chave, atualizado_em) VALUES ('ana', 'lixo', ?)").run(T0);
  assert.equal((await montarPixDoPagamento(db, { usuarioId: 'bia', grupoId, pagamentoId: pg('bia') })).copiaECola, null);
  // recebedor apagou a conta: vira Ex-membro e a chave já foi apagada
  await salvarChavePix(db, { usuarioId: 'ana', chave: CPF, agora: T0 });
  await apagarConta(db, { usuarioId: 'ana', agora: '2026-12-04T00:00:00Z' });
  const ex = await montarPixDoPagamento(db, { usuarioId: 'bia', grupoId, pagamentoId: pg('bia') });
  assert.deepEqual(ex, { valorCentavos: 3333, recebedorNome: 'Ex-membro', copiaECola: null });
});

test('Pix do pagamento: nome com acento e caracteres fora do padrão é normalizado (sem inventar dados)', async () => {
  const { db, grupoId, pg } = await comDivida();
  db.raw.prepare("UPDATE usuarios SET nome = 'José Conceição da Silva Sauro' WHERE id = 'ana'").run();
  await salvarChavePix(db, { usuarioId: 'ana', chave: CPF, agora: T0 });
  const r = await montarPixDoPagamento(db, { usuarioId: 'bia', grupoId, pagamentoId: pg('bia') });
  assert.equal(r.recebedorNome, 'José Conceição da Silva Sauro');
  assert.ok(r.copiaECola.includes('5925Jose Conceicao da Silva S'));
  assert.ok(r.copiaECola.includes('6006BRASIL'));
});

test('apagarConta continua apagando a chave Pix (e a chave de outra pessoa fica)', async () => {
  const { db } = await cenario();
  await salvarChavePix(db, { usuarioId: 'bia', chave: CPF, agora: T0 });
  await salvarChavePix(db, { usuarioId: 'caio', chave: 'caio@ex.com', agora: T0 });
  await apagarConta(db, { usuarioId: 'bia', agora: '2026-12-04T00:00:00Z' });
  assert.equal(conta(db, "SELECT COUNT(*) n FROM chaves_pix WHERE usuario_id = 'bia'").n, 0);
  assert.equal(conta(db, "SELECT COUNT(*) n FROM chaves_pix WHERE usuario_id = 'caio'").n, 1);
});
