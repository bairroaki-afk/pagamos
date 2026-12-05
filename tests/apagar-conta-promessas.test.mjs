// Promessas da tela "Apagar minha conta" (src/pages/app/apagar-conta.astro), conferidas uma a uma contra apagarConta
// (app/lib/servico.js) rodando de verdade em SQLite em memória com as migrações reais.
// A lista de promessas é lida da própria tela: promessa nova na tela sem checagem aqui reprova o teste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { criarGrupo, criarConvite, entrarPorConvite, lancarDespesa, apagarConta, salvarChavePix } from '../app/lib/servico.js';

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
const T1 = '2026-12-03T11:00:00Z';
const T2 = '2026-12-04T09:00:00Z';
const um = (db, sql, ...p) => db.raw.prepare(sql).get(...p);
const todos = (db, sql, ...p) => db.raw.prepare(sql).all(...p);
const tk = (c) => 't'.repeat(21) + c + 'x';

/**
 * ana: dona de g1 (com bia e caio, caio entrou antes de bia) e dona de g2 (sozinha). Também é membro comum de g3 (dono: bia).
 * Ana tem Pix, convite usado, convite não usado e despesas com foto em g1, g2 e g3. Bia tem uma despesa com foto em g1.
 */
async function cenario() {
  const db = criarBanco();
  for (const u of ['ana', 'bia', 'caio']) db.raw.prepare('INSERT INTO usuarios (id, nome, email, criado_em) VALUES (?, ?, ?, ?)').run(u, `Nome ${u}`, `${u}@ex.com`, T0);
  await criarGrupo(db, { usuarioId: 'ana', nome: 'Churrasco', gerarId: () => 'g1', agora: T0 });
  await criarGrupo(db, { usuarioId: 'ana', nome: 'Sozinha', gerarId: () => 'g2', agora: T0 });
  await criarGrupo(db, { usuarioId: 'bia', nome: 'Da Bia', gerarId: () => 'g3', agora: T0 });
  await criarConvite(db, { usuarioId: 'ana', grupoId: 'g1', token: tk('c'), agora: T0 });
  await entrarPorConvite(db, { usuarioId: 'caio', token: tk('c'), agora: T0 });
  await criarConvite(db, { usuarioId: 'ana', grupoId: 'g1', token: tk('b'), agora: T0 });
  await entrarPorConvite(db, { usuarioId: 'bia', token: tk('b'), agora: T1 });
  await criarConvite(db, { usuarioId: 'bia', grupoId: 'g3', token: tk('a'), agora: T0 });
  await entrarPorConvite(db, { usuarioId: 'ana', token: tk('a'), agora: T1 });
  await criarConvite(db, { usuarioId: 'ana', grupoId: 'g1', token: tk('n'), agora: T0 }); // não usado
  await criarConvite(db, { usuarioId: 'bia', grupoId: 'g1', token: tk('o'), agora: T0 }); // de outra pessoa, não usado
  await salvarChavePix(db, { usuarioId: 'ana', chave: 'ana@exemplo.com.br', agora: T0 });
  await salvarChavePix(db, { usuarioId: 'bia', chave: 'bia@exemplo.com.br', agora: T0 });
  const d = (n, grupoId, usuarioId, valorCentavos, participantes, fotoChave) => {
    let i = 0;
    return lancarDespesa(db, { usuarioId, grupoId, descricao: n, valorCentavos, participantes, fotoChave, gerarId: () => (i++ === 0 ? n : n + '_p' + i), agora: T1 });
  };
  await d('d_ana_g1', 'g1', 'ana', 9000, ['ana', 'bia', 'caio'], 'fotos/g1/a1.jpg');
  await d('d_bia_g1', 'g1', 'bia', 6000, ['ana', 'bia'], 'fotos/g1/b1.jpg');
  await d('d_ana_g2', 'g2', 'ana', 1000, ['ana'], 'fotos/g2/a2.jpg');
  await d('d_ana_g3', 'g3', 'ana', 4000, ['ana', 'bia'], 'fotos/g3/a3.jpg');
  // dani já saiu de g2, mas a foto que ela enviou continua lá: só a varredura do grupo apagado a alcança.
  db.raw.prepare('INSERT INTO usuarios (id, nome, email, criado_em) VALUES (?, ?, ?, ?)').run('dani', 'Nome dani', 'dani@ex.com', T0);
  await criarConvite(db, { usuarioId: 'ana', grupoId: 'g2', token: tk('d'), agora: T0 });
  await entrarPorConvite(db, { usuarioId: 'dani', token: tk('d'), agora: T0 });
  await d('d_dani_g2', 'g2', 'dani', 500, ['dani', 'ana'], 'fotos/g2/d2.jpg');
  db.raw.prepare("UPDATE membros SET removido_em = ? WHERE grupo_id = 'g2' AND usuario_id = 'dani'").run(T1);
  return db;
}


const TELA = readFileSync(new URL('../src/pages/app/apagar-conta.astro', import.meta.url), 'utf8');
const promessasDaTela = [...TELA.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]);

// Cada promessa da tela: trecho único do texto + checagem contra o banco depois de apagarConta('ana').
const CHECAGENS = [
  ['Seu nome vira "Ex-membro"', async (db) => {
    assert.equal(um(db, "SELECT nome FROM usuarios WHERE id = 'ana'").nome, 'Ex-membro');
    assert.equal(um(db, "SELECT nome FROM usuarios WHERE id = 'bia'").nome, 'Nome bia');
  }],
  ['e-mail é apagado', async (db) => {
    assert.equal(um(db, "SELECT email FROM usuarios WHERE id = 'ana'").email, null);
    assert.equal(um(db, "SELECT email FROM usuarios WHERE id = 'bia'").email, 'bia@ex.com');
  }],
  ['chave Pix é apagada', async (db) => {
    assert.equal(um(db, "SELECT COUNT(*) n FROM chaves_pix WHERE usuario_id = 'ana'").n, 0);
    assert.equal(um(db, "SELECT COUNT(*) n FROM chaves_pix WHERE usuario_id = 'bia'").n, 1);
  }],
  ['fotos de cupom que você enviou são apagadas', async (db, r) => {
    assert.equal(um(db, "SELECT COUNT(*) n FROM despesas WHERE pago_por = 'ana' AND foto_chave IS NOT NULL").n, 0);
    for (const c of ['fotos/g1/a1.jpg', 'fotos/g3/a3.jpg']) assert.ok(r.fotosParaRemover.includes(c), `chave ${c} deve ir para o R2 apagar`);
    assert.equal(um(db, "SELECT foto_chave f FROM despesas WHERE id = 'd_bia_g1'").f, 'fotos/g1/b1.jpg', 'foto de outra pessoa não é tocada');
  }],
  ['convites que você criou e ninguém usou são apagados', async (db) => {
    assert.equal(um(db, "SELECT COUNT(*) n FROM convites WHERE criado_por = 'ana' AND usado_em IS NULL").n, 0);
    assert.equal(um(db, 'SELECT COUNT(*) n FROM convites WHERE token = ?', tk('o')).n, 1, 'convite de outra pessoa continua');
  }],
  ['Você sai de todos os grupos', async (db) => {
    assert.equal(um(db, "SELECT COUNT(*) n FROM membros WHERE usuario_id = 'ana' AND removido_em IS NULL").n, 0);
  }],
  ['continuam, com o seu nome como "Ex-membro"', async (db) => {
    assert.equal(um(db, "SELECT COUNT(*) n FROM despesas WHERE id IN ('d_ana_g1','d_bia_g1','d_ana_g3')").n, 3);
    assert.equal(um(db, "SELECT COUNT(*) n FROM divisoes WHERE despesa_id = 'd_ana_g1'").n, 3);
    assert.equal(um(db, "SELECT u.nome FROM despesas d JOIN usuarios u ON u.id = d.pago_por WHERE d.id = 'd_ana_g1'").nome, 'Ex-membro');
  }],
  ['o papel passa ao membro mais antigo', async (db) => {
    assert.equal(um(db, "SELECT papel FROM membros WHERE grupo_id = 'g1' AND usuario_id = 'caio'").papel, 'dono', 'caio entrou antes de bia');
    assert.equal(um(db, "SELECT papel FROM membros WHERE grupo_id = 'g1' AND usuario_id = 'bia'").papel, 'membro');
  }],
  ['o grupo inteiro é apagado, com as despesas e as fotos', async (db, r) => {
    assert.equal(um(db, "SELECT COUNT(*) n FROM grupos WHERE id = 'g2'").n, 0);
    assert.equal(um(db, "SELECT COUNT(*) n FROM despesas WHERE grupo_id = 'g2'").n, 0);
    for (const c of ['fotos/g2/a2.jpg', 'fotos/g2/d2.jpg']) assert.ok(r.fotosParaRemover.includes(c), `foto ${c} do grupo apagado vai para o R2 apagar`);
    assert.equal(um(db, "SELECT COUNT(*) n FROM grupos WHERE id IN ('g1','g3')").n, 2);
  }],
];

test('cada promessa da tela tem uma checagem aqui (e vice-versa)', () => {
  assert.ok(promessasDaTela.length >= 7, 'a tela deveria listar suas promessas em <li>');
  for (const p of promessasDaTela) assert.ok(CHECAGENS.some(([trecho]) => p.includes(trecho)), `promessa sem checagem: ${p}`);
  for (const [trecho] of CHECAGENS) assert.ok(promessasDaTela.some((p) => p.includes(trecho)), `checagem sem promessa na tela: ${trecho}`);
});

for (const [trecho, checar] of CHECAGENS) {
  test(`promessa da tela: ${trecho}`, async () => {
    const db = await cenario();
    const r = await apagarConta(db, { usuarioId: 'ana', agora: T2 });
    await checar(db, r);
  });
}

test('promessa da tela: executa na hora, na mesma chamada (apagado_em = agora do pedido, sem prazo)', async () => {
  const db = await cenario();
  await apagarConta(db, { usuarioId: 'ana', agora: T2 });
  assert.equal(um(db, "SELECT apagado_em a FROM usuarios WHERE id = 'ana'").a, T2);
  assert.match(TELA, /executado na hora/);
  assert.doesNotMatch(TELA, /7 dias/);
});
