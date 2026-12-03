// Autenticação das rotas /api/*.
// Login real (Google OAuth) ainda NÃO existe: depende do Flávio criar as credenciais. Até lá, em produção
// toda rota responde 401. O login de DESENVOLVIMENTO só liga quando env.DEV_LOGIN === "1", variável que fica
// apenas em .dev.vars (local, no .gitignore). Nunca definir DEV_LOGIN no painel da Cloudflare.
import { erro } from '../../app/lib/http.js';

const ID_DEV = /^[A-Za-z0-9_-]{1,40}$/;

function cookie(request, nome) {
  const m = (request.headers.get('cookie') ?? '').match(new RegExp(`(?:^|;\\s*)${nome}=([^;]+)`));
  return m ? m[1] : null;
}

// Única rota pública: checagem de saúde (GET /api/saude). Nada de dados do usuário. Comparação exata, sem curinga.
export function rotaPublica(request) {
  return request.method === 'GET' && new URL(request.url).pathname.replace(/[/]+$/, '') === '/api/saude';
}

export async function onRequest(ctx) {
  const { request, env } = ctx;
  if (rotaPublica(request)) return ctx.next();
  let usuarioId = null;
  if (env?.DEV_LOGIN === '1') {
    const id = request.headers.get('x-dev-user') ?? cookie(request, 'dev_user');
    if (id && ID_DEV.test(id)) {
      // cria o usuário de teste se ainda não existir (só neste modo local)
      await env.DB.prepare('INSERT OR IGNORE INTO usuarios (id, nome, email, criado_em) VALUES (?, ?, NULL, ?)')
        .bind(id, id, new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'))
        .run();
      usuarioId = id;
    }
  }
  if (!usuarioId) return erro(401, 'Faça login para continuar.');
  ctx.data.usuarioId = usuarioId;
  return ctx.next();
}
