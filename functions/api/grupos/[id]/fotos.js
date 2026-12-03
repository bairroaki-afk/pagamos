import { enviarFoto, exigirMembro, lerCorpoLimitado } from '../../../../app/lib/fotos.js';
import { erro, json, responder, usuarioDe } from '../../../../app/lib/http.js';

// POST /api/grupos/:id/fotos (corpo binário, Content-Type image/jpeg|png|webp, até 5 MB) -> 201 { chave }
// Login é exigido antes (middleware). Sem o binding FOTOS (R2 ainda não criado) responde 503.
// Membro ativo é conferido ANTES de ler o corpo; a leitura para ao passar de 5 MB, mesmo sem Content-Length.
export const onRequestPost = (ctx) =>
  responder(async () => {
    if (!ctx.env.FOTOS) return erro(503, 'O envio de fotos ainda não está disponível.');
    const usuarioId = usuarioDe(ctx);
    if (!usuarioId) return erro(401, 'Faça login para continuar.');
    const grupoId = ctx.params.id;
    if (typeof grupoId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(grupoId)) await exigirMembro(ctx.env.DB, grupoId, usuarioId);
    const bytes = await lerCorpoLimitado(ctx.request);
    const r = await enviarFoto(ctx.env.DB, ctx.env.FOTOS, {
      usuarioId,
      grupoId,
      contentType: ctx.request.headers.get('content-type'),
      bytes,
    });
    return json(r, 201);
  });
