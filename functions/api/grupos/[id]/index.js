import { detalharGrupo } from '../../../../app/lib/leitura.js';
import { json, responder, usuarioDe } from '../../../../app/lib/http.js';

// GET /api/grupos/:id -> grupo, membros, despesas e pagamentos (só membro ativo)
export const onRequestGet = (ctx) => responder(async () => json(await detalharGrupo(ctx.env.DB, usuarioDe(ctx), ctx.params.id)));
