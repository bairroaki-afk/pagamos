import { entrarPorConvite } from '../../../app/lib/servico.js';
import { json, responder, usuarioDe } from '../../../app/lib/http.js';

// POST /api/convites/:codigo -> entra no grupo { grupoId, jaMembro }
export const onRequestPost = (ctx) =>
  responder(async () => json(await entrarPorConvite(ctx.env.DB, { usuarioId: usuarioDe(ctx), token: ctx.params.codigo })));
