// formatarReais de src/lib/multa.js delega à fonte única de src/lib/racha.js (centavos) e só acrescenta a trava
// "inteiro seguro >= 0" da multa (MultaError). Este teste compara com uma referência independente (a implementação
// antiga, escrita aqui à mão) para provar que os textos da calculadora não mudaram, e que a trava continua valendo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarReais as daMulta, MultaError } from '../src/lib/multa.js';
import { formatarReais as daRacha, RachaError } from '../src/lib/racha.js';

// Referência independente: o que multa.js fazia antes da delegação (só vale para inteiros >= 0).
const referencia = (c) => `R$ ${String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${String(c % 100).padStart(2, '0')}`;

test('mesmas saídas da referência antiga e de racha.js em todo o domínio da multa', () => {
  const valores = [0, 1, 9, 10, 99, 100, 101, 8838, 13016, 19523, 29347, 99999, 100000, 123456, 123456789, 100000000000, Number.MAX_SAFE_INTEGER];
  for (const c of valores) {
    assert.equal(daMulta(c), referencia(c), `referência, centavos=${c}`);
    assert.equal(daMulta(c), daRacha(c), `racha, centavos=${c}`);
  }
  assert.equal(daMulta(29347), 'R$ 293,47');
  assert.equal(daMulta(100000000000), 'R$ 1.000.000.000,00');
});

test('trava da multa: negativo, não inteiro, fora do seguro e não número lançam MultaError (nunca RachaError)', () => {
  for (const ruim of [-1, -100, 1.5, 0.1, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, '100', null, undefined, {}]) {
    assert.throws(() => daMulta(ruim), (e) => e instanceof MultaError && !(e instanceof RachaError), `valor=${String(ruim)}`);
  }
});

test('racha.js continua formatando negativo (contrato próprio); só a multa rejeita', () => {
  assert.equal(daRacha(-1), '-R$ 0,01');
  assert.throws(() => daRacha(1.5), RachaError);
});
