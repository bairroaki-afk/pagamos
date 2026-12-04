// Guardas de fonte: aviso "Desfazer" da tela do grupo e bloco de anúncio "meio" que espera o primeiro cálculo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EVENTO_CALCULO_VALIDO, avisarCalculoValido } from '../src/lib/anuncio-apos-calculo.js';

const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const CALCS = ['amigo-secreto', 'das-atrasado', 'desconto-multa', 'ipva-a-vista-ou-parcelado', 'racha-conta', 'vaquinha-presente'];

test('grupo.astro: aviso role=status, Desfazer de 48px, foco no cartão, sem innerHTML', () => {
  const s = ler('src/pages/app/grupo.astro');
  assert.match(s, /id="aviso" role="status"/);
  assert.match(s, /Desfazer[\s\S]{0,200}min-h-\[48px\]|min-h-\[48px\][\s\S]{0,200}'Desfazer'/);
  assert.match(s, /focarCartao\(chaveCartao\(d, valor\)\)/);
  assert.match(s, /AVISO_PAGAMENTO_MS/);
  assert.doesNotMatch(s, /innerHTML|insertAdjacentHTML|outerHTML/);
});

test('Anuncio: modo aguardarResultado reserva espaço, esconde sem display e só carrega o anúncio após o evento', () => {
  const s = ler('src/components/Anuncio.astro');
  assert.match(s, /anuncio-aguarda[^"]*min-h-\[280px\]/);
  // cartão neutro visível (rótulo "Publicidade", sem texto de clique); só o <ins> fica oculto até o cálculo
  assert.match(s, /\.anuncio-aguarda:not\(\[data-liberado\]\) ins\s*\{\s*visibility:\s*hidden/);
  assert.doesNotMatch(s, /\.anuncio-aguarda:not\(\[data-liberado\]\)\s*\{[^}]*visibility/);
  assert.doesNotMatch(s.split('data-anuncio-aguarda')[1].split('<script')[0], /clique|toque|veja|saiba|ofert/i);
  assert.doesNotMatch(s, /:not\(\[data-liberado\]\)\s*\{[^}]*display:\s*none/); // display:none na espera causaria CLS
  assert.match(s, /@media \(scripting: none\)\s*\{\s*\.anuncio-aguarda\s*\{\s*display:\s*none/);
  assert.ok(s.includes(`'${EVENTO_CALCULO_VALIDO}'`), 'evento do componente = evento da lib');
  // o push do modo aguardar está dentro do listener (uma única chamada fora dele, no modo normal)
  const bloco = s.split('data-anuncio-aguarda')[1];
  assert.match(bloco, /addEventListener\('calculo-valido'[\s\S]*push\(\{\}\)/);
  assert.match(s, /aria-label="Publicidade"/);
  assert.match(s, /const ativo = Boolean\(SITE\.adsenseClient && slot\)/); // continua invisível sem slot
});

test('calculadoras: bloco "meio" aguarda resultado; "fim" não muda; cada uma avisa o cálculo válido', () => {
  for (const c of CALCS) {
    const s = ler(`src/pages/calculadoras/${c}.astro`);
    assert.match(s, /<Anuncio posicao="meio" aguardarResultado \/>/, c);
    assert.match(s, /<Anuncio posicao="fim" \/>/, c);
    assert.match(s, /avisarCalculoValido\(\);/, c);
  }
});

test('avisarCalculoValido dispara o evento uma vez por chamada e não quebra sem DOM', () => {
  const chamadas = [];
  const doc = { dispatchEvent: (e) => chamadas.push(e.type) };
  assert.equal(avisarCalculoValido(doc), true);
  assert.deepEqual(chamadas, [EVENTO_CALCULO_VALIDO]);
  assert.equal(avisarCalculoValido(null), false);
});

test('dist/: sem slot configurado o bloco meio continua invisível (nada de aside de anúncio nem placeholder)', async () => {
  const { existsSync } = await import('node:fs');
  const f = new URL('../dist/calculadoras/racha-conta/index.html', import.meta.url);
  if (!existsSync(f)) return;
  const html = readFileSync(f, 'utf8');
  const cfg = ler('src/config.ts');
  const semSlot = /adsenseSlots:\s*\{\s*topo:\s*'',\s*meio:\s*'',\s*fim:\s*''\s*\}/.test(cfg);
  if (semSlot) assert.doesNotMatch(html, /anuncio-aguarda"|data-anuncio-aguarda/);
});
