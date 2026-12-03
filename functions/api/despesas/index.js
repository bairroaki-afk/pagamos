import { lancarDespesa, ServicoError } from '../../../app/lib/servico.js';
import { lerChave } from '../../../app/lib/fotos.js';
import { json, lerJson, responder, usuarioDe } from '../../../app/lib/http.js';

// POST /api/despesas { grupoId, descricao, valorCentavos, participantes, pesos?, pagoPor? }
// Foto: enviada antes em POST /api/grupos/:id/fotos; aqui só recebe a chave (opcional) em fotoChave.
// Foto já ligada a outra despesa: ServicoError 'conflito' → 409 (mapa em http.js).
export const onRequestPost = (ctx) =>
  responder(async () => {
    const b = await lerJson(ctx.request);
    // chave estrita (sem barras extras, ponto, maiúscula na extensão) e do mesmo grupo da despesa
    if (b.fotoChave !== undefined && b.fotoChave !== null && lerChave(b.fotoChave)?.grupoId !== b.grupoId)
      throw new ServicoError('invalido', 'Foto inválida para este grupo.');
    const r = await lancarDespesa(ctx.env.DB, {
      usuarioId: usuarioDe(ctx),
      grupoId: b.grupoId,
      pagoPor: b.pagoPor,
      descricao: b.descricao,
      valorCentavos: b.valorCentavos,
      participantes: b.participantes,
      pesos: b.pesos,
      fotoChave: b.fotoChave,
    });
    return json(r, 201);
  });
