// Checagem de qualidade dos artigos (anti-spam / padrão editorial).
// Uso: node scripts/checar-artigos.mjs [caminho.mdx ...]   (sem argumentos: todos)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const PROIBIDAS = [
  'descubra as maravilhas', 'paraíso escondido', 'em resumo', 'neste artigo', 'sem dúvida alguma',
  'não é segredo', 'joia escondida', 'verdadeiro paraíso', 'experiência inesquecível', 'mergulhe',
  'embarque nessa', 'prepare-se para', 'imperdível para todos',
];
const MIN_PALAVRAS = 1200;

const listar = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? listar(p) : p.endsWith('.mdx') ? [p] : [];
});

const arquivos = process.argv.length > 2 ? process.argv.slice(2) : listar('content');
let falhas = 0;
for (const arq of arquivos) {
  const txt = readFileSync(arq, 'utf8');
  const [, fm = '', ...resto] = txt.split(/^---$/m);
  const corpo = resto.join('---');
  const problemas = [];
  const palavras = corpo.split(/\s+/).filter(Boolean).length;
  if (palavras < MIN_PALAVRAS) problemas.push(`${palavras} palavras (mínimo ${MIN_PALAVRAS})`);
  if (!/^\|.+\|\s*$/m.test(corpo)) problemas.push('sem tabela');
  if (!/^\s*(-|\d+\.)\s+/m.test(corpo)) problemas.push('sem lista');
  const faqs = (fm.match(/- pergunta:/g) ?? []).length;
  if (!/^fontes:/m.test(fm) || !/url:\s*"?https:\/\//.test(fm)) problemas.push('sem fontes oficiais no frontmatter');
  if (faqs < 4) problemas.push(`${faqs} perguntas no FAQ (mínimo 4)`);
  const title = fm.match(/^title:\s*"?(.*?)"?\s*$/m)?.[1] ?? '';
  const desc = fm.match(/^description:\s*"?(.*?)"?\s*$/m)?.[1] ?? '';
  if (title.length > 60) problemas.push(`title com ${title.length} caracteres`);
  if (desc.length > 155) problemas.push(`description com ${desc.length} caracteres`);
  const baixo = corpo.toLowerCase();
  for (const p of PROIBIDAS) if (baixo.includes(p)) problemas.push(`frase proibida: "${p}"`);
  const primeiro = corpo.trim().split(/\n\s*\n/)[0] ?? '';
  if (primeiro.startsWith('#') || primeiro.length < 120) problemas.push('1º parágrafo não traz resposta direta');
  if (problemas.length) { falhas++; console.log(`✗ ${arq}\n   - ${problemas.join('\n   - ')}`); }
  else console.log(`✓ ${arq} (${palavras} palavras)`);
}
process.exit(falhas ? 1 : 0);
