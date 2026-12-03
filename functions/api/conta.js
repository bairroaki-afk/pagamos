import { apagarConta } from '../../app/lib/servico.js';
import { removerFotos } from '../../app/lib/fotos.js';
import { json, responder, usuarioDe } from '../../app/lib/http.js';

// DELETE /api/conta -> anonimiza a conta de quem chama. As fotos no R2 são apagadas depois da transação;
// se o R2 falhar, a resposta continua ok e o erro vai para o console.
export const onRequestDelete = (ctx) =>
  responder(async () => {
    const { fotosParaRemover } = await apagarConta(ctx.env.DB, { usuarioId: usuarioDe(ctx) });
    await removerFotos(ctx.env, fotosParaRemover);
    return json({ ok: true });
  });
