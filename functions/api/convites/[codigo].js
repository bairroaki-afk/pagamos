import { entrarPorConvite, verConvite } from '../../../app/lib/servico.js';
import { json, responder, usuarioDe } from '../../../app/lib/http.js';

// POST /api/convites/:codigo -> entra no grupo { grupoId, jaMembro }
export const onRequestPost = (ctx) =>
  responder(async () => json(await entrarPorConvite(ctx.env.DB, { usuarioId: usuarioDe(ctx), token: ctx.params.codigo })));

// GET /api/convites/:codigo -> { grupoNome, convidadoPor, jaMembro } (prévia, não consome o convite)
export const onRequestGet = (ctx) =>
  responder(async () => json(await verConvite(ctx.env.DB, { usuarioId: usuarioDe(ctx), token: ctx.params.codigo })));
