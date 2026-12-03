import { lancarDespesa } from '../../../app/lib/servico.js';
import { json, lerJson, responder, usuarioDe } from '../../../app/lib/http.js';

// POST /api/despesas { grupoId, descricao, valorCentavos, participantes, pesos?, pagoPor? }
// Foto de cupom não passa por aqui: o envio ao R2 ainda não existe.
export const onRequestPost = (ctx) =>
  responder(async () => {
    const b = await lerJson(ctx.request);
    const r = await lancarDespesa(ctx.env.DB, {
      usuarioId: usuarioDe(ctx),
      grupoId: b.grupoId,
      pagoPor: b.pagoPor,
      descricao: b.descricao,
      valorCentavos: b.valorCentavos,
      participantes: b.participantes,
      pesos: b.pesos,
    });
    return json(r, 201);
  });
