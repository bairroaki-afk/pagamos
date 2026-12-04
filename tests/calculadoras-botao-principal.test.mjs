// UX/UI: o botão principal de cada calculadora (sortear, copiar resumo) precisa de altura mínima de 48 px,
// largura total no celular e anel de foco visível. Confere o fonte (.astro) e o HTML do dist/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CALCULADORAS } from '../src/lib/parceiros-calculadora.js'; // fonte única da lista de calculadoras

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
// Calculadoras com botão de ação: id do botão principal. As demais calculam ao digitar (sem botão).
const PRINCIPAIS = [
  { calc: 'amigo-secreto', id: 'sortear' },
  { calc: 'racha-conta', id: 'copiar' },
  { calc: 'vaquinha-presente', id: 'copiar' },
  { calc: 'dividir-aluguel', id: 'copiar' },
  { calc: 'acerto-de-contas', id: 'copiar' },
  { calc: 'dividir-combustivel-viagem', id: 'copiar' },
];
// Calculadoras sem botão principal (calculam ao digitar). Toda calculadora nova entra em PRINCIPAIS ou aqui.
const SEM_BOTAO = ['das-atrasado', 'desconto-multa', 'ipva-a-vista-ou-parcelado'];
const REQUISITOS = [
  [/min-h-\[48px\]|min-h-12(?:\s|$)|(?:^|\s)h-12(?:\s|$)/, 'altura mínima de 48 px (min-h-[48px])'],
  [/(?:^|\s)w-full(?:\s|$)/, 'largura total (w-full)'],
  [/focus-visible:ring-\d/, 'anel de foco visível (focus-visible:ring-*)'],
];
function botao(html, id) {
  const m = new RegExp(`<button\\b[^>]*\\bid="${id}"[^>]*>`).exec(html);
  assert.ok(m, `botão #${id} não encontrado`);
  return /class="([^"]*)"/.exec(m[0])?.[1] ?? '';
}
function conferir(classes, rotulo) {
  for (const [re, msg] of REQUISITOS) assert.match(classes, re, `${rotulo}: falta ${msg}`);
}

test('toda calculadora está em PRINCIPAIS ou SEM_BOTAO', () => {
  assert.deepEqual([...PRINCIPAIS.map((p) => p.calc), ...SEM_BOTAO].sort(), [...CALCULADORAS].sort());
});

test('sintético: botão sem as classes reprova', () => {
  assert.throws(() => conferir('min-h-[44px] rounded-xl', 'x'));
  assert.throws(() => conferir('min-h-[48px] w-full', 'x'), /foco/);
  conferir('min-h-[48px] w-full focus-visible:ring-4', 'x');
});

for (const { calc, id } of PRINCIPAIS) {
  test(`fonte: ${calc} #${id} tem 48 px, largura total e foco visível`, () => {
    conferir(botao(readFileSync(`${RAIZ}src/pages/calculadoras/${calc}.astro`, 'utf8'), id), `${calc} #${id}`);
  });
  const dist = `${RAIZ}dist/calculadoras/${calc}/index.html`;
  test(`dist: ${calc} #${id} idem`, { skip: existsSync(dist) ? false : 'dist/ não existe: rode npm run build antes' }, () => {
    conferir(botao(readFileSync(dist, 'utf8'), id), `dist ${calc} #${id}`);
  });
}
