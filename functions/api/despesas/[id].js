import { apagarDespesa, ServicoError } from '../../../app/lib/servico.js';
import { removerFotos } from '../../../app/lib/fotos.js';
import { json, responder, usuarioDe } from '../../../app/lib/http.js';

// DELETE /api/despesas/:id -> apaga (lógico). As fotos no R2 são apagadas depois da transação;
// se o R2 falhar, a resposta continua ok e o erro vai para o console.
export const onRequestDelete = (ctx) =>
  responder(async () => {
    const d = await ctx.env.DB.prepare('SELECT grupo_id AS grupoId FROM despesas WHERE id = ?').bind(ctx.params.id).first();
    if (!d) throw new ServicoError('nao_encontrado', 'Despesa não encontrada.');
    const { fotosParaRemover } = await apagarDespesa(ctx.env.DB, { usuarioId: usuarioDe(ctx), grupoId: d.grupoId, despesaId: ctx.params.id });
    await removerFotos(ctx.env, fotosParaRemover);
    return json({ ok: true });
  });
