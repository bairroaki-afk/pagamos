import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNumero } from '../src/lib/combustivel.js';
import { parseValorCampo } from '../src/lib/racha.js';
import { parseArea, parsePercentual } from '../src/lib/aluguel.js';
import { parseReais } from '../src/lib/multa.js';

const gigantes = ['9'.repeat(300), '1'.repeat(400), '9'.repeat(20), '1' + '0'.repeat(15)];

for (const g of gigantes) {
  test(`combustivel parseNumero rejeita ${g.length} digitos com "limite"`, () => {
    assert.throws(() => parseNumero(g, 'Distância'), (e) => /Distância/.test(e.message) && /limite/.test(e.message) && !/maior que zero/.test(e.message));
  });
  test(`racha parseValorCampo rejeita ${g.length} digitos com "limite"`, () => {
    assert.throws(() => parseValorCampo(g, 'Total'), (e) => /Total/.test(e.message) && /limite/.test(e.message) && !/maior que zero/.test(e.message));
  });
  test(`aluguel parseArea/parsePercentual rejeitam ${g.length} digitos com "limite" ou "passar"`, () => {
    assert.throws(() => parseArea(g), (e) => /limite/.test(e.message) && !/maior que zero/.test(e.message));
    assert.throws(() => parsePercentual(g), (e) => /passar de 100%/.test(e.message));
  });
  test(`multa parseReais rejeita ${g.length} digitos (null)`, () => {
    assert.equal(parseReais(g), null);
  });
}

test('valores normais continuam funcionando', () => {
  assert.equal(parseNumero('1.234,56', 'Distância'), 123456);
  assert.equal(parseNumero('0000320', 'Distância'), 32000);
  assert.equal(parseValorCampo('1.234,56', 'Total'), 123456);
  assert.equal(parseArea('12,5'), 1250);
  assert.equal(parseReais('1.234,50'), 123450);
});

test('pagina dividir-combustivel: campos de texto passam so pelas libs (sem parse proprio nem type=number)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/pages/calculadoras/dividir-combustivel-viagem.astro', import.meta.url), 'utf8');
  for (const id of ['distancia', 'consumo', 'preco', 'extras']) {
    assert.match(src, new RegExp(`<input id="${id}" type="text"`));
  }
  assert.doesNotMatch(src, /type="number"|parseFloat|parseInt|Number\(\$|\.valueAsNumber/);
  const gigante = '9'.repeat(300);
  assert.throws(() => parseNumero(gigante, 'Distância'), /Distância: passou do limite de 100\.000 km\./);
  assert.throws(() => parseNumero(gigante, 'Consumo do carro'), /Consumo do carro: passou do limite de 100 km\/l\./);
});
