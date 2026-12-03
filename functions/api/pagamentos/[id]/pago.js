import { marcarPago, ServicoError } from '../../../../app/lib/servico.js';
import { json, responder, usuarioDe } from '../../../../app/lib/http.js';

async function alterar(ctx, pago) {
  const p = await ctx.env.DB.prepare('SELECT grupo_id AS grupoId FROM pagamentos WHERE id = ?').bind(ctx.params.id).first();
  if (!p) throw new ServicoError('nao_encontrado', 'Pagamento não encontrado.');
  return json(await marcarPago(ctx.env.DB, { usuarioId: usuarioDe(ctx), grupoId: p.grupoId, pagamentoId: ctx.params.id, pago }));
}

// POST /api/pagamentos/:id/pago -> marca como pago (só quem recebe)
export const onRequestPost = (ctx) => responder(() => alterar(ctx, true));
// DELETE /api/pagamentos/:id/pago -> volta para pendente (só quem recebe)
export const onRequestDelete = (ctx) => responder(() => alterar(ctx, false));
