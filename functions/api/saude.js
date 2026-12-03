import { json } from '../../app/lib/http.js';

// GET /api/saude -> 200 {ok:true,db:true} se o D1 responde a SELECT 1; 503 {ok:false,db:false} sem binding ou com erro.
// Pública (liberada de forma explícita em _middleware.js). Nunca devolve a mensagem do erro.
export const onRequestGet = async (ctx) => {
  let db = false;
  try {
    const r = await ctx.env?.DB?.prepare('SELECT 1 AS ok').first();
    db = r?.ok === 1;
  } catch {
    db = false;
  }
  const res = json({ ok: db, db }, db ? 200 : 503);
  res.headers.set('Cache-Control', 'no-store');
  return res;
};
