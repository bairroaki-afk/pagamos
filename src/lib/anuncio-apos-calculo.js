// Avisa o bloco de anúncio "meio" (Anuncio com aguardarResultado) que houve um cálculo com resultado válido.
// Idempotente: só o primeiro aviso conta (o bloco escuta com { once: true }). Sem DOM, não faz nada.
export const EVENTO_CALCULO_VALIDO = 'calculo-valido';
export function avisarCalculoValido(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || typeof doc.dispatchEvent !== 'function') return false;
  doc.dispatchEvent(new Event(EVENTO_CALCULO_VALIDO));
  return true;
}
