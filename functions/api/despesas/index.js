import { lancarDespesa, ServicoError } from '../../../app/lib/servico.js';
import { lerChave, descartarFotoOrfa } from '../../../app/lib/fotos.js';
import { json, lerJson, responder, usuarioDe } from '../../../app/lib/http.js';

// POST /api/despesas { grupoId, descricao, valorCentavos, participantes, pesos?, pagoPor? }
// Foto: enviada antes em POST /api/grupos/:id/fotos; aqui só recebe a chave (opcional) em fotoChave.
// Se o lançamento falhar, a foto enviada é apagada do R2 (descartarFotoOrfa), salvo se alguma despesa já usa a chave.
// Foto já ligada a outra despesa: ServicoError 'conflito' → 409 (mapa em http.js).
export const onRequestPost = (ctx) =>
  responder(async () => {
    const b = await lerJson(ctx.request);
    // chave estrita (sem barras extras, ponto, maiúscula na extensão) e do mesmo grupo da despesa
    if (b.fotoChave !== undefined && b.fotoChave !== null && lerChave(b.fotoChave)?.grupoId !== b.grupoId)
      throw new ServicoError('invalido', 'Foto inválida para este grupo.');
    const usuarioId = usuarioDe(ctx);
    let r;
    try {
      r = await lancarDespesa(ctx.env.DB, {
        usuarioId,
        grupoId: b.grupoId,
        pagoPor: b.pagoPor,
        descricao: b.descricao,
        valorCentavos: b.valorCentavos,
        participantes: b.participantes,
        pesos: b.pesos,
        fotoChave: b.fotoChave,
      });
    } catch (e) {
      if (typeof b.fotoChave === 'string') await descartarFotoOrfa(ctx.env.DB, ctx.env, { usuarioId, grupoId: b.grupoId, chave: b.fotoChave });
      throw e;
    }
    return json(r, 201);
  });
