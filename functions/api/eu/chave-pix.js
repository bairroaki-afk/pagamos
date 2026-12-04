import { lerChavePix, salvarChavePix, apagarChavePix } from '../../../app/lib/servico.js';
import { json, lerJson, responder, usuarioDe } from '../../../app/lib/http.js';

// A chave Pix é só da própria pessoa: as três rotas usam o usuário logado e nunca um id vindo do cliente.
// GET /api/eu/chave-pix -> { chave: string|null } (a minha)
export const onRequestGet = (ctx) => responder(async () => json(await lerChavePix(ctx.env.DB, { usuarioId: usuarioDe(ctx) })));
// PUT /api/eu/chave-pix { chave } -> salva (CPF, CNPJ, e-mail, +55... ou chave aleatória); inválida = 400
export const onRequestPut = (ctx) =>
  responder(async () => {
    const b = await lerJson(ctx.request);
    return json(await salvarChavePix(ctx.env.DB, { usuarioId: usuarioDe(ctx), chave: b.chave }));
  });
// DELETE /api/eu/chave-pix -> apaga a minha chave
export const onRequestDelete = (ctx) => responder(async () => json(await apagarChavePix(ctx.env.DB, { usuarioId: usuarioDe(ctx) })));
