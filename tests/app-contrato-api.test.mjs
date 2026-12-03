// Contrato das rotas da API (functions/api/**): todo handler passa por responder() (erro vira resposta padrão)
// e identifica o usuário por usuarioDe() (login posto pelo _middleware). Exceções: _middleware.js e saude.js.
// Também confere que todo código de ServicoError usado em app/lib tem status no mapa de app/lib/http.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const API = join(RAIZ, 'functions', 'api');
const LIB = join(RAIZ, 'app', 'lib');
const IGNORAR = new Set(['_middleware.js', 'saude.js']);

function arquivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? arquivos(p) : n.endsWith('.js') ? [p] : [];
  });
}
const rotas = arquivos(API).filter((f) => !IGNORAR.has(f.split(sep).pop()));

test('contrato: existem rotas para varrer', () => assert.ok(rotas.length >= 10, String(rotas.length)));

const EXPORT_HANDLER = /export\s+(?:const|async\s+function|function)\s+onRequest/;

for (const f of rotas) {
  const nome = relative(RAIZ, f).split(sep).join('/');
  test(`contrato: ${nome} usa responder() e usuarioDe() em todo handler`, () => {
    // sem comentários: a palavra num comentário não vale
    const src = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
    assert.ok(!/export\s*\{[^}]*onRequest/.test(src), 'handler exportado por lista: use export const para a varredura enxergar');
    const partes = src.split(/(?=^export\s)/m).filter((p) => EXPORT_HANDLER.test(p));
    assert.ok(partes.length > 0, 'nenhum handler onRequest* exportado');
    assert.match(src, /import\s*\{[^}]*\bresponder\b[^}]*\}\s*from\s*['"][^'"]*app\/lib\/http\.js['"]/, 'importe responder de app/lib/http.js');
    assert.match(src, /import\s*\{[^}]*\busuarioDe\b[^}]*\}\s*from\s*['"][^'"]*app\/lib\/http\.js['"]/, 'importe usuarioDe de app/lib/http.js');
    for (const p of partes) {
      const h = /onRequest\w*/.exec(p)[0];
      assert.match(p, /\bresponder\s*\(/, `${h} não usa responder()`);
    }
    // usuarioDe pode estar num auxiliar do mesmo arquivo (ex.: alterar() em pago.js)
    assert.match(src, /\busuarioDe\s*\(/, 'nenhuma chamada a usuarioDe()');
  });
}

test('contrato: o middleware exige login (401) e coloca usuarioId em ctx.data', () => {
  const mw = readFileSync(join(API, '_middleware.js'), 'utf8');
  assert.match(mw, /data\.usuarioId/);
  assert.match(mw, /401/);
});

test('ServicoError: todo código usado em app/lib tem status no mapa de http.js', () => {
  const http = readFileSync(join(LIB, 'http.js'), 'utf8');
  const mapa = /const STATUS = \{([^}]*)\}/.exec(http);
  assert.ok(mapa, 'mapa STATUS não encontrado em http.js');
  const status = Object.fromEntries([...mapa[1].matchAll(/(\w+)\s*:\s*(\d{3})/g)].map((m) => [m[1], Number(m[2])]));
  const usados = new Set();
  for (const f of arquivos(LIB)) for (const m of readFileSync(f, 'utf8').matchAll(/new\s+ServicoError\(\s*['"](\w+)['"]/g)) usados.add(m[1]);
  assert.ok(usados.size >= 5, [...usados].join(','));
  for (const c of usados) {
    assert.ok(c in status, `código ServicoError "${c}" sem status HTTP no mapa de http.js`);
    assert.ok(status[c] >= 400 && status[c] < 500, `${c} -> ${status[c]}`);
  }
});
