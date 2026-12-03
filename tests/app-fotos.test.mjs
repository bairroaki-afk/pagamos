import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest as middleware } from '../functions/api/_middleware.js';
import { onRequestPost as postGrupo } from '../functions/api/grupos/index.js';
import { onRequestPost as postConvite } from '../functions/api/grupos/[id]/convites.js';
import { onRequestPost as entrar } from '../functions/api/convites/[codigo].js';
import { onRequestPost as postFoto } from '../functions/api/grupos/[id]/fotos.js';
import { onRequestGet as getFoto } from '../functions/api/fotos.js';
import { onRequestPost as postDespesa } from '../functions/api/despesas/index.js';
import { onRequestDelete as delDespesa } from '../functions/api/despesas/[id].js';
import { onRequestDelete as delConta } from '../functions/api/conta.js';
import { tipoPelosBytes, lerChave } from '../app/lib/fotos.js';

function criarBanco() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync(new URL('../app/db/migrations/0001_v1.sql', import.meta.url), 'utf8'));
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

/** R2 falso em memória. `falhaDelete` faz delete lançar erro. */
function r2Falso({ falhaDelete = false } = {}) {
  const mapa = new Map();
  return {
    mapa,
    apagados: [],
    async put(chave, bytes, opts) {
      mapa.set(chave, { bytes, tipo: opts?.httpMetadata?.contentType });
    },
    async get(chave) {
      const o = mapa.get(chave);
      return o ? { body: o.bytes, httpMetadata: { contentType: o.tipo } } : null;
    },
    async delete(chave) {
      this.apagados.push(chave);
      if (falhaDelete) throw new Error('r2 fora do ar');
      mapa.delete(chave);
    },
  };
}

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 2, 3]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 1]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56]);

async function chamar(handler, { db, env = {}, usuario, corpo, tipo, params = {}, metodo = 'POST', url = 'http://local/api/x', headers: extra = {} }) {
  const headers = { ...extra };
  if (usuario) headers['x-dev-user'] = usuario;
  if (tipo) headers['content-type'] = tipo;
  else if (corpo !== undefined && !(corpo instanceof Uint8Array)) headers['content-type'] = 'application/json';
  const body = corpo === undefined ? undefined : corpo instanceof Uint8Array ? corpo : JSON.stringify(corpo);
  const ctx = { request: new Request(url, { method: metodo, headers, body }), env: { DEV_LOGIN: '1', DB: db, ...env }, params, data: {} };
  ctx.next = () => handler(ctx);
  const res = await middleware(ctx);
  return res;
}
const jsonDe = async (res) => ({ status: res.status, corpo: await res.json() });

async function cenario() {
  const db = criarBanco();
  const fotos = r2Falso();
  const env = { FOTOS: fotos };
  const g = await jsonDe(await chamar(postGrupo, { db, usuario: 'ana', corpo: { nome: 'Churrasco' } }));
  const grupoId = g.corpo.grupoId;
  const c = await jsonDe(await chamar(postConvite, { db, usuario: 'ana', params: { id: grupoId } }));
  await chamar(entrar, { db, usuario: 'bia', params: { codigo: c.corpo.token } });
  return { db, env, fotos, grupoId };
}
const enviar = (c, usuario, bytes = JPG, tipo = 'image/jpeg', grupoId = c.grupoId, extra = {}) =>
  chamar(postFoto, { db: c.db, env: c.env, usuario, corpo: bytes, tipo, params: { id: grupoId }, ...extra });

test('envio feliz: JPEG, PNG e WEBP devolvem só a chave fotos/<grupo>/<id>.<ext> e gravam no R2', async () => {
  const c = await cenario();
  for (const [bytes, tipo, ext] of [[JPG, 'image/jpeg', 'jpg'], [PNG, 'image/png', 'png'], [WEBP, 'image/webp', 'webp']]) {
    const r = await jsonDe(await enviar(c, 'ana', bytes, tipo));
    assert.equal(r.status, 201);
    assert.deepEqual(Object.keys(r.corpo), ['chave']);
    assert.match(r.corpo.chave, new RegExp(`^fotos/${c.grupoId}/[0-9a-f-]{36}\\.${ext}$`));
    assert.ok(c.fotos.mapa.has(r.corpo.chave));
  }
  // content-type com parâmetro também vale
  assert.equal((await enviar(c, 'bia', JPG, 'image/jpeg; charset=binary')).status, 201);
});

test('sem login: 401 antes de qualquer outra coisa; sem DEV_LOGIN (produção) também', async () => {
  const c = await cenario();
  assert.equal((await chamar(postFoto, { db: c.db, env: c.env, corpo: JPG, tipo: 'image/jpeg', params: { id: c.grupoId } })).status, 401);
  assert.equal((await chamar(getFoto, { db: c.db, env: c.env, metodo: 'GET', url: 'http://local/api/fotos?chave=x' })).status, 401);
  // produção sem binding e sem login: 401, não 503
  assert.equal((await chamar(postFoto, { db: c.db, env: { DEV_LOGIN: '0' }, corpo: JPG, tipo: 'image/jpeg', params: { id: c.grupoId } })).status, 401);
});

test('sem binding FOTOS: 503 com mensagem clara (envio e leitura), mas logado', async () => {
  const c = await cenario();
  const env = { FOTOS: undefined };
  const a = await jsonDe(await chamar(postFoto, { db: c.db, env, usuario: 'ana', corpo: JPG, tipo: 'image/jpeg', params: { id: c.grupoId } }));
  assert.equal(a.status, 503);
  assert.match(a.corpo.erro, /não está disponível/);
  const b = await chamar(getFoto, { db: c.db, env, usuario: 'ana', metodo: 'GET', url: 'http://local/api/fotos?chave=fotos/a/b.jpg' });
  assert.equal(b.status, 503);
});

test('tipo inválido: gif, pdf, sem content-type e svg = 400; nada gravado', async () => {
  const c = await cenario();
  for (const tipo of ['image/gif', 'application/pdf', 'image/svg+xml', 'text/html', null]) {
    assert.equal((await enviar(c, 'ana', JPG, tipo)).status, 400, String(tipo));
  }
  assert.equal(c.fotos.mapa.size, 0);
});

test('bytes mágicos falsos: texto/HTML com content-type de imagem, e tipo trocado, = 400', async () => {
  const c = await cenario();
  const html = new TextEncoder().encode('<script>alert(1)</script> bem mais de doze bytes');
  assert.equal((await enviar(c, 'ana', html, 'image/jpeg')).status, 400);
  assert.equal((await enviar(c, 'ana', PNG, 'image/jpeg')).status, 400); // PNG dizendo ser JPEG
  assert.equal((await enviar(c, 'ana', JPG, 'image/webp')).status, 400);
  assert.equal((await enviar(c, 'ana', new Uint8Array(0), 'image/png')).status, 400);
  assert.equal(c.fotos.mapa.size, 0);
  assert.equal(tipoPelosBytes(JPG), 'image/jpeg');
  assert.equal(tipoPelosBytes(new Uint8Array(5)), null);
});

test('tamanho: 5 MB exatos passa; 5 MB + 1 = 413 (corpo e content-length)', async () => {
  const c = await cenario();
  const limite = 5 * 1024 * 1024;
  const ok = new Uint8Array(limite);
  ok.set(JPG);
  assert.equal((await enviar(c, 'ana', ok)).status, 201);
  const grande = new Uint8Array(limite + 1);
  grande.set(JPG);
  assert.equal((await enviar(c, 'ana', grande)).status, 413);
  // content-length declarado acima do limite recusa sem ler o corpo
  const ctx = {
    request: { headers: new Headers({ 'x-dev-user': 'ana', 'content-type': 'image/jpeg', 'content-length': String(limite + 10) }), arrayBuffer: () => assert.fail('não deve ler') },
    env: { DEV_LOGIN: '1', DB: c.db, FOTOS: c.fotos }, params: { id: c.grupoId }, data: {},
  };
  ctx.next = () => postFoto(ctx);
  assert.equal((await middleware(ctx)).status, 413);
  assert.equal(c.fotos.mapa.size, 1);
});

test('não membro (e grupo inexistente): 403 no envio, nada gravado', async () => {
  const c = await cenario();
  assert.equal((await enviar(c, 'zeca')).status, 403);
  assert.equal((await enviar(c, 'ana', JPG, 'image/jpeg', 'nao-existe')).status, 403);
  assert.equal((await enviar(c, 'ana', JPG, 'image/jpeg', '../x')).status, 403);
  assert.equal(c.fotos.mapa.size, 0);
});

test('leitura: membro vê com Cache-Control private, no-store; não membro = 403; sem chave = 400; objeto ausente = 404', async () => {
  const c = await cenario();
  const { chave } = (await jsonDe(await enviar(c, 'ana'))).corpo;
  const ler = (usuario, k) => chamar(getFoto, { db: c.db, env: c.env, usuario, metodo: 'GET', url: `http://local/api/fotos?chave=${encodeURIComponent(k)}` });
  const ok = await ler('bia', chave);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'private, no-store');
  assert.equal(ok.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(new Uint8Array(await ok.arrayBuffer()), JPG);
  assert.equal((await ler('zeca', chave)).status, 403);
  assert.equal((await chamar(getFoto, { db: c.db, env: c.env, usuario: 'ana', metodo: 'GET' })).status, 400);
  assert.equal((await ler('ana', `fotos/${c.grupoId}/inexistente.jpg`)).status, 404);
});

test('membro removido deixa de ver a foto', async () => {
  const c = await cenario();
  const { chave } = (await jsonDe(await enviar(c, 'ana'))).corpo;
  c.db.raw.prepare("UPDATE membros SET removido_em = '2026-12-03T00:00:00Z' WHERE usuario_id = 'bia'").run();
  const r = await chamar(getFoto, { db: c.db, env: c.env, usuario: 'bia', metodo: 'GET', url: `http://local/api/fotos?chave=${encodeURIComponent(chave)}` });
  assert.equal(r.status, 403);
});

test('chave de OUTRO grupo na leitura: membro de A não lê foto de B (403)', async () => {
  const c = await cenario();
  const g2 = await jsonDe(await chamar(postGrupo, { db: c.db, usuario: 'zeca', corpo: { nome: 'Outro' } }));
  const { chave } = (await jsonDe(await enviar(c, 'zeca', JPG, 'image/jpeg', g2.corpo.grupoId))).corpo;
  assert.match(chave, new RegExp(`^fotos/${g2.corpo.grupoId}/`));
  const r = await chamar(getFoto, { db: c.db, env: c.env, usuario: 'ana', metodo: 'GET', url: `http://local/api/fotos?chave=${encodeURIComponent(chave)}` });
  assert.equal(r.status, 403);
});

test('path traversal e chaves malformadas na leitura = 400, sem tocar o R2', async () => {
  const c = await cenario();
  const { chave } = (await jsonDe(await enviar(c, 'ana'))).corpo;
  c.fotos.get = async () => assert.fail('R2 não deve ser consultado');
  const ruins = [
    `fotos/${c.grupoId}/../${c.grupoId}/x.jpg`,
    `fotos/${c.grupoId}/..%2f..%2fsegredo.jpg`,
    `fotos/${c.grupoId}/../../outro/x.jpg`,
    `fotos/../fotos/${c.grupoId}/x.jpg`,
    `/fotos/${c.grupoId}/x.jpg`,
    `fotos/${c.grupoId}/sub/x.jpg`,
    `fotos/${c.grupoId}/x.jpg/`,
    `fotos/${c.grupoId}/x.gif`,
    `fotos/${c.grupoId}/x.jpg\0`,
    'fotos//x.jpg',
    chave.replace('.jpg', '.jpg.html'),
    `fotos/${c.grupoId}/` + 'a'.repeat(300) + '.jpg',
  ];
  for (const k of ruins) {
    const r = await chamar(getFoto, { db: c.db, env: c.env, usuario: 'ana', metodo: 'GET', url: `http://local/api/fotos?chave=${encodeURIComponent(k)}` });
    assert.equal(r.status, 400, k);
  }
  assert.equal(lerChave(chave).grupoId, c.grupoId);
  assert.equal(lerChave(`fotos/${c.grupoId}/../x.jpg`), null);
});

test('lançar despesa com fotoChave do próprio grupo guarda a chave; de outro grupo = 400', async () => {
  const c = await cenario();
  const { chave } = (await jsonDe(await enviar(c, 'ana'))).corpo;
  const base = { grupoId: c.grupoId, descricao: 'Carne', valorCentavos: 5000, participantes: ['ana', 'bia'] };
  const ok = await jsonDe(await chamar(postDespesa, { db: c.db, env: c.env, usuario: 'ana', corpo: { ...base, fotoChave: chave } }));
  assert.equal(ok.status, 201);
  assert.equal(c.db.raw.prepare('SELECT foto_chave f FROM despesas').get().f, chave);
  const ruim = await jsonDe(await chamar(postDespesa, { db: c.db, env: c.env, usuario: 'ana', corpo: { ...base, fotoChave: 'fotos/outro/x.jpg' } }));
  assert.equal(ruim.status, 400);
});

test('apagar despesa chama env.FOTOS.delete com a chave, depois da transação', async () => {
  const c = await cenario();
  const { chave } = (await jsonDe(await enviar(c, 'ana'))).corpo;
  const d = await jsonDe(await chamar(postDespesa, {
    db: c.db, env: c.env, usuario: 'ana',
    corpo: { grupoId: c.grupoId, descricao: 'Carne', valorCentavos: 5000, participantes: ['ana', 'bia'], fotoChave: chave },
  }));
  const r = await jsonDe(await chamar(delDespesa, { db: c.db, env: c.env, usuario: 'ana', metodo: 'DELETE', params: { id: d.corpo.despesaId ?? d.corpo.id } }));
  assert.equal(r.status, 200);
  assert.deepEqual(c.fotos.apagados, [chave]);
  assert.equal(c.fotos.mapa.has(chave), false);
});

test('apagar conta apaga do R2 as fotos das despesas que a pessoa lançou', async () => {
  const c = await cenario();
  const k1 = (await jsonDe(await enviar(c, 'bia'))).corpo.chave;
  const k2 = (await jsonDe(await enviar(c, 'bia'))).corpo.chave;
  const kAna = (await jsonDe(await enviar(c, 'ana'))).corpo.chave;
  for (const [u, k] of [['bia', k1], ['bia', k2], ['ana', kAna]]) {
    const r = await jsonDe(await chamar(postDespesa, {
      db: c.db, env: c.env, usuario: u,
      corpo: { grupoId: c.grupoId, descricao: 'x', valorCentavos: 1000, participantes: ['ana', 'bia'], fotoChave: k },
    }));
    assert.equal(r.status, 201);
  }
  assert.equal((await chamar(delConta, { db: c.db, env: c.env, usuario: 'bia', metodo: 'DELETE' })).status, 200);
  assert.deepEqual([...c.fotos.apagados].sort(), [k1, k2].sort());
  assert.ok(c.fotos.mapa.has(kAna), 'foto de quem ficou continua');
});

test('R2 falhando na remoção NÃO derruba a resposta (200) e registra no console', async () => {
  const c = await cenario();
  const fotos = r2Falso({ falhaDelete: true });
  const env = { FOTOS: fotos };
  const { chave } = (await jsonDe(await chamar(postFoto, { db: c.db, env, usuario: 'ana', corpo: JPG, tipo: 'image/jpeg', params: { id: c.grupoId } }))).corpo;
  const d = await jsonDe(await chamar(postDespesa, {
    db: c.db, env, usuario: 'ana', corpo: { grupoId: c.grupoId, descricao: 'x', valorCentavos: 1000, participantes: ['ana', 'bia'], fotoChave: chave },
  }));
  const logs = [];
  const orig = console.error;
  console.error = (...a) => logs.push(a.join(' '));
  try {
    const r = await chamar(delDespesa, { db: c.db, env, usuario: 'ana', metodo: 'DELETE', params: { id: d.corpo.despesaId ?? d.corpo.id } });
    assert.equal(r.status, 200);
  } finally {
    console.error = orig;
  }
  assert.deepEqual(fotos.apagados, [chave]);
  assert.ok(logs.some((l) => l.includes('falha ao apagar do R2')));
});

test('sem binding FOTOS, apagar despesa e conta continuam funcionando (200)', async () => {
  const c = await cenario();
  const d = await jsonDe(await chamar(postDespesa, {
    db: c.db, env: {}, usuario: 'ana', corpo: { grupoId: c.grupoId, descricao: 'x', valorCentavos: 1000, participantes: ['ana', 'bia'] },
  }));
  assert.equal((await chamar(delDespesa, { db: c.db, env: {}, usuario: 'ana', metodo: 'DELETE', params: { id: d.corpo.despesaId ?? d.corpo.id } })).status, 200);
  assert.equal((await chamar(delConta, { db: c.db, env: {}, usuario: 'bia', metodo: 'DELETE' })).status, 200);
});

test('fotoChave estranha na despesa = 400 (barra extra, extensão maiúscula, %2e%2e, subpasta)', async () => {
  const c = await cenario();
  const base = { grupoId: c.grupoId, descricao: 'Carne', valorCentavos: 5000, participantes: ['ana', 'bia'] };
  for (const k of [`fotos/${c.grupoId}/a/b.jpg`, `fotos/${c.grupoId}/A.JPG`, `fotos/${c.grupoId}/%2e%2e.jpg`, `fotos/${c.grupoId}/x.jpg/`, `fotos/${c.grupoId}//x.jpg`, 42]) {
    const r = await jsonDe(await chamar(postDespesa, { db: c.db, env: c.env, usuario: 'ana', corpo: { ...base, fotoChave: k } }));
    assert.equal(r.status, 400, String(k));
  }
});

test('corpo sem Content-Length acima de 5 MB é cortado (413) e membro é conferido antes de ler', async () => {
  const c = await cenario();
  const limite = 5 * 1024 * 1024;
  const stream = new ReadableStream({ start(ctl) { ctl.enqueue(new Uint8Array(limite)); ctl.enqueue(new Uint8Array(10)); ctl.close(); } });
  const ctx = { request: new Request('http://local/x', { method: 'POST', headers: { 'x-dev-user': 'ana', 'content-type': 'image/jpeg' }, body: stream, duplex: 'half' }), env: { DEV_LOGIN: '1', DB: c.db, FOTOS: c.fotos }, params: { id: c.grupoId }, data: {} };
  ctx.next = () => postFoto(ctx);
  assert.equal((await middleware(ctx)).status, 413);
  const estranho = await enviar(c, 'zeca');
  assert.equal(estranho.status, 403);
});

test('foto órfã: despesa que falha depois do upload apaga a foto do R2', async () => {
  const c = await cenario();
  const { chave } = (await jsonDe(await enviar(c, 'ana'))).corpo;
  assert.ok(c.fotos.mapa.has(chave));
  // valor quebrado: o lançamento falha (400) depois de a foto já estar no R2
  const r = await jsonDe(await chamar(postDespesa, {
    db: c.db, env: c.env, usuario: 'ana', corpo: { grupoId: c.grupoId, descricao: 'x', valorCentavos: 10.5, participantes: ['ana', 'bia'], fotoChave: chave },
  }));
  assert.equal(r.status, 400);
  assert.deepEqual(c.fotos.apagados, [chave]);
  assert.equal(c.fotos.mapa.has(chave), false);
  assert.equal(c.db.raw.prepare('SELECT COUNT(*) n FROM despesas').get().n, 0);
});

test('foto órfã: conflito (foto já usada por outra despesa) NÃO apaga a foto da despesa existente', async () => {
  const c = await cenario();
  const { chave } = (await jsonDe(await enviar(c, 'ana'))).corpo;
  const corpo = { grupoId: c.grupoId, descricao: 'x', valorCentavos: 1000, participantes: ['ana', 'bia'], fotoChave: chave };
  assert.equal((await chamar(postDespesa, { db: c.db, env: c.env, usuario: 'ana', corpo })).status, 201);
  const dup = await chamar(postDespesa, { db: c.db, env: c.env, usuario: 'bia', corpo });
  assert.equal(dup.status, 409);
  assert.deepEqual(c.fotos.apagados, []);
  assert.ok(c.fotos.mapa.has(chave));
});

test('foto órfã: quem não é do grupo não consegue apagar foto alheia com uma despesa que falha', async () => {
  const c = await cenario();
  const { chave } = (await jsonDe(await enviar(c, 'ana'))).corpo;
  const r = await chamar(postDespesa, {
    db: c.db, env: c.env, usuario: 'zeca', corpo: { grupoId: c.grupoId, descricao: 'x', valorCentavos: 1000, participantes: ['zeca'], fotoChave: chave },
  });
  assert.equal(r.status, 403);
  assert.deepEqual(c.fotos.apagados, []);
  assert.ok(c.fotos.mapa.has(chave));
});

test('foto órfã: falha do R2 ao apagar não troca o erro da despesa e fica no console', async () => {
  const c = await cenario();
  const fotos = r2Falso({ falhaDelete: true });
  const env = { FOTOS: fotos };
  const { chave } = (await jsonDe(await chamar(postFoto, { db: c.db, env, usuario: 'ana', corpo: JPG, tipo: 'image/jpeg', params: { id: c.grupoId } }))).corpo;
  const logs = [];
  const orig = console.error;
  console.error = (...a) => logs.push(a.join(' '));
  try {
    const r = await chamar(postDespesa, {
      db: c.db, env, usuario: 'ana', corpo: { grupoId: c.grupoId, descricao: '', valorCentavos: 1000, participantes: ['ana'], fotoChave: chave },
    });
    assert.equal(r.status, 400);
  } finally {
    console.error = orig;
  }
  assert.deepEqual(fotos.apagados, [chave]);
  assert.ok(logs.some((l) => l.includes('descartar foto órfã')));
});

test('GET grupo devolve marcadoEm e paraApagado nos pagamentos (base da tela de marcar como pago)', async () => {
  const c = await cenario();
  await chamar(postDespesa, { db: c.db, env: c.env, usuario: 'ana', corpo: { grupoId: c.grupoId, descricao: 'x', valorCentavos: 1000, participantes: ['ana', 'bia'] } });
  const { detalharGrupo } = await import('../app/lib/leitura.js');
  const g = await detalharGrupo(c.db, 'ana', c.grupoId);
  assert.equal(g.pagamentos.length, 1);
  assert.equal(g.pagamentos[0].marcadoEm, null);
  assert.equal(g.pagamentos[0].paraApagado, false);
});
