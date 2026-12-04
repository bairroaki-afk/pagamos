// Worker da rotina de fotos vencidas: o scheduled chama apagarFotosVencidas com DB e FOTOS,
// usa o horário agendado, loga só contagens e não tem rota pública.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../app/worker-fotos/index.js';

function criarBanco() {
  const raw = new DatabaseSync(':memory:');
  const pasta = new URL('../app/db/migrations/', import.meta.url);
  for (const arq of readdirSync(pasta).filter((a) => a.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(arq, pasta), 'utf8'));
  const stmt = (sql, params = []) => ({
    bind: (...p) => stmt(sql, p),
    all: async () => ({ results: raw.prepare(sql).all(...params).map((r) => ({ ...r })) }),
    _exec: () => ({ meta: { changes: Number(raw.prepare(sql).run(...params).changes) } }),
  });
  return {
    raw,
    prepare: (sql) => stmt(sql),
    batch: async (lista) => lista.map((s) => s._exec()),
  };
}

const CHAVE = 'fotos/g1/segredo-velha.jpg';

function cenario() {
  const db = criarBanco();
  db.raw.prepare('INSERT INTO usuarios (id, nome, email, criado_em) VALUES (?, ?, ?, ?)').run('ana', 'Ana Silva', 'ana@ex.com', '2025-01-01T00:00:00Z');
  db.raw.prepare("INSERT INTO grupos (id, nome, criado_por, criado_em) VALUES ('g1', 'G', 'ana', '2025-01-01T00:00:00Z')").run();
  const ins = db.raw.prepare('INSERT INTO despesas (id, grupo_id, pago_por, descricao, valor_centavos, foto_chave, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)');
  return { db, ins };
}

function capturarLogs() {
  const linhas = [];
  const orig = { log: console.log, error: console.error };
  console.log = (...a) => linhas.push(a.join(' '));
  console.error = (...a) => linhas.push(a.join(' '));
  return { linhas, restaurar: () => Object.assign(console, orig) };
}

function bucketFalso() {
  const apagadas = [];
  return { apagadas, delete: async (c) => { apagadas.push(c); } };
}

test('scheduled chama a rotina com DB e FOTOS, usando scheduledTime como "agora"', async () => {
  const { db, ins } = cenario();
  try {
    ins.run('velha', 'g1', 'ana', 'velha', 9001, CHAVE, '2025-11-01T10:00:00Z');
    ins.run('nova', 'g1', 'ana', 'nova', 4000, 'fotos/g1/nova.jpg', '2026-10-04T10:00:00Z');
  } catch (e) {
    assert.fail(`cenário não bate com o esquema das migrações: ${e.message}`);
  }
  const bucket = bucketFalso();
  const log = capturarLogs();
  try {
    await worker.scheduled({ scheduledTime: Date.parse('2026-12-04T06:00:00Z') }, { DB: db, FOTOS: bucket }, {});
  } finally {
    log.restaurar();
  }
  assert.deepEqual(bucket.apagadas, [CHAVE]);
  assert.equal(db.raw.prepare("SELECT foto_chave f FROM despesas WHERE id = 'velha'").get().f, null);
  assert.equal(db.raw.prepare("SELECT foto_chave f FROM despesas WHERE id = 'nova'").get().f, 'fotos/g1/nova.jpg');
});

test('o horário agendado decide o corte (a mesma foto de 2026-10 vence se o disparo for em 2027-11)', async () => {
  const { db, ins } = cenario();
  ins.run('nova', 'g1', 'ana', 'nova', 4000, 'fotos/g1/nova.jpg', '2026-10-04T10:00:00Z');
  const bucket = bucketFalso();
  const log = capturarLogs();
  try {
    await worker.scheduled({ scheduledTime: Date.parse('2026-12-04T06:00:00Z') }, { DB: db, FOTOS: bucket }, {});
    assert.deepEqual(bucket.apagadas, []);
    await worker.scheduled({ scheduledTime: Date.parse('2027-11-04T06:00:00Z') }, { DB: db, FOTOS: bucket }, {});
  } finally {
    log.restaurar();
  }
  assert.deepEqual(bucket.apagadas, ['fotos/g1/nova.jpg']);
});

test('log só com contagens: nunca a chave da foto nem dado pessoal', async () => {
  const { db, ins } = cenario();
  ins.run('velha', 'g1', 'ana', 'velha', 9001, CHAVE, '2025-11-01T10:00:00Z');
  const log = capturarLogs();
  try {
    await worker.scheduled({ scheduledTime: Date.parse('2026-12-04T06:00:00Z') }, { DB: db, FOTOS: bucketFalso() }, {});
  } finally {
    log.restaurar();
  }
  const tudo = log.linhas.join('\n');
  assert.match(tudo, /zeradas=1/);
  assert.match(tudo, /falhas=0/);
  assert.doesNotMatch(tudo, /segredo|fotos\/|ana@|Ana/);
});

test('falha do banco: loga mensagem fixa (sem detalhe) e propaga erro para o disparo constar como falho', async () => {
  const dbQuebrado = { prepare: () => { throw new Error('detalhe sensível: fotos/g1/x.jpg'); } };
  const log = capturarLogs();
  let erro;
  try {
    await worker.scheduled({ scheduledTime: Date.parse('2026-12-04T06:00:00Z') }, { DB: dbQuebrado, FOTOS: bucketFalso() }, {});
  } catch (e) {
    erro = e;
  } finally {
    log.restaurar();
  }
  assert.ok(erro, 'deveria lançar erro');
  assert.doesNotMatch(String(erro.message) + log.linhas.join('\n'), /sensível|fotos\//);
});

test('sem rota pública: qualquer requisição HTTP responde 404', async () => {
  const r = await worker.fetch(new Request('https://x.example/qualquer-coisa'), {}, {});
  assert.equal(r.status, 404);
});

test('arquivos do Worker: exemplo de configuração existe, com cron diário e marcador de ID, e não há wrangler.toml real', () => {
  const ex = readFileSync(new URL('../app/worker-fotos/wrangler.toml.exemplo', import.meta.url), 'utf8');
  assert.match(ex, /crons = \["0 6 \* \* \*"\]/);
  assert.match(ex, /<ID_DO_D1>/);
  assert.match(ex, /binding = "DB"/);
  assert.match(ex, /binding = "FOTOS"/);
  assert.equal(existsSync(new URL('../app/worker-fotos/wrangler.toml', import.meta.url)), false);
});
