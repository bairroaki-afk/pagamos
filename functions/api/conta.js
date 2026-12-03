import { apagarConta } from '../../app/lib/servico.js';
import { json, responder, usuarioDe } from '../../app/lib/http.js';

// DELETE /api/conta -> anonimiza a conta de quem chama. As fotos no R2 serão removidas quando o R2 existir.
export const onRequestDelete = (ctx) =>
  responder(async () => {
    await apagarConta(ctx.env.DB, { usuarioId: usuarioDe(ctx) });
    return json({ ok: true });
  });
