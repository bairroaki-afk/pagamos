// Teste de mutação da divisão do app (v1): quebra uma regra por vez numa CÓPIA temporária
// de src/lib/racha.js e app/lib/divisao.js e exige que os testes da divisão reprovem.
// Nada no projeto é alterado. Uso: npm run test:mutacao
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const RACHA = 'src/lib/racha.js';
const DIVISAO = 'app/lib/divisao.js';
const testes = readdirSync(join(raiz, 'tests')).filter((f) => /^app-divisao.*\.test\.mjs$/.test(f));

// [arquivo, trecho original, trecho mutante, descrição]
export const MUTANTES = [
  [RACHA, 'a.r === b.r ? a.i - b.i', 'a.r === b.r ? b.i - a.i', 'empate dá o centavo ao último da lista'],
  [RACHA, 'a.r > b.r ? -1 : 1', 'a.r > b.r ? 1 : -1', 'centavo vai para o menor resto'],
  [RACHA, 'out[i] += 1;', 'out[i] += 2;', 'distribui 2 centavos por vez'],
  [RACHA, 'if (sobra <= 0) break;', 'if (sobra < 0) break;', 'distribui um centavo a mais'],
  [RACHA, '(T * BigInt(p)) / soma)', '(T * BigInt(p) + soma - 1n) / soma)', 'arredonda a base para cima'],
  [RACHA, 'let sobra = Number(T - base', 'let sobra = Number(T - 1n - base', 'perde um centavo da sobra'],
  [DIVISAO, 'valorCentavos <= 0 ||', 'valorCentavos < 0 ||', 'aceita despesa de 0 centavo'],
  [DIVISAO, 'valorCentavos > MAX_CENTAVOS', 'valorCentavos > MAX_CENTAVOS + 1', 'aceita valor acima do limite'],
  [DIVISAO, 'new Set(participantes).size !== participantes.length', 'false', 'aceita participante repetido'],
  [DIVISAO, 'x < 0', 'x < -1', 'aceita peso negativo'],
  [DIVISAO, "d.usuarioId !== pagoPor && d.valorCentavos > 0", 'd.valorCentavos > 0', 'pagador cobra de si mesmo'],
  [DIVISAO, "d.usuarioId !== pagoPor && d.valorCentavos > 0", "d.usuarioId !== pagoPor && d.valorCentavos >= 0", 'gera cobrança de 0 centavo'],
  [DIVISAO, "status: 'pendente' }))", "status: 'pago' }))", 'cobrança nasce como paga'],
  [DIVISAO, 'map((d) => ({ de: d.usuarioId, para: pagoPor,', 'map((d) => ({ de: pagoPor, para: d.usuarioId,', 'cobrança na direção errada'],
  [DIVISAO, 'map((usuarioId, i) => ({ usuarioId, valorCentavos: valores[i] }))', 'map((usuarioId, i) => ({ usuarioId, valorCentavos: valores[participantes.length - 1 - i] }))', 'parte trocada entre participantes'],
];
// Equivalente (não entra na lista): tirar `if (p === 0) continue;` de repartir. Peso 0 tem resto 0 e a sobra
// acaba antes de chegar nele, então a saída não muda. O caso fica coberto pelo teste "peso 0 nunca recebe centavo".

function rodar() {
  const sobreviventes = [];
  for (const [arq, de, para, desc] of MUTANTES) {
    const original = readFileSync(join(raiz, arq), 'utf8');
    if (!original.includes(de)) throw new Error(`Trecho não encontrado em ${arq}: ${de} (atualize a lista de mutantes)`);
    const dir = mkdtempSync(join(tmpdir(), 'pagamos-mutante-'));
    try {
      for (const f of [RACHA, DIVISAO, ...testes.map((t) => `tests/${t}`)]) {
        mkdirSync(join(dir, dirname(f)), { recursive: true });
        copyFileSync(join(raiz, f), join(dir, f));
      }
      writeFileSync(join(dir, arq), original.replace(de, para));
      const r = spawnSync(process.execPath, ['--test', ...testes.map((t) => `tests/${t}`)], { cwd: dir, encoding: 'utf8' });
      const morto = r.status !== 0;
      console.log(`${morto ? 'morto      ' : 'SOBREVIVEU '} ${desc}`);
      if (!morto) sobreviventes.push(desc);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  console.log(`\n${MUTANTES.length - sobreviventes.length} de ${MUTANTES.length} mutantes mortos.`);
  if (sobreviventes.length) {
    console.error(`Sobreviventes: ${sobreviventes.join('; ')}`);
    process.exit(1);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) rodar();
