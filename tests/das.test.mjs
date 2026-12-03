import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  diaNumero, diasDeAtraso, mesesDeAtraso, multaCentesimos, multaEmCentavos, parsePercentual, calcular, formatarPercentual, DasError,
} from '../src/lib/das.js';

test('dias de atraso contam do dia seguinte ao vencimento até o pagamento', () => {
  assert.equal(diasDeAtraso('2026-11-20', '2026-11-21'), 1);
  assert.equal(diasDeAtraso('2026-11-20', '2026-11-30'), 10);
  assert.equal(diasDeAtraso('2026-11-20', '2026-12-20'), 30);
  assert.equal(diasDeAtraso('2026-02-20', '2026-03-01'), 9); // fevereiro de 2026 tem 28 dias
  assert.equal(diasDeAtraso('2027-12-20', '2028-03-01'), 72); // passa por 29/02/2028
});

test('sem atraso (pagou até o vencimento) tudo é zero', () => {
  assert.equal(diasDeAtraso('2026-11-20', '2026-11-20'), 0);
  assert.equal(diasDeAtraso('2026-11-20', '2026-11-10'), 0);
  const r = calcular({ valor: 8000, vencimento: '2026-11-20', pagamento: '2026-11-20' });
  assert.deepEqual(r, { valor: 8000, dias: 0, multaPercentual: 0, multa: 0, juros: 0, jurosCompletos: true, total: 8000, atrasado: false, mesmoMes: true });
});

test('multa de 0,33% por dia', () => {
  assert.equal(multaCentesimos(1), 33);
  assert.equal(multaCentesimos(10), 330);
  assert.equal(multaCentesimos(30), 990);
  assert.equal(multaCentesimos(60), 1980);
  assert.equal(multaEmCentavos(8000, 10), 264); // 3,30% de 80,00
  assert.equal(multaEmCentavos(8000, 30), 792); // 9,90%
});

test('teto de 20%', () => {
  assert.equal(multaCentesimos(61), 2000); // 61 x 0,33 = 20,13
  assert.equal(multaCentesimos(1000), 2000);
  assert.equal(multaEmCentavos(8000, 61), 1600);
  assert.equal(multaEmCentavos(8000, 365), 1600);
});

test('centavos corretos e arredondamento (meio centavo sobe)', () => {
  assert.equal(multaEmCentavos(7100, 1), 23); // 23,43 -> 23
  assert.equal(multaEmCentavos(7100, 7), 164); // 164,01 -> 164
  assert.equal(multaEmCentavos(1500, 1), 5); // 4,95 -> 5
  assert.equal(multaEmCentavos(0, 30), 0);
  assert.equal(multaEmCentavos(1, 61), 0); // 0,2 -> 0
  assert.equal(multaEmCentavos(3, 61), 1); // 0,6 -> 1
});

test('pagamento no mesmo mês do vencimento: juros 0, só multa (art. 61, § 3º)', () => {
  const r = calcular({ valor: 8000, vencimento: '2026-11-20', pagamento: '2026-11-30' });
  assert.equal(r.multa, 264);
  assert.equal(r.juros, 0);
  assert.equal(r.jurosCompletos, true);
  assert.equal(r.mesmoMes, true);
  assert.equal(r.total, 8264);
  // Selic informada não muda nada no mesmo mês
  assert.equal(calcular({ valor: 8000, vencimento: '2026-11-20', pagamento: '2026-11-30', selicCentesimos: 107 }).juros, 0);
});

test('mês seguinte, Selic vazia: só 1% do mês do pagamento, marcado como estimativa mínima', () => {
  const r = calcular({ valor: 8000, vencimento: '2026-11-20', pagamento: '2026-12-01' });
  assert.equal(r.dias, 11);
  assert.equal(r.multa, 290); // 3,63% de 80,00 = 2,904
  assert.equal(r.juros, 80); // 1% de 80,00
  assert.equal(r.jurosCompletos, false);
  assert.equal(r.mesmoMes, false);
  assert.equal(r.total, 8000 + 290 + 80);
});

test('meses de atraso (calendário)', () => {
  assert.equal(mesesDeAtraso('2026-11-20', '2026-11-30'), 0);
  assert.equal(mesesDeAtraso('2026-11-30', '2026-12-01'), 1);
  assert.equal(mesesDeAtraso('2026-11-20', '2027-01-05'), 2);
  assert.equal(mesesDeAtraso('2026-11-20', '2026-11-10'), 0);
});

test('Selic informada: juros = (Selic acumulada + 1%) sobre o valor', () => {
  const r = calcular({ valor: 8000, vencimento: '2026-11-20', pagamento: '2027-01-30', selicCentesimos: parsePercentual('1,07') });
  assert.equal(r.dias, 71); // dois meses depois do vencimento
  assert.equal(r.multaPercentual, 2000);
  assert.equal(r.multa, 1600);
  assert.equal(r.juros, 166); // 2,07% de 80,00 = 1,656 -> 1,66
  assert.equal(r.jurosCompletos, true);
  assert.equal(r.total, 8000 + 1600 + 166);
  // Selic 0 informada conta como informada
  const z = calcular({ valor: 8000, vencimento: '2026-11-20', pagamento: '2026-12-30', selicCentesimos: 0 });
  assert.equal(z.jurosCompletos, true);
  assert.equal(z.juros, 80);
});

test('parsePercentual', () => {
  assert.equal(parsePercentual('1,07'), 107);
  assert.equal(parsePercentual('1.07%'), 107);
  assert.equal(parsePercentual('2'), 200);
  assert.equal(parsePercentual('0,5'), 50);
  assert.equal(parsePercentual(''), null);
  assert.equal(parsePercentual('abc'), null);
  assert.equal(parsePercentual('-1'), null);
  assert.equal(parsePercentual('1,234'), null);
  assert.equal(parsePercentual(null), null);
});

test('formatarPercentual', () => {
  assert.equal(formatarPercentual(330), '3,30%');
  assert.equal(formatarPercentual(2000), '20,00%');
  assert.equal(formatarPercentual(33), '0,33%');
});

test('entradas inválidas', () => {
  assert.equal(diaNumero('2026-02-30'), null);
  assert.equal(diaNumero('20/11/2026'), null);
  assert.throws(() => diasDeAtraso('2026-02-30', '2026-03-01'), DasError);
  assert.throws(() => diasDeAtraso('', '2026-03-01'), DasError);
  assert.throws(() => calcular({ valor: -1, vencimento: '2026-11-20', pagamento: '2026-11-21' }), DasError);
  assert.throws(() => calcular({ valor: 80.5, vencimento: '2026-11-20', pagamento: '2026-11-21' }), DasError);
  assert.throws(() => multaCentesimos(-1), DasError);
});
