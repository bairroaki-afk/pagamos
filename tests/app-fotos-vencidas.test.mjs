// apagarFotosVencidas com SQLite em memória + migrações reais (mesmo modelo de app-apagar-conta-banco.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { criarGrupo, lancarDespesa, apagarFotosVencidas } from '../app/lib/servico.js';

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

const AGORA = '2026-12-04T10:00:00Z';
const um = (db, sql, ...p) => db.raw.prepare(sql).get(...p);

/** ana e bia em g1. Despesas: velha (13 meses, com foto), nova (2 meses, com foto), semfoto (13 meses, sem foto). */
async function cenario() {
  const db = criarBanco();
  for (const u of ['ana', 'bia']) db.raw.prepare('INSERT INTO usuarios (id, nome, email, criado_em) VALUES (?, ?, ?, ?)').run(u, `Nome ${u}`, `${u}@ex.com`, '2025-01-01T00:00:00Z');
  await criarGrupo(db, { usuarioId: 'ana', nome: 'G', gerarId: () => 'g1', agora: '2025-01-01T00:00:00Z' });
  db.raw.prepare("INSERT INTO membros (grupo_id, usuario_id, papel, entrou_em) VALUES ('g1', 'bia', 'membro', '2025-01-01T00:00:00Z')").run();
  const d = (id, valorCentavos, fotoChave, agora) => {
    let i = 0;
    return lancarDespesa(db, { usuarioId: 'ana', grupoId: 'g1', descricao: id, valorCentavos, participantes: ['ana', 'bia'], fotoChave, gerarId: () => (i++ === 0 ? id : `${id}_p${i}`), agora });
  };
  await d('velha', 9001, 'fotos/g1/velha.jpg', '2025-11-01T10:00:00Z');
  await d('nova', 4000, 'fotos/g1/nova.jpg', '2026-10-04T10:00:00Z');
  await d('semfoto', 5000, undefined, '2025-11-01T10:00:00Z');
  return db;
}

function bucketFalso({ falha = false } = {}) {
  const apagadas = [];
  return {
    apagadas,
    delete: async (chave) => {
      if (falha) throw new Error('R2 fora do ar');
      apagadas.push(chave);
    },
  };
}

test('foto de 13 meses perde a chave e sai do bucket; a de 2 meses fica', async () => {
  const db = await cenario();
  const bucket = bucketFalso();
  const r = await apagarFotosVencidas(db, { agora: AGORA, bucket });
  assert.deepEqual(r, { zeradas: ['fotos/g1/velha.jpg'], falhas: 0 });
  assert.deepEqual(bucket.apagadas, ['fotos/g1/velha.jpg']);
  assert.equal(um(db, "SELECT foto_chave f FROM despesas WHERE id = 'velha'").f, null);
  assert.equal(um(db, "SELECT foto_chave f FROM despesas WHERE id = 'nova'").f, 'fotos/g1/nova.jpg');
});

test('despesa sem foto não muda', async () => {
  const db = await cenario();
  const antes = { ...um(db, "SELECT * FROM despesas WHERE id = 'semfoto'") };
  await apagarFotosVencidas(db, { agora: AGORA });
  assert.deepEqual({ ...um(db, "SELECT * FROM despesas WHERE id = 'semfoto'") }, antes);
});

test('valor, divisão e pagamentos da despesa vencida não mudam', async () => {
  const db = await cenario();
  const q = () => ({
    desp: um(db, "SELECT valor_centavos v, descricao, pago_por, criado_em, apagado_em FROM despesas WHERE id = 'velha'"),
    div: db.raw.prepare("SELECT usuario_id, valor_centavos FROM divisoes WHERE despesa_id = 'velha' ORDER BY 1").all().map((r) => ({ ...r })),
    pag: um(db, 'SELECT COUNT(*) n, SUM(valor_centavos) v FROM pagamentos'),
  });
  const antes = JSON.parse(JSON.stringify(q()));
  await apagarFotosVencidas(db, { agora: AGORA });
  assert.deepEqual(JSON.parse(JSON.stringify(q())), antes);
  assert.equal(antes.desp.v, 9001);
});

test('sem bucket só zera no banco; rodar de novo não acha mais nada', async () => {
  const db = await cenario();
  assert.deepEqual(await apagarFotosVencidas(db, { agora: AGORA }), { zeradas: ['fotos/g1/velha.jpg'], falhas: 0 });
  assert.deepEqual(await apagarFotosVencidas(db, { agora: AGORA }), { zeradas: [], falhas: 0 });
});

test('bucket que lança erro: falha contada, chave já zerada no banco, sem dado pessoal no log', async () => {
  const db = await cenario();
  const logs = [];
  const orig = console.error;
  console.error = (...a) => logs.push(a.join(' '));
  let r;
  try {
    r = await apagarFotosVencidas(db, { agora: AGORA, bucket: bucketFalso({ falha: true }) });
  } finally {
    console.error = orig;
  }
  assert.deepEqual(r, { zeradas: ['fotos/g1/velha.jpg'], falhas: 1 });
  assert.equal(um(db, "SELECT foto_chave f FROM despesas WHERE id = 'velha'").f, null);
  assert.equal(logs.length, 1);
  assert.doesNotMatch(logs[0], /ana|bia|g1|velha|R2 fora/);
});

test('limite respeitado, das mais antigas para as mais novas, e a próxima rodada pega o resto', async () => {
  const db = await cenario();
  db.raw.prepare("INSERT INTO despesas (id, grupo_id, pago_por, descricao, valor_centavos, foto_chave, criado_em) VALUES ('v2', 'g1', 'ana', 'v2', 100, 'fotos/g1/v2.jpg', '2025-10-01T10:00:00Z')").run();
  db.raw.prepare("INSERT INTO despesas (id, grupo_id, pago_por, descricao, valor_centavos, foto_chave, criado_em) VALUES ('v3', 'g1', 'ana', 'v3', 100, 'fotos/g1/v3.jpg', '2025-09-01T10:00:00Z')").run();
  const bucket = bucketFalso();
  const r1 = await apagarFotosVencidas(db, { agora: AGORA, limite: 2, bucket });
  assert.deepEqual(r1.zeradas, ['fotos/g1/v3.jpg', 'fotos/g1/v2.jpg']);
  assert.equal(um(db, "SELECT foto_chave f FROM despesas WHERE id = 'velha'").f, 'fotos/g1/velha.jpg');
  const r2 = await apagarFotosVencidas(db, { agora: AGORA, limite: 2, bucket });
  assert.deepEqual(r2.zeradas, ['fotos/g1/velha.jpg']);
  assert.equal(bucket.apagadas.length, 3);
});

test('prazo exato: 12 meses atrás ainda fica; um segundo antes vence', async () => {
  const db = await cenario();
  db.raw.prepare("UPDATE despesas SET criado_em = '2025-12-04T10:00:00Z' WHERE id = 'nova'").run();
  assert.deepEqual((await apagarFotosVencidas(db, { agora: AGORA })).zeradas, ['fotos/g1/velha.jpg']);
  db.raw.prepare("UPDATE despesas SET criado_em = '2025-12-04T09:59:59Z' WHERE id = 'nova'").run();
  assert.deepEqual((await apagarFotosVencidas(db, { agora: AGORA })).zeradas, ['fotos/g1/nova.jpg']);
});

test('29/02 menos 12 meses não estoura para 01/03 (limita ao fim do mês); prazo e data inválidos são recusados', async () => {
  const db = await cenario();
  // corte certo: 2027-02-28T10:00:00Z. A despesa é 2h depois e fica; com estouro o corte seria 01/03 e ela venceria.
  db.raw.prepare("UPDATE despesas SET criado_em = '2027-02-28T12:00:00Z' WHERE id = 'nova'").run();
  assert.deepEqual((await apagarFotosVencidas(db, { agora: '2028-02-29T10:00:00Z' })).zeradas, ['fotos/g1/velha.jpg']);
  await assert.rejects(() => apagarFotosVencidas(db, { agora: AGORA, meses: 0 }));
  await assert.rejects(() => apagarFotosVencidas(db, { agora: 'lixo' }));
});
