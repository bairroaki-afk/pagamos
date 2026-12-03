import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  limparNomes, lerPares, sortear, inteiroAleatorio, montarMensagem, linkWhatsApp, AmigoError,
} from '../src/lib/amigo-secreto.js';

const nomes = (n) => Array.from({ length: n }, (_, i) => `P${i + 1}`);

function valida(res, lista, pares = []) {
  assert.equal(res.length, lista.length);
  assert.deepEqual(res.map((r) => r.de), lista);
  assert.equal(new Set(res.map((r) => r.para)).size, lista.length, 'cada um recebe exatamente 1 vez');
  assert.deepEqual([...res.map((r) => r.para)].sort(), [...lista].sort());
  for (const r of res) assert.notEqual(r.de, r.para);
  for (const [a, b] of pares) {
    const ra = res.find((r) => r.de === lista[a]);
    const rb = res.find((r) => r.de === lista[b]);
    assert.notEqual(ra.para, lista[b]);
    assert.notEqual(rb.para, lista[a]);
  }
}

test('ninguém tira a si mesmo e todos dão e recebem 1 vez (muitas repetições)', () => {
  for (let t = 0; t < 300; t++) {
    const n = 3 + (t % 10);
    const l = nomes(n);
    valida(sortear(l), l);
  }
});

test('pares proibidos são respeitados nos dois sentidos', () => {
  const l = nomes(6);
  const pares = [[0, 1], [2, 3], [4, 5]];
  for (let t = 0; t < 300; t++) valida(sortear(l, pares), l, pares);
});

test('grupo de 3 sem restrição sempre forma um ciclo válido', () => {
  const l = nomes(3);
  for (let t = 0; t < 100; t++) valida(sortear(l), l);
});

test('caso impossível: 3 pessoas com 2 pares proibidos', () => {
  assert.throws(() => sortear(nomes(3), [[0, 1], [1, 2]]), AmigoError);
  assert.throws(() => sortear(nomes(3), [[0, 1], [0, 2]]), /Não existe sorteio possível/);
});

test('caso impossível: alguém proibido com todos os outros', () => {
  assert.throws(() => sortear(nomes(4), [[0, 1], [0, 2], [0, 3]]), AmigoError);
});

test('menos de 3 pessoas é recusado', () => {
  assert.throws(() => limparNomes('Ana\nBia'), /pelo menos 3/);
  assert.throws(() => sortear(['A', 'B']), AmigoError);
});

test('limparNomes: espaços, linhas vazias e vírgulas', () => {
  assert.deepEqual(limparNomes('  Ana  \n\n Bruno ,Carla;  Dani Souza '), ['Ana', 'Bruno', 'Carla', 'Dani Souza']);
  assert.deepEqual(limparNomes(['A', ' ', 'B', 'C']), ['A', 'B', 'C']);
});

test('limparNomes: nomes repetidos (sem diferenciar maiúscula ou acento) são recusados', () => {
  assert.throws(() => limparNomes('Ana\nana\nBia'), /mais de uma vez/);
  assert.throws(() => limparNomes('José\nJose\nBia'), AmigoError);
});

test('limparNomes: limite máximo', () => {
  assert.throws(() => limparNomes(nomes(41)), /limite/);
  assert.equal(limparNomes(nomes(40)).length, 40);
});

test('lerPares: lê pares, ignora vazias e valida nomes', () => {
  const l = ['Ana', 'Bruno', 'Carla', 'Dani'];
  assert.deepEqual(lerPares('Ana + Bruno\n\n carla+dani ', l), [[0, 1], [2, 3]]);
  assert.deepEqual(lerPares('', l), []);
  assert.throws(() => lerPares('Ana + Zé', l), /não está na lista/);
  assert.throws(() => lerPares('Ana', l), AmigoError);
  assert.throws(() => lerPares('Ana + Ana', l), /mesma pessoa/);
  assert.throws(() => lerPares('Ana + Bruno + Carla', l), AmigoError);
});

test('sortear com gerador injetado é determinístico e válido', () => {
  let s = 1;
  const alea = (n) => { s = (s * 48271) % 2147483647; return s % n; };
  const l = nomes(7);
  valida(sortear(l, [[0, 1]], alea), l, [[0, 1]]);
});

test('inteiroAleatorio fica no intervalo', () => {
  for (let i = 0; i < 200; i++) {
    const v = inteiroAleatorio(7);
    assert.ok(Number.isInteger(v) && v >= 0 && v < 7);
  }
});

test('mensagem e link do WhatsApp (sem número)', () => {
  const m = montarMensagem({ de: 'Ana', para: 'Bruno' }, 'R$ 50,00');
  assert.match(m, /Oi, Ana! No amigo secreto você tirou: Bruno\. Valor combinado: R\$ 50,00\./);
  assert.ok(!montarMensagem({ de: 'Ana', para: 'Bruno' }).includes('Valor combinado'));
  const link = linkWhatsApp(m);
  assert.ok(link.startsWith('https://wa.me/?text='));
  assert.ok(!/wa\.me\/\d/.test(link));
});

test('40 pessoas, restrição apertada (só vizinhos no círculo): acha solução e rápido', () => {
  const l = nomes(40);
  const pares = [];
  for (let i = 0; i < 40; i++) for (let j = i + 1; j < 40; j++) if (Math.min(j - i, 40 - (j - i)) > 1) pares.push([i, j]);
  for (let t = 0; t < 5; t++) {
    const ini = Date.now();
    valida(sortear(l, pares), l, pares);
    assert.ok(Date.now() - ini < 3000, 'demorou demais');
  }
});

test('40 pessoas, caso impossível é detectado em poucos segundos', () => {
  const pares = [];
  for (let j = 1; j < 39; j++) pares.push([0, j], [1, j]);
  const ini = Date.now();
  assert.throws(() => sortear(nomes(40), pares), /Não existe sorteio possível/);
  assert.ok(Date.now() - ini < 3000, 'demorou demais');
});

test('sem restrição, os 9 sorteios possíveis de 4 pessoas saem com frequência parecida', () => {
  const c = new Map();
  const l = nomes(4);
  for (let t = 0; t < 9000; t++) {
    const k = sortear(l).map((r) => r.para).join();
    c.set(k, (c.get(k) || 0) + 1);
  }
  assert.equal(c.size, 9);
  for (const v of c.values()) assert.ok(v > 800 && v < 1200, `frequência fora do esperado: ${v}`);
});
