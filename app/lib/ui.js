// Lógica pura das telas do app (sem DOM): formatação, escape, estado da resposta da API e agrupamento das dívidas.
// As telas usam textContent para todo dado vindo da API; escaparHtml existe só como defesa extra e para teste.

export const MSG_TESTE_FECHADO = 'O app do Pagamos está em teste fechado. Em breve você poderá criar seu grupo aqui.';
export const MSG_ERRO_GERAL = 'Não conseguimos carregar agora. Tente de novo.';
export const MSG_NAO_MEMBRO = 'Você não faz parte deste grupo.';

import { parseValor } from '../../src/lib/racha.js';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Centavos inteiros -> "R$ 1.234,56". Valor inválido vira "R$ 0,00" (nunca "NaN"). */
export function formatarCentavos(c) {
  const n = Number(c);
  return BRL.format(Number.isFinite(n) ? Math.trunc(n) / 100 : 0).replace(/ /g, ' ');
}

export function escaparHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

/** Estado da tela a partir do status HTTP: ok | teste_fechado (401) | nao_membro (403/404) | erro. */
export function estadoDaResposta(status) {
  if (status >= 200 && status < 300) return 'ok';
  if (status === 401) return 'teste_fechado';
  if (status === 403 || status === 404) return 'nao_membro';
  return 'erro';
}

/** "2026-12-02T10:00:00Z" -> "02/12"; qualquer outra coisa -> "". */
export function dataCurta(iso) {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  return m ? `${m[2]}/${m[1]}` : '';
}

/** Valida o nome do grupo (mesmas mensagens da tela 3). Devolve { ok, nome } ou { ok:false, erro }. */
export function validarNomeGrupo(entrada) {
  const nome = String(entrada ?? '').trim();
  if (!nome) return { ok: false, erro: 'Dê um nome ao grupo.' };
  if (nome.length > 60) return { ok: false, erro: 'Use até 60 caracteres.' };
  return { ok: true, nome };
}

/** "5 pessoas" / "1 pessoa". */
export const rotuloPessoas = (n) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'}`;

/**
 * Agrupa pagamentos por par (de -> para) e status. Devolve { pendentes, pagos }, cada item
 * { de, para, centavos, nomeDe, nomePara }. Nome ausente vira "Ex-membro".
 */
export function agruparDividas(pagamentos = [], membros = []) {
  const nome = new Map(membros.map((m) => [m.usuarioId, m.nome]));
  const soma = { pendente: new Map(), pago: new Map() };
  for (const p of pagamentos) {
    const alvo = soma[p.status];
    if (!alvo || p.de === p.para) continue;
    const k = `${p.de}\u0000${p.para}`;
    alvo.set(k, (alvo.get(k) ?? 0) + (Number(p.valorCentavos) || 0));
  }
  const lista = (mapa) =>
    [...mapa].map(([k, centavos]) => {
      const [de, para] = k.split('\u0000');
      return { de, para, centavos, nomeDe: nome.get(de) ?? 'Ex-membro', nomePara: nome.get(para) ?? 'Ex-membro' };
    }).filter((d) => d.centavos > 0);
  return { pendentes: lista(soma.pendente), pagos: lista(soma.pago) };
}

/** Frase "Ana deve R$ 32,50 a Zé" (ou "pagou ... a" quando pago). */
export const fraseDivida = (d, pago = false) => `${d.nomeDe} ${pago ? 'pagou' : 'deve'} ${formatarCentavos(d.centavos)} a ${d.nomePara}`;

/** Linha de apoio da despesa: "pago por Zé · 02/12". */
export function detalheDespesa(d, membros = []) {
  const quem = membros.find((m) => m.usuarioId === d.pagoPor)?.nome ?? 'Ex-membro';
  return ['pago por ' + quem, dataCurta(d.criadoEm)].filter(Boolean).join(' · ');
}

/** GET/POST JSON same-origin; nunca lança: devolve { estado, dados }. */
export async function chamarApi(url, opcoes = {}, f = globalThis.fetch) {
  try {
    const r = await f(url, {
      credentials: 'same-origin',
      ...opcoes,
      headers: { ...(opcoes.body ? { 'content-type': 'application/json' } : {}), ...(opcoes.headers ?? {}) },
    });
    let dados = null;
    try { dados = await r.json(); } catch { /* corpo vazio */ }
    return { estado: estadoDaResposta(r.status), dados };
  } catch {
    return { estado: 'erro', dados: null };
  }
}

/** Cria elemento com textContent (nunca innerHTML). Usa o document global; só roda no navegador. */
export function el(tag, { texto, classe, attrs } = {}, filhos = []) {
  const e = document.createElement(tag);
  if (texto != null) e.textContent = String(texto);
  if (classe) e.className = classe;
  for (const [k, v] of Object.entries(attrs ?? {})) e.setAttribute(k, v);
  for (const f of filhos) e.append(f);
  return e;
}

export const CLASSE_BOTAO = 'flex min-h-[48px] w-full items-center justify-center rounded-xl bg-cta px-5 py-3 text-center text-[17px] font-bold text-white hover:opacity-90';
export const CLASSE_BOTAO_2 = 'flex min-h-[48px] w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-center text-[17px] font-semibold text-slate-800 hover:bg-slate-50';

/** Mostra o aviso padrão no contêiner (troca todo o conteúdo). estado: teste_fechado | nao_membro | erro. */
export function mostrarEstado(alvo, estado, aoTentar) {
  alvo.replaceChildren();
  if (estado === 'teste_fechado') {
    alvo.append(
      el('p', { texto: MSG_TESTE_FECHADO, classe: 'text-[17px] leading-relaxed' }),
      el('a', { texto: 'Usar o racha-conta agora', classe: CLASSE_BOTAO + ' mt-4', attrs: { href: '/calculadoras/racha-conta/' } }),
    );
  } else if (estado === 'nao_membro') {
    alvo.append(
      el('p', { texto: MSG_NAO_MEMBRO, classe: 'text-[17px]' }),
      el('a', { texto: 'Voltar aos meus grupos', classe: CLASSE_BOTAO_2 + ' mt-4', attrs: { href: '/app/' } }),
    );
  } else {
    const b = el('button', { texto: 'Tentar de novo', classe: CLASSE_BOTAO_2 + ' mt-4', attrs: { type: 'button' } });
    if (aoTentar) b.addEventListener('click', aoTentar);
    alvo.append(el('p', { texto: MSG_ERRO_GERAL, classe: 'text-[17px]' }), b);
  }
}

/**
 * Texto digitado ("12,50", "1.234,56", "R$ 12") -> { ok, centavos } ou { ok:false, erro }.
 * Sem float: usa parseValor (inteiros), que rejeita vazio, zero, negativo, letras e mais de 2 casas.
 */
export function reaisParaCentavos(texto) {
  try {
    return { ok: true, centavos: parseValor(texto) };
  } catch (e) {
    return { ok: false, erro: e?.message || 'Valor inválido.' };
  }
}

/** Saldo pendente de uma pessoa: { deve, devem } em centavos inteiros (só status "pendente"; pago não conta). */
export function saldoDoUsuario(pagamentos = [], usuarioId) {
  let deve = 0;
  let devem = 0;
  for (const p of pagamentos) {
    if (p.status !== 'pendente' || p.de === p.para) continue;
    const v = Number(p.valorCentavos);
    if (!Number.isInteger(v) || v <= 0) continue;
    if (p.de === usuarioId) deve += v;
    else if (p.para === usuarioId) devem += v;
  }
  return { deve, devem };
}

/** Frases do saldo: "Você deve R$ X" e/ou "Te devem R$ X"; lista vazia quando não há nada pendente. */
export function frasesDoSaldo({ deve, devem }) {
  const f = [];
  if (deve > 0) f.push({ tipo: 'deve', texto: `Você deve ${formatarCentavos(deve)}` });
  if (devem > 0) f.push({ tipo: 'devem', texto: `Te devem ${formatarCentavos(devem)}` });
  return f;
}

/** Corpo do POST /api/despesas a partir do formulário. A divisão igual é gerada no servidor (gerarDivisoes). */
export function montarDespesa({ grupoId, descricao, valorTexto, pagoPor, participantes, fotoChave }) {
  const desc = String(descricao ?? '').trim();
  if (!desc) return { ok: false, erro: 'Descreva a despesa.' };
  if (desc.length > 120) return { ok: false, erro: 'Use até 120 caracteres na descrição.' };
  const v = reaisParaCentavos(valorTexto);
  if (!v.ok) return v;
  if (!pagoPor) return { ok: false, erro: 'Escolha quem pagou.' };
  if (!Array.isArray(participantes) || participantes.length < 1) return { ok: false, erro: 'Marque quem divide a despesa.' };
  const corpo = { grupoId, descricao: desc, valorCentavos: v.centavos, pagoPor, participantes };
  if (fotoChave) corpo.fotoChave = fotoChave;
  return { ok: true, corpo };
}

/** Código de convite como vem na URL: 22 a 64 caracteres base64url. Evita chamar a API com lixo. */
export const codigoConviteValido = (c) => typeof c === 'string' && /^[A-Za-z0-9_-]{22,64}$/.test(c);

/** Link do convite: <origem>/app/convite/?c=<token>. */
export const linkConvite = (origem, token) => `${String(origem).replace(/\/+$/, '')}/app/convite/?c=${encodeURIComponent(token)}`;

/** Link wa.me com texto pronto e SEM número: a pessoa escolhe o contato no próprio WhatsApp. */
export const linkWhatsApp = (nomeGrupo, link) =>
  'https://wa.me/?text=' + encodeURIComponent(`Entre no grupo "${nomeGrupo}" para dividirmos as contas no Pagamos: ${link}`);
