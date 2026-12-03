import { criarGrupo } from '../../../app/lib/servico.js';
import { listarGrupos } from '../../../app/lib/leitura.js';
import { json, lerJson, responder, usuarioDe } from '../../../app/lib/http.js';

// GET /api/grupos -> meus grupos
export const onRequestGet = (ctx) => responder(async () => json({ grupos: await listarGrupos(ctx.env.DB, usuarioDe(ctx)) }));

// POST /api/grupos { nome } -> { grupoId }
export const onRequestPost = (ctx) =>
  responder(async () => {
    const { nome } = await lerJson(ctx.request);
    return json(await criarGrupo(ctx.env.DB, { usuarioId: usuarioDe(ctx), nome }), 201);
  });
