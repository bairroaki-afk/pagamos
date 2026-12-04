// Utilitários HTTP das rotas da API do Pagamos (Pages Functions). Sem dependência de Cloudflare: testável em Node.
import { ServicoError } from './servico.js';

const STATUS = { invalido: 400, sem_permissao: 403, nao_encontrado: 404, convite_invalido: 404, conflito: 409, ja_pago: 409, grande: 413 };

export function json(corpo, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export const erro = (status, mensagem) => json({ erro: mensagem }, status);

/** Corpo JSON obrigatório e do tipo objeto; senão ServicoError 'invalido' (400). */
export async function lerJson(request) {
  let v;
  try {
    v = await request.json();
  } catch {
    throw new ServicoError('invalido', 'Corpo da requisição precisa ser JSON.');
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new ServicoError('invalido', 'Corpo da requisição precisa ser um objeto JSON.');
  return v;
}

/** Roda o handler e converte ServicoError em resposta com o status certo. Erro inesperado vira 500 sem detalhes. */
export async function responder(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ServicoError) return erro(STATUS[e.codigo] ?? 400, e.message);
    console.error('erro inesperado na API', e?.message);
    return erro(500, 'Erro interno.');
  }
}

/** Usuário logado, já posto pelo middleware. Sem ele, 401 (defesa em profundidade se o middleware faltar). */
export const usuarioDe = (ctx) => ctx.data?.usuarioId ?? null;

/** Token de convite: 16 bytes aleatórios em base64url = 22 caracteres (128 bits). */
export function novoToken() {
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
