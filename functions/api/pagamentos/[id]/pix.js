import { montarPixDoPagamento, ServicoError } from '../../../../app/lib/servico.js';
import { json, responder, usuarioDe } from '../../../../app/lib/http.js';

// GET /api/pagamentos/:id/pix -> { valorCentavos, recebedorNome, copiaECola|null }. Só quem DEVE (e é membro do grupo).
// Nada é gravado: o Pagamos só monta o texto; o Pix vai direto da pessoa para o recebedor, pelo banco dela.
export const onRequestGet = (ctx) =>
  responder(async () => {
    const p = await ctx.env.DB.prepare('SELECT grupo_id AS grupoId FROM pagamentos WHERE id = ?').bind(ctx.params.id).first();
    if (!p) throw new ServicoError('nao_encontrado', 'Pagamento não encontrado.');
    return json(await montarPixDoPagamento(ctx.env.DB, { usuarioId: usuarioDe(ctx), grupoId: p.grupoId, pagamentoId: ctx.params.id }));
  });
