// Executa apagarConta de verdade (SQLite em memória + migrações reais) e confere cada promessa da tela
// /app/apagar-conta/ e da Política de Privacidade (seção 4).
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
  return db;
}

test('promessa: nome vira "Ex-membro", e-mail apagado, conta marcada como apagada', async () => {
  const db = await cenario();
  await apagarConta(db, { usuarioId: 'ana', agora: T2 });
  const u = um(db, "SELECT nome, email, apagado_em AS ap FROM usuarios WHERE id = 'ana'");
  assert.deepEqual({ ...u }, { nome: 'Ex-membro', email: null, ap: T2 });
  assert.equal(um(db, "SELECT nome, email FROM usuarios WHERE id = 'bia'").email, 'bia@ex.com', 'outros usuários não mudam');
});

test('promessa: chave Pix apagada (só a dele)', async () => {
  const db = await cenario();
  await apagarConta(db, { usuarioId: 'ana', agora: T2 });
  assert.equal(um(db, "SELECT COUNT(*) n FROM chaves_pix WHERE usuario_id = 'ana'").n, 0);
  assert.equal(um(db, "SELECT COUNT(*) n FROM chaves_pix WHERE usuario_id = 'bia'").n, 1);
});

test('promessa: convites que ele criou e ninguém usou são apagados; os usados e os de outros ficam', async () => {
  const db = await cenario();
  await apagarConta(db, { usuarioId: 'ana', agora: T2 });
  assert.equal(um(db, 'SELECT COUNT(*) n FROM convites WHERE token = ?', tk('n')).n, 0);
  assert.equal(um(db, "SELECT COUNT(*) n FROM convites WHERE criado_por = 'ana' AND usado_em IS NULL").n, 0);
  assert.equal(um(db, 'SELECT COUNT(*) n FROM convites WHERE token = ?', tk('o')).n, 1, 'convite não usado de outra pessoa continua');
  assert.equal(um(db, 'SELECT COUNT(*) n FROM convites WHERE token = ?', tk('c')).n, 1, 'convite já usado continua (histórico)');
});

test('promessa: fotos das despesas dele saem do banco e as chaves voltam para o R2 apagar', async () => {
  const db = await cenario();
  const { fotosParaRemover } = await apagarConta(db, { usuarioId: 'ana', agora: T2 });
  assert.equal(um(db, "SELECT COUNT(*) n FROM despesas WHERE pago_por = 'ana' AND foto_chave IS NOT NULL").n, 0);
  // g1 (a1) e g3 (a3) vêm das despesas dele; g2 some junto com o grupo vazio
  assert.deepEqual([...fotosParaRemover].sort(), ['fotos/g1/a1.jpg', 'fotos/g2/a2.jpg', 'fotos/g3/a3.jpg']);
  assert.equal(um(db, "SELECT foto_chave f FROM despesas WHERE id = 'd_bia_g1'").f, 'fotos/g1/b1.jpg', 'foto de outra pessoa não é tocada');
  assert.ok(!fotosParaRemover.includes('fotos/g1/b1.jpg'));
});

test('promessa: sai de todos os grupos', async () => {
  const db = await cenario();
  await apagarConta(db, { usuarioId: 'ana', agora: T2 });
  assert.equal(um(db, "SELECT COUNT(*) n FROM membros WHERE usuario_id = 'ana' AND removido_em IS NULL").n, 0);
  assert.equal(um(db, "SELECT removido_em r FROM membros WHERE grupo_id = 'g3' AND usuario_id = 'ana'").r, T2);
  assert.equal(um(db, "SELECT papel FROM membros WHERE grupo_id = 'g3' AND usuario_id = 'bia'").papel, 'dono', 'dono de g3 não muda');
});

test('promessa: dono passa ao membro mais antigo (caio entrou antes de bia)', async () => {
  const db = await cenario();
  await apagarConta(db, { usuarioId: 'ana', agora: T2 });
  assert.equal(um(db, "SELECT papel FROM membros WHERE grupo_id = 'g1' AND usuario_id = 'caio'").papel, 'dono');
  assert.equal(um(db, "SELECT papel FROM membros WHERE grupo_id = 'g1' AND usuario_id = 'bia'").papel, 'membro');
  assert.equal(um(db, "SELECT COUNT(*) n FROM membros WHERE grupo_id = 'g1' AND papel = 'dono' AND removido_em IS NULL").n, 1);
  assert.equal(um(db, "SELECT COUNT(*) n FROM membros WHERE grupo_id = 'g1' AND usuario_id = 'ana' AND removido_em IS NULL").n, 0);
});

test('promessa: grupo sem outros membros é apagado, com despesas, divisões e convites', async () => {
  const db = await cenario();
  await apagarConta(db, { usuarioId: 'ana', agora: T2 });
  assert.equal(um(db, "SELECT COUNT(*) n FROM grupos WHERE id = 'g2'").n, 0);
  assert.equal(um(db, "SELECT COUNT(*) n FROM despesas WHERE grupo_id = 'g2'").n, 0);
  assert.equal(um(db, "SELECT COUNT(*) n FROM divisoes WHERE despesa_id = 'd_ana_g2'").n, 0);
  assert.equal(um(db, "SELECT COUNT(*) n FROM grupos WHERE id IN ('g1','g3')").n, 2, 'os outros grupos continuam');
});

test('promessa: valores das despesas e divisões continuam nos grupos, sem nome nem e-mail', async () => {
  const db = await cenario();
  const antes = um(db, "SELECT SUM(valor_centavos) v, COUNT(*) n FROM despesas WHERE grupo_id IN ('g1','g3')");
  const divAntes = todos(db, "SELECT despesa_id, usuario_id, valor_centavos FROM divisoes WHERE despesa_id IN ('d_ana_g1','d_bia_g1','d_ana_g3') ORDER BY 1, 2");
  const pagAntes = um(db, "SELECT COUNT(*) n, SUM(valor_centavos) v FROM pagamentos WHERE grupo_id IN ('g1','g3')");
  await apagarConta(db, { usuarioId: 'ana', agora: T2 });
  const depois = um(db, "SELECT SUM(valor_centavos) v, COUNT(*) n FROM despesas WHERE grupo_id IN ('g1','g3')");
  assert.deepEqual({ ...depois }, { ...antes });
  assert.deepEqual(todos(db, "SELECT despesa_id, usuario_id, valor_centavos FROM divisoes WHERE despesa_id IN ('d_ana_g1','d_bia_g1','d_ana_g3') ORDER BY 1, 2"), divAntes);
  const pagDepois = um(db, "SELECT COUNT(*) n, SUM(valor_centavos) v FROM pagamentos WHERE grupo_id IN ('g1','g3')");
  assert.deepEqual({ ...pagDepois }, { ...pagAntes });
  // a despesa continua apontando para a conta anonimizada, que não tem mais dado pessoal
  const r = um(db, "SELECT u.nome, u.email FROM despesas d JOIN usuarios u ON u.id = d.pago_por WHERE d.id = 'd_ana_g1'");
  assert.deepEqual({ ...r }, { nome: 'Ex-membro', email: null });
});

test('apagar duas vezes não muda nada e não devolve fotos', async () => {
  const db = await cenario();
  await apagarConta(db, { usuarioId: 'ana', agora: T2 });
  const r = await apagarConta(db, { usuarioId: 'ana', agora: '2026-12-05T00:00:00Z' });
  assert.deepEqual(r, { fotosParaRemover: [] });
  assert.equal(um(db, "SELECT apagado_em a FROM usuarios WHERE id = 'ana'").a, T2);
});

test('tela e política não prometem além do teste: textos citam o que este arquivo confere', () => {
  const tela = readFileSync(new URL('../src/pages/app/apagar-conta.astro', import.meta.url), 'utf8');
  const pol = readFileSync(new URL('../src/pages/politica-de-privacidade.astro', import.meta.url), 'utf8');
  for (const t of [tela, pol]) {
    assert.match(t, /Ex-membro/);
    assert.match(t, /membro mais antigo/);
  }
  // sem promessa de rotina de 12 meses já em vigor: o código ainda não apaga foto vencida
  assert.doesNotMatch(pol, /fotos de cupom são guardadas por até 12 meses/);
  assert.match(pol, /será aplicado por rotina automática antes da\s+abertura/);
});
