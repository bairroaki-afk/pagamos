import { apagarDespesa, ServicoError } from '../../../app/lib/servico.js';
import { json, responder, usuarioDe } from '../../../app/lib/http.js';

// DELETE /api/despesas/:id -> apaga (lógico). As fotos no R2 serão removidas quando o R2 existir.
export const onRequestDelete = (ctx) =>
  responder(async () => {
    const d = await ctx.env.DB.prepare('SELECT grupo_id AS grupoId FROM despesas WHERE id = ?').bind(ctx.params.id).first();
    if (!d) throw new ServicoError('nao_encontrado', 'Despesa não encontrada.');
    await apagarDespesa(ctx.env.DB, { usuarioId: usuarioDe(ctx), grupoId: d.grupoId, despesaId: ctx.params.id });
    return json({ ok: true });
  });
