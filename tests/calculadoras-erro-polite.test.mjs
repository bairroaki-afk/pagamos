import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../src/pages/calculadoras/', import.meta.url);
const arquivos = readdirSync(dir).filter((f) => f.endsWith('.astro'));

test('há calculadoras para varrer', () => {
  assert.ok(arquivos.length >= 9);
});

for (const f of arquivos) {
  const src = readFileSync(new URL(f, dir), 'utf8');
  test(`${f}: sem role="alert" (erro é aria-live polite)`, () => {
    assert.doesNotMatch(src, /role=["']alert["']/);
  });
  test(`${f}: elemento de erro (id="erro") tem aria-live="polite"`, () => {
    const tag = src.match(/<[a-z]+\b[^>]*\bid="erro"[^>]*>/);
    if (!tag) return; // calculadora sem área de erro própria
    assert.match(tag[0], /aria-live="polite"/);
  });
}
