import { json, responder, usuarioDe, erro } from '../../app/lib/http.js';

// GET /api/eu -> { id, nome } do usuário logado (nada além disso: sem e-mail). 401 sem login vem do middleware.
export const onRequestGet = (ctx) =>
  responder(async () => {
    const id = usuarioDe(ctx);
    if (!id) return erro(401, 'Faça login para continuar.');
    const u = await ctx.env.DB.prepare('SELECT id, nome FROM usuarios WHERE id = ?').bind(id).first();
    if (!u) return erro(401, 'Faça login para continuar.');
    return json({ id: u.id, nome: u.nome });
  });
