// Contrato: valor em reais que o leitor vê ou compartilha só sai de formatarReais (src/lib/racha.js).
// Evita "R$ 10.5" ou "R$ 1000.00" montado à mão, que passaria despercebido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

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

// Padrões de valor em reais montado à mão (uma linha). Literais estáticos como 'R$ 0,00' ou 'Valor (R$)' não casam.
const PADROES = [
  /R\$\s*\$\{/, // `R$ ${x}` / `R$${x}`: interpola número logo depois de "R$"
  /R\$\s*['"`]\s*\+/, // 'R$ ' + x
  /\+\s*['"`]\s*R\$/, // x + ' R$'
  /R\$[^\n]*toFixed\(/, // toFixed na mesma linha de "R$"
  /toFixed\([^\n]*R\$/,
  /R\$\s*\{/, // `R$ {x}` em marcação .astro
  /R\$\s*['"`]\s*,/, // ['R$', x].join(' ')
  /currency\s*:|['"`]BRL['"`]/, // Intl.NumberFormat / toLocaleString com moeda BRL
];

function achados(texto, nomeArquivo, excecoes = []) {
  const ruins = [];
  texto.split('\n').forEach((linha, i) => {
    if (!PADROES.some((re) => re.test(linha))) return;
    const t = linha.trim();
    if (excecoes.some((e) => e.arquivo === nomeArquivo && e.linha === t)) return;
    ruins.push(`${nomeArquivo}:${i + 1}: ${t}`);
  });
  return ruins;
}

// Exceções explícitas (arquivo + texto exato da linha).
const EXCECOES_DEFINICAO = [
  // A própria fonte única: onde "R$ 1.234,56" é montado de propósito.
  { arquivo: 'src/lib/racha.js', linha: "return `${neg ? '-' : ''}R$ ${reais},${cent}`;", motivo: 'definição de formatarReais' },
];
// Pendente de revisão do CEO: ocorrência real achada em 05/12 02h. Não alterada nesta tarefa.
const PENDENTE_DE_REVISAO_DO_CEO = [
  { arquivo: 'src/lib/multa.js', linha: "return `R$ ${String(r).replace(/\\B(?=(\\d{3})+(?!\\d))/g, '.')},${c}`;", motivo: 'multa.js tem formatarReais próprio (cópia da de racha.js), pendente de revisão do CEO' },
];
const EXCECOES = [...EXCECOES_DEFINICAO, ...PENDENTE_DE_REVISAO_DO_CEO];

test('valor em reais só é montado por formatarReais (src/lib, src/pages/calculadoras e src/components)', () => {
  const pastas = [join(RAIZ, 'src', 'lib'), join(RAIZ, 'src', 'pages', 'calculadoras'), join(RAIZ, 'src', 'components')];
  const ruins = pastas.flatMap(arquivos).flatMap((arq) => achados(readFileSync(arq, 'utf8'), rel(arq), EXCECOES));
  assert.deepEqual(ruins, [], `Valor em reais montado fora de formatarReais:\n${ruins.join('\n')}`);
});

test('as exceções ainda existem no código (sem exceção velha sobrando)', () => {
  for (const e of EXCECOES) {
    const txt = readFileSync(join(RAIZ, e.arquivo), 'utf8');
    assert.ok(txt.split('\n').some((l) => l.trim() === e.linha), `exceção sem linha correspondente em ${e.arquivo}: ${e.motivo}`);
  }
});

test('o detector reprova os jeitos errados e aceita literais estáticos', () => {
  const ruins = [
    'const t = `R$ ${x.toFixed(2)}`;',
    "const t = 'R$ ' + x;",
    'const t = `Total: R$ ${total}`;',
    'const t = `R$${v}`;',
    "const t = x.toFixed(2) + ' R$';",
    "const t = 'R$ ' + (c / 100).toFixed(2);",
    'const t = "R$" + v.toFixed(2);',
    'const t = `R$ ${v}`;',
    "const f = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });",
    "const t = ['R$', v].join(' ');",
    '<p>Total: R$ {total}</p>',
  ];
  for (const l of ruins) assert.equal(achados(l, 'x.js').length, 1, `deveria reprovar: ${l}`);
  const bons = ["placeholder = 'R$ 0,00';", "label: 'Valor (R$)'", 'const t = `Total: ${formatarReais(c)}`;', "throw new Error('limite de R$ 10.000.000,00.');"];
  for (const l of bons) assert.equal(achados(l, 'x.js').length, 0, `deveria aceitar: ${l}`);
});
