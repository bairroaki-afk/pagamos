import { lerFoto } from '../../app/lib/fotos.js';
import { erro, responder, usuarioDe } from '../../app/lib/http.js';

// GET /api/fotos?chave=fotos/<grupoId>/<id>.jpg -> a imagem, só para membro ativo do grupo da chave.
// Nunca é pública nem fica em cache compartilhado. Sem o binding FOTOS responde 503.
export const onRequestGet = (ctx) =>
  responder(async () => {
    if (!ctx.env.FOTOS) return erro(503, 'As fotos ainda não estão disponíveis.');
    const chave = new URL(ctx.request.url).searchParams.get('chave');
    const { objeto, tipo } = await lerFoto(ctx.env.DB, ctx.env.FOTOS, { usuarioId: usuarioDe(ctx), chave });
    return new Response(objeto.body, {
      status: 200,
      headers: { 'content-type': tipo, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' },
    });
  });
