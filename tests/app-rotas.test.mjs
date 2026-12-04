import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest as middleware } from '../functions/api/_middleware.js';
import { onRequestPost as postGrupo, onRequestGet as getGrupos } from '../functions/api/grupos/index.js';
import { onRequestPost as postConvite } from '../functions/api/grupos/[id]/convites.js';
import { onRequestPost as entrar, onRequestGet as verConviteRota } from '../functions/api/convites/[codigo].js';
import { onRequestPost as postDespesa } from '../functions/api/despesas/index.js';
import { onRequestPost as marcarPago } from '../functions/api/pagamentos/[id]/pago.js';
import { onRequestDelete as apagarConta } from '../functions/api/conta.js';
import { onRequestGet as getEu } from '../functions/api/eu.js';
import { onRequestGet as getChave, onRequestPut as putChave, onRequestDelete as delChave } from '../functions/api/eu/chave-pix.js';
import { onRequestGet as getPix } from '../functions/api/pagamentos/[id]/pix.js';

// Mesmo adaptador D1 sobre node:sqlite usado em app-servico.test.mjs
function criarBanco() {
  const raw = new DatabaseSync(':memory:');
  for (const m of ['0001_v1.sql', '0002_foto_unica.sql']) raw.exec(readFileSync(new URL('../app/db/migrations/' + m, import.meta.url), 'utf8'));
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

/** Executa middleware + handler como o Pages faria. `usuario` vai no cabeçalho x-dev-user. */
async function chamar(handler, { db, env = { DEV_LOGIN: '1' }, usuario, corpo, params = {}, metodo = 'POST' }) {
  const headers = { 'content-type': 'application/json' };
  if (usuario) headers['x-dev-user'] = usuario;
  const request = new Request('http://local/api/x', {
    method: metodo,
    headers,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const ctx = { request, env: { ...env, DB: db }, params, data: {} };
  ctx.next = () => handler(ctx);
  const res = await middleware(ctx);
  return { status: res.status, corpo: await res.json() };
}

async function cenario() {
  const db = criarBanco();
  const g = await chamar(postGrupo, { db, usuario: 'ana', corpo: { nome: 'Churrasco' } });
  const grupoId = g.corpo.grupoId;
  const c = await chamar(postConvite, { db, usuario: 'ana', params: { id: grupoId } });
  await chamar(entrar, { db, usuario: 'bia', params: { codigo: c.corpo.token } });
  return { db, grupoId };
}

test('produção (sem DEV_LOGIN): toda rota responde 401, mesmo com cabeçalho dev', async () => {
  const db = criarBanco();
  const r1 = await chamar(getGrupos, { db, env: {}, metodo: 'GET' });
  assert.equal(r1.status, 401);
  const r2 = await chamar(postGrupo, { db, env: {}, usuario: 'ana', corpo: { nome: 'X' } });
  assert.equal(r2.status, 401);
  const r3 = await chamar(postGrupo, { db, env: { DEV_LOGIN: '0' }, usuario: 'ana', corpo: { nome: 'X' } });
  assert.equal(r3.status, 401);
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM usuarios').get().n, 0, 'nada criado sem DEV_LOGIN');
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM grupos').get().n, 0);
});

test('DEV_LOGIN ligado mas sem cabeçalho (ou com id inválido): 401', async () => {
  const db = criarBanco();
  assert.equal((await chamar(postGrupo, { db, corpo: { nome: 'X' } })).status, 401);
  assert.equal((await chamar(postGrupo, { db, usuario: "a'; DROP", corpo: { nome: 'X' } })).status, 401);
});

test('criar grupo: 201, e nome vazio ou corpo ruim = 400', async () => {
  const db = criarBanco();
  const ok = await chamar(postGrupo, { db, usuario: 'ana', corpo: { nome: 'Viagem' } });
  assert.equal(ok.status, 201);
  assert.ok(ok.corpo.grupoId);
  assert.equal((await chamar(postGrupo, { db, usuario: 'ana', corpo: { nome: '  ' } })).status, 400);
  const req = new Request('http://local/api/x', { method: 'POST', headers: { 'x-dev-user': 'ana' }, body: 'não é json' });
  const ctx = { request: req, env: { DEV_LOGIN: '1', DB: db }, params: {}, data: {}, next: () => postGrupo(ctx) };
  assert.equal((await middleware(ctx)).status, 400);
  const lista = await chamar(getGrupos, { db, usuario: 'ana', metodo: 'GET' });
  assert.equal(lista.corpo.grupos.length, 1);
});

test('entrar por convite: membro entra; segundo uso do mesmo link = 404; quem não é do grupo não convida (403)', async () => {
  const db = criarBanco();
  const { corpo: g } = await chamar(postGrupo, { db, usuario: 'ana', corpo: { nome: 'Casa' } });
  assert.equal((await chamar(postConvite, { db, usuario: 'intruso', params: { id: g.grupoId } })).status, 403);
  const c = await chamar(postConvite, { db, usuario: 'ana', params: { id: g.grupoId } });
  assert.equal(c.status, 201);
  assert.ok(c.corpo.token.length >= 22);
  const e = await chamar(entrar, { db, usuario: 'bia', params: { codigo: c.corpo.token } });
  assert.equal(e.status, 200);
  assert.deepEqual(e.corpo, { grupoId: g.grupoId, jaMembro: false });
  assert.equal((await chamar(entrar, { db, usuario: 'caio', params: { codigo: c.corpo.token } })).status, 404);
  assert.equal((await chamar(postConvite, { db, usuario: 'ana', params: { id: 'nao-existe' } })).status, 404);
});

test('lançar despesa com centavos: R$ 100,00 em 3 soma 10000 e pagamentos ficam pendentes', async () => {
  const { db, grupoId } = await cenario();
  const c = await chamar(postConvite, { db, usuario: 'ana', params: { id: grupoId } });
  await chamar(entrar, { db, usuario: 'caio', params: { codigo: c.corpo.token } });
  const r = await chamar(postDespesa, {
    db, usuario: 'ana', corpo: { grupoId, descricao: 'Carne', valorCentavos: 10000, participantes: ['ana', 'bia', 'caio'] },
  });
  assert.equal(r.status, 201);
  assert.equal(r.corpo.divisoes.reduce((s, d) => s + d.valorCentavos, 0), 10000);
  const pend = db.raw.prepare("SELECT COUNT(*) n FROM pagamentos WHERE status = 'pendente' AND para = 'ana'").get().n;
  assert.equal(pend, 2);
  // valor quebrado (reais em vez de centavos) e não-membro
  const ruim = await chamar(postDespesa, { db, usuario: 'ana', corpo: { grupoId, descricao: 'X', valorCentavos: 10.5, participantes: ['ana'] } });
  assert.equal(ruim.status, 400);
  const fora = await chamar(postDespesa, { db, usuario: 'zeca', corpo: { grupoId, descricao: 'X', valorCentavos: 100, participantes: ['zeca'] } });
  assert.equal(fora.status, 403);
});

test('marcar pago: quem deve (ou quem não recebe) = 403; quem recebe = 200; pagamento inexistente = 404', async () => {
  const { db, grupoId } = await cenario();
  await chamar(postDespesa, { db, usuario: 'ana', corpo: { grupoId, descricao: 'Gás', valorCentavos: 3000, participantes: ['ana', 'bia'] } });
  const pg = db.raw.prepare('SELECT id FROM pagamentos').get().id; // bia deve a ana
  assert.equal((await chamar(marcarPago, { db, usuario: 'bia', params: { id: pg } })).status, 403);
  assert.equal((await chamar(marcarPago, { db, usuario: 'zeca', params: { id: pg } })).status, 403);
  assert.equal(db.raw.prepare('SELECT status FROM pagamentos WHERE id = ?').get(pg).status, 'pendente');
  const ok = await chamar(marcarPago, { db, usuario: 'ana', params: { id: pg } });
  assert.equal(ok.status, 200);
  assert.equal(ok.corpo.status, 'pago');
  assert.equal((await chamar(marcarPago, { db, usuario: 'ana', params: { id: 'nao-existe' } })).status, 404);
});

test('apagar conta: 200 e o usuário vira Ex-membro', async () => {
  const { db } = await cenario();
  const r = await chamar(apagarConta, { db, usuario: 'bia', metodo: 'DELETE' });
  assert.equal(r.status, 200);
  assert.equal(db.raw.prepare("SELECT nome FROM usuarios WHERE id = 'bia'").get().nome, 'Ex-membro');
});

// ---- Revisão de segurança (Validação 03/12 05h) ----
import { onRequestGet as getGrupo } from '../functions/api/grupos/[id]/index.js';
import { onRequestDelete as delDespesa } from '../functions/api/despesas/[id].js';
import { onRequestDelete as desmarcarPago } from '../functions/api/pagamentos/[id]/pago.js';

test('DEV_LOGIN só vale com a string exata "1": ausente, "true", "0", "", 1 (número) e " 1" dão 401', async () => {
  const db = criarBanco();
  for (const v of [undefined, 'true', '0', '', 1, ' 1', '1 ', 'yes']) {
    const r = await chamar(getGrupos, { db, env: { DEV_LOGIN: v }, usuario: 'ana', metodo: 'GET' });
    assert.equal(r.status, 401, `DEV_LOGIN=${JSON.stringify(v)} deveria dar 401`);
  }
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM usuarios').get().n, 0);
  assert.equal((await chamar(getGrupos, { db, env: { DEV_LOGIN: '1' }, usuario: 'ana', metodo: 'GET' })).status, 200);
});

test('conteúdo de segurança: .dev.vars no .gitignore e nenhum database_id real no wrangler.toml', () => {
  const ign = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8').split(/\r?\n/);
  assert.ok(ign.includes('.dev.vars'));
  const w = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  const ativas = w.split(/\r?\n/).filter((l) => !l.trim().startsWith('#'));
  assert.ok(!ativas.some((l) => /database_id|DEV_LOGIN/.test(l)), 'database_id/DEV_LOGIN só em comentário');
});

test('GET grupo: não-membro, ex-membro e grupo inexistente = 404 igual; membro vê; sem chave Pix na resposta', async () => {
  const { db, grupoId } = await cenario();
  await chamar(postDespesa, { db, usuario: 'ana', corpo: { grupoId, descricao: 'Gás', valorCentavos: 3000, participantes: ['ana', 'bia'] } });
  db.raw.exec("INSERT INTO chaves_pix (usuario_id, chave, atualizado_em) VALUES ('ana', 'ana-secreta@exemplo.com', '2026-12-03T00:00:00Z')");
  const ok = await chamar(getGrupo, { db, usuario: 'bia', params: { id: grupoId }, metodo: 'GET' });
  assert.equal(ok.status, 200);
  assert.ok(!JSON.stringify(ok.corpo).includes('ana-secreta'), 'chave Pix não vaza na leitura do grupo');
  const fora = await chamar(getGrupo, { db, usuario: 'intruso', params: { id: grupoId }, metodo: 'GET' });
  const nada = await chamar(getGrupo, { db, usuario: 'intruso', params: { id: 'nao-existe' }, metodo: 'GET' });
  assert.equal(fora.status, 404);
  assert.deepEqual(fora.corpo, nada.corpo);
  // ex-membro (conta apagada) perde o acesso; os outros veem "Ex-membro" e nenhuma chave
  await chamar(apagarConta, { db, usuario: 'ana', metodo: 'DELETE' });
  assert.equal((await chamar(getGrupo, { db, usuario: 'ana', params: { id: grupoId }, metodo: 'GET' })).status, 404);
  const depois = await chamar(getGrupo, { db, usuario: 'bia', params: { id: grupoId }, metodo: 'GET' });
  assert.equal(depois.status, 200);
  assert.ok(!JSON.stringify(depois.corpo).includes('ana-secreta'));
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM chaves_pix').get().n, 0);
});

test('IDOR: membro de OUTRO grupo não apaga despesa nem marca/desmarca pagamento de grupo alheio', async () => {
  const { db, grupoId } = await cenario();
  const outro = await chamar(postGrupo, { db, usuario: 'zeca', corpo: { nome: 'Outro' } });
  assert.equal(outro.status, 201);
  await chamar(postDespesa, { db, usuario: 'ana', corpo: { grupoId, descricao: 'Gás', valorCentavos: 3000, participantes: ['ana', 'bia'] } });
  const desp = db.raw.prepare('SELECT id FROM despesas').get().id;
  const pg = db.raw.prepare('SELECT id FROM pagamentos').get().id;
  assert.equal((await chamar(delDespesa, { db, usuario: 'zeca', params: { id: desp }, metodo: 'DELETE' })).status, 403);
  assert.equal((await chamar(marcarPago, { db, usuario: 'zeca', params: { id: pg } })).status, 403);
  assert.equal((await chamar(desmarcarPago, { db, usuario: 'zeca', params: { id: pg }, metodo: 'DELETE' })).status, 403);
  assert.equal(db.raw.prepare('SELECT apagado_em a FROM despesas WHERE id = ?').get(desp).a, null);
  // despesa em grupo alheio: zeca não lança no grupo de ana, nem como "pagoPor" ana
  const l = await chamar(postDespesa, { db, usuario: 'zeca', corpo: { grupoId, pagoPor: 'ana', descricao: 'X', valorCentavos: 100, participantes: ['ana'] } });
  assert.equal(l.status, 403);
  // bia (devedora) tenta se marcar como paga de outro jeito: continua 403
  assert.equal((await chamar(marcarPago, { db, usuario: 'bia', params: { id: pg } })).status, 403);
  // quem lançou apaga (200) e depois 404 não vaza nada
  assert.equal((await chamar(delDespesa, { db, usuario: 'ana', params: { id: desp }, metodo: 'DELETE' })).status, 200);
});

test('validação de entrada: valor/ids inválidos dão 400/403/404, nunca 500', async () => {
  const { db, grupoId } = await cenario();
  const base = { grupoId, descricao: 'X', participantes: ['ana'] };
  for (const v of [0, -5, 1.5, '1000', null, NaN, Infinity, 1e20, undefined]) {
    const r = await chamar(postDespesa, { db, usuario: 'ana', corpo: { ...base, valorCentavos: v } });
    assert.equal(r.status, 400, `valorCentavos=${String(v)}`);
  }
  for (const g of [undefined, null, 5, {}, [], '']) {
    const r = await chamar(postDespesa, { db, usuario: 'ana', corpo: { ...base, grupoId: g, valorCentavos: 100 } });
    assert.ok([400, 404].includes(r.status), `grupoId=${JSON.stringify(g)} deu ${r.status}`);
  }
  for (const p of [undefined, 'ana', [{}], [1], ['ana', 'ana'], []]) {
    const r = await chamar(postDespesa, { db, usuario: 'ana', corpo: { ...base, valorCentavos: 100, participantes: p } });
    assert.equal(r.status, 400, `participantes=${JSON.stringify(p)}`);
  }
  assert.equal((await chamar(postDespesa, { db, usuario: 'ana', corpo: { ...base, valorCentavos: 100, pagoPor: { a: 1 } } })).status, 403);
  assert.equal((await chamar(postConvite, { db, usuario: 'ana', params: { id: undefined } })).status, 404);
  assert.equal((await chamar(entrar, { db, usuario: 'ana', params: { codigo: undefined } })).status, 404);
  assert.equal((await chamar(postGrupo, { db, usuario: 'ana', corpo: { nome: 123 } })).status, 400);
});

test('erro inesperado vira 500 genérico, sem mensagem interna', async () => {
  const db = criarBanco();
  const quebrado = { ...db, prepare: (sql) => (/FROM membros m JOIN grupos/.test(sql) ? { bind: () => ({ all: async () => { throw new Error('SEGREDO tabela x senha y'); } }) } : db.prepare(sql)) };
  const silencio = console.error;
  console.error = () => {};
  try {
    const r = await chamar(getGrupos, { db: quebrado, usuario: 'ana', metodo: 'GET' });
    assert.equal(r.status, 500);
    assert.deepEqual(r.corpo, { erro: 'Erro interno.' });
  } finally {
    console.error = silencio;
  }
});

test('foto já anexada a outra despesa: 409 com mensagem simples (sem SQL) e nada gravado', async () => {
  const { db, grupoId } = await cenario();
  const corpo = { grupoId, descricao: 'F', valorCentavos: 1000, participantes: ['ana', 'bia'], fotoChave: `fotos/${grupoId}/abc.jpg` };
  assert.equal((await chamar(postDespesa, { db, usuario: 'ana', corpo })).status, 201);
  const r = await chamar(postDespesa, { db, usuario: 'bia', corpo });
  assert.equal(r.status, 409);
  assert.doesNotMatch(JSON.stringify(r.corpo), /UNIQUE|SQLITE|foto_chave|despesas\./i);
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM despesas').get().n, 1);
});

test('GET /api/eu: sem login 401; logado devolve só { id, nome }', async () => {
  const db = criarBanco();
  assert.equal((await chamar(getEu, { db, metodo: 'GET' })).status, 401);
  assert.equal((await chamar(getEu, { db, env: {}, usuario: 'ana', metodo: 'GET' })).status, 401, 'produção: sempre 401');
  const r = await chamar(getEu, { db, usuario: 'ana', metodo: 'GET' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.corpo, { id: 'ana', nome: 'ana' });
  assert.deepEqual(Object.keys(r.corpo).sort(), ['id', 'nome'], 'nenhum campo a mais (e-mail etc.)');
});

test('GET /api/convites/:codigo: 401 sem login, prévia com login, 404 para código inválido e não consome o convite', async () => {
  const db = criarBanco();
  const { corpo: g } = await chamar(postGrupo, { db, usuario: 'ana', corpo: { nome: 'Casa' } });
  const c = await chamar(postConvite, { db, usuario: 'ana', params: { id: g.grupoId } });
  assert.equal((await chamar(verConviteRota, { db, env: {}, metodo: 'GET', params: { codigo: c.corpo.token } })).status, 401);
  const v = await chamar(verConviteRota, { db, usuario: 'bia', metodo: 'GET', params: { codigo: c.corpo.token } });
  assert.equal(v.status, 200);
  assert.deepEqual(v.corpo, { grupoNome: 'Casa', convidadoPor: 'ana', jaMembro: false });
  assert.equal((await chamar(verConviteRota, { db, usuario: 'bia', metodo: 'GET', params: { codigo: 'invalido' } })).status, 404);
  assert.equal((await chamar(entrar, { db, usuario: 'bia', params: { codigo: c.corpo.token } })).status, 200);
  assert.equal((await chamar(verConviteRota, { db, usuario: 'caio', metodo: 'GET', params: { codigo: c.corpo.token } })).status, 404);
});

// ---- GET /api/saude (pública, liberada de forma explícita no middleware) ----
import { onRequestGet as getSaude } from '../functions/api/saude.js';

async function chamarSaude({ db, metodo = 'GET', caminho = '/api/saude', env = {} }) {
  const request = new Request('http://local' + caminho, { method: metodo });
  const ctx = { request, env: { ...env, DB: db }, params: {}, data: {} };
  ctx.next = () => (metodo === 'GET' ? getSaude(ctx) : new Response('chegou', { status: 200 }));
  const res = await middleware(ctx);
  return { status: res.status, cache: res.headers.get('cache-control'), texto: await res.text() };
}

test('saude: sem login e sem DEV_LOGIN, com banco ok, responde 200 {ok:true,db:true} e no-store', async () => {
  const r = await chamarSaude({ db: criarBanco() });
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.texto), { ok: true, db: true });
  assert.match(r.cache, /no-store/);
});

test('saude: sem binding DB responde 503 {ok:false,db:false}', async () => {
  const r = await chamarSaude({ db: undefined });
  assert.equal(r.status, 503);
  assert.deepEqual(JSON.parse(r.texto), { ok: false, db: false });
  assert.match(r.cache, /no-store/);
});

test('saude: erro do banco vira 503 sem vazar a mensagem', async () => {
  const quebrado = { prepare: () => { throw new Error('SEGREDO-no-D1 tabela xyz'); } };
  const r = await chamarSaude({ db: quebrado });
  assert.equal(r.status, 503);
  assert.deepEqual(JSON.parse(r.texto), { ok: false, db: false });
  assert.doesNotMatch(r.texto, /SEGREDO|xyz|Error/);
  const rejeita = { prepare: () => ({ first: async () => { throw new Error('SEGREDO2'); } }) };
  const r2 = await chamarSaude({ db: rejeita });
  assert.equal(r2.status, 503);
  assert.doesNotMatch(r2.texto, /SEGREDO2/);
});

test('saude: a liberação é só para GET /api/saude; o resto continua exigindo login (401)', async () => {
  const db = criarBanco();
  for (const [metodo, caminho] of [['POST', '/api/saude'], ['DELETE', '/api/saude'], ['GET', '/api/saude/x'], ['GET', '/api/saudex'], ['GET', '/api/eu'], ['GET', '/api/grupos']]) {
    const r = await chamarSaude({ db, metodo, caminho });
    assert.equal(r.status, 401, `${metodo} ${caminho}`);
  }
});

// ---- Chave Pix e Pix Copia e Cola (Tela 8) ----
test('chave Pix: PUT salva a minha, inválida = 400, GET devolve só a minha, DELETE apaga; sem login = 401', async () => {
  const db = criarBanco();
  assert.equal((await chamar(putChave, { db, env: {}, usuario: 'ana', metodo: 'PUT', corpo: { chave: '12345678909' } })).status, 401);
  assert.equal((await chamar(putChave, { db, usuario: 'ana', metodo: 'PUT', corpo: { chave: '12345678909' } })).status, 200);
  assert.equal((await chamar(putChave, { db, usuario: 'ana', metodo: 'PUT', corpo: { chave: 'xyz' } })).status, 400);
  assert.equal((await chamar(putChave, { db, usuario: 'ana', metodo: 'PUT', corpo: {} })).status, 400);
  assert.equal((await chamar(getChave, { db, usuario: 'ana', metodo: 'GET' })).corpo.chave, '12345678909');
  assert.equal((await chamar(getChave, { db, usuario: 'bia', metodo: 'GET' })).corpo.chave, null, 'cada um só vê a própria');
  assert.equal((await chamar(delChave, { db, usuario: 'ana', metodo: 'DELETE' })).status, 200);
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM chaves_pix').get().n, 0);
});

test('GET /pagamentos/:id/pix: só quem deve (200); recebedor e de fora 403; pago 409; inexistente 404; sem chave = copiaECola null', async () => {
  const { db, grupoId } = await cenario();
  await chamar(postDespesa, { db, usuario: 'ana', corpo: { grupoId, descricao: 'Gás', valorCentavos: 3000, participantes: ['ana', 'bia'] } });
  const pg = db.raw.prepare('SELECT id FROM pagamentos').get().id; // bia deve a ana
  const pix = (usuario, id = pg, env) => chamar(getPix, { db, usuario, env, params: { id }, metodo: 'GET' });
  assert.equal((await pix('bia', pg, {})).status, 401);
  const vazio = await pix('bia');
  assert.equal(vazio.status, 200);
  assert.deepEqual(vazio.corpo, { valorCentavos: 1500, recebedorNome: 'ana', copiaECola: null });
  await chamar(putChave, { db, usuario: 'ana', metodo: 'PUT', corpo: { chave: 'ana@ex.com' } });
  const ok = await pix('bia');
  assert.equal(ok.status, 200);
  assert.ok(ok.corpo.copiaECola.includes('ana@ex.com') && ok.corpo.copiaECola.includes('540515.00'));
  assert.equal((await pix('ana')).status, 403);
  assert.equal((await pix('zeca')).status, 403);
  assert.equal((await pix('bia', 'nao-existe')).status, 404);
  await chamar(marcarPago, { db, usuario: 'ana', params: { id: pg } });
  assert.equal((await pix('bia')).status, 409);
});

test('apagar conta pela rota também apaga a chave Pix', async () => {
  const { db } = await cenario();
  await chamar(putChave, { db, usuario: 'bia', metodo: 'PUT', corpo: { chave: '12345678909' } });
  assert.equal((await chamar(apagarConta, { db, usuario: 'bia', metodo: 'DELETE' })).status, 200);
  assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM chaves_pix').get().n, 0);
});
