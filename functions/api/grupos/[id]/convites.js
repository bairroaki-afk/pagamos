import { criarConvite } from '../../../../app/lib/servico.js';
import { json, novoToken, responder, usuarioDe } from '../../../../app/lib/http.js';

// POST /api/grupos/:id/convites -> { token, expiraEm } (uso único, vence em 7 dias)
export const onRequestPost = (ctx) =>
  responder(async () =>
    json(await criarConvite(ctx.env.DB, { usuarioId: usuarioDe(ctx), grupoId: ctx.params.id, token: novoToken() }), 201),
  );
