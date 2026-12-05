// Contrato: porcentagens nunca saem como "100,0%" ou "N,0%" e o rótulo "% do aluguel" tem uma só fonte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dividirAluguel, percentuaisDoImovel, rotulosPercentuais } from '../src/lib/aluguel.js';
import { formatarPercentual } from '../src/lib/das.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const EXT = /\.(js|mjs|ts|astro)$/;

function arquivos(dir) {
  const out = [];
  for (const nome of readdirSync(dir)) {
    const p = join(dir, nome);
    if (statSync(p).isDirectory()) out.push(...arquivos(p));
    else if (EXT.test(nome)) out.push(p);
  }
  return out;
}
const rel = (p) => relative(RAIZ, p).split(sep).join('/');
const ler = (p) => readFileSync(p, 'utf8');

test('formato de %: nenhuma saída tem "N,0%" (comportamento real e padrões claros no código)', () => {
  // 1) Comportamento: funções exportadas que formatam %.
  const casos = [[100], [100000, 0], [6000, 4000], [1000, 1000, 1000], [3335, 3335, 3330], [9996, 4], [0, 0], [1, 0], [5000, 5000], [2500, 7500]];
  for (const partes of casos) {
    for (const x of percentuaisDoImovel(partes)) {
      assert.ok(!/\d,0%/.test(x.texto), `percentuaisDoImovel(${JSON.stringify(partes)}) gerou "${x.texto}"`);
      assert.ok(!/^100%$/.test(x.texto) || partes.filter((c) => c > 0).length <= 1, `100% com várias partes: ${x.texto}`);
    }
  }
  for (const area of [[1200, 800], [1000, 1000, 1000], [1000]]) {
    const r = dividirAluguel({ aluguelCentavos: 100000, modo: 'proporcional', moradores: area.map((a) => ({ nome: 'Ana', areaCentesimos: a })) });
    for (const comNome of [false, true]) {
      for (const x of rotulosPercentuais(r, comNome) ?? []) assert.ok(!/\d,0%/.test(x.rotulo), `rótulo com ",0%": ${x.rotulo}`);
    }
  }
  for (const c of [0, 100, 330, 2000]) assert.ok(!/\d,0%/.test(formatarPercentual(c)), `formatarPercentual(${c}) = ${formatarPercentual(c)}`);

  // 2) Varredura só de padrões claros: literal ",0%" ou toFixed(1) na mesma linha de um "%".
  const pastas = [join(RAIZ, 'src', 'lib'), join(RAIZ, 'src', 'pages', 'calculadoras')];
  const ruins = [];
  for (const arq of pastas.flatMap(arquivos)) {
    ler(arq).split('\n').forEach((linha, i) => {
      if (/\d,0%/.test(linha) || /toFixed\(1\)[^\n]*%/.test(linha) || /%[^\n]*toFixed\(1\)/.test(linha)) ruins.push(`${rel(arq)}:${i + 1}: ${linha.trim()}`);
    });
  }
  assert.deepEqual(ruins, [], `Formato de % que pode gerar "N,0%":\n${ruins.join('\n')}`);
});

test('rótulo "% do aluguel" só é montado em src/lib/aluguel.js', () => {
  const montagem = [/%\s*do aluguel/, /\}\s*do aluguel/, /\+\s*['"`]\s*do aluguel/];
  const ruins = [];
  for (const arq of arquivos(join(RAIZ, 'src'))) {
    if (rel(arq) === 'src/lib/aluguel.js') continue;
    ler(arq).split('\n').forEach((linha, i) => {
      if (montagem.some((re) => re.test(linha))) ruins.push(`${rel(arq)}:${i + 1}: ${linha.trim()}`);
    });
  }
  assert.deepEqual(ruins, [], `Rótulo de % do aluguel montado fora de aluguel.js (use rotulosPercentuais):\n${ruins.join('\n')}`);
  // a fonte única continua montando o rótulo
  assert.match(ler(join(RAIZ, 'src', 'lib', 'aluguel.js')), /do aluguel/);
});
