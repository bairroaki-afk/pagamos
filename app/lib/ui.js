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

/** Limite do nome do grupo na tela (o servidor aceita até 80; a tela é mais estrita). */
export const MAX_NOME_GRUPO = 60;
/** Texto de ajuda fixo sob o campo do nome, com o limite da constante. */
export const AJUDA_NOME_GRUPO = `Até ${MAX_NOME_GRUPO} caracteres. Todo mundo do grupo vê esse nome.`;

/** Valida o nome do grupo (mesmas mensagens da tela 3). Devolve { ok, nome } ou { ok:false, erro }. */
export function validarNomeGrupo(entrada) {
  const nome = String(entrada ?? '').trim();
  if (!nome) return { ok: false, erro: 'Dê um nome ao grupo.' };
  if (nome.length > MAX_NOME_GRUPO) return { ok: false, erro: `Use até ${MAX_NOME_GRUPO} caracteres.` };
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

export const MSG_ERRO_MARCAR = 'Não foi possível marcar. Tente de novo.';
export const MSG_AGUARDANDO = 'Aguardando confirmação de quem recebe';

/**
 * Dívidas do grupo para a Tela 9 (marcar como pago). Como agruparDividas, soma por par (de -> para) e status,
 * mas guarda os ids dos pagamentos (a rota marca um por vez) e diz o que a pessoa logada (`euId`) pode fazer:
 *  - podeMarcar: eu recebo (para === eu) OU sou o dono do grupo e quem recebe virou "Ex-membro" (paraApagado).
 *    É só a tela: quem decide é o servidor (marcarPago em servico.js).
 * Cada item: { de, para, centavos, nomeDe, nomePara, ids, marcadoEm, euRecebo, euDevo, podeMarcar, titulo, status }.
 * Sem botão Pix e sem dado de Pix: o Pagamos só mostra quem deve quanto a quem.
 */
export function dividasDoGrupo(pagamentos = [], membros = [], euId = null) {
  const nome = new Map(membros.map((m) => [m.usuarioId, m.nome]));
  const souDono = !!euId && membros.some((m) => m.usuarioId === euId && m.papel === 'dono');
  const grupos = { pendente: new Map(), pago: new Map() };
  for (const p of pagamentos) {
    const alvo = grupos[p.status];
    const v = Number(p.valorCentavos);
    if (!alvo || p.de === p.para || !p.id || !Number.isInteger(v) || v <= 0) continue;
    const k = `${p.de}\u0000${p.para}`;
    const g = alvo.get(k) ?? { de: p.de, para: p.para, centavos: 0, ids: [], marcadoEm: '', paraApagado: false };
    g.centavos += v;
    g.ids.push(p.id);
    if (p.marcadoEm && p.marcadoEm > g.marcadoEm) g.marcadoEm = p.marcadoEm;
    if (p.paraApagado) g.paraApagado = true;
    alvo.set(k, g);
  }
  const montar = (mapa, pago) =>
    [...mapa.values()].map((g) => {
      const nomeDe = nome.get(g.de) ?? 'Ex-membro';
      const nomePara = nome.get(g.para) ?? 'Ex-membro';
      const euRecebo = !!euId && g.para === euId;
      const euDevo = !!euId && g.de === euId;
      const podeMarcar = euRecebo || (souDono && g.paraApagado);
      const valor = formatarCentavos(g.centavos);
      const verbo = pago ? 'pagou' : 'deve';
      const titulo = euRecebo
        ? `${nomeDe} ${verbo} ${valor} a você`
        : euDevo
          ? `Você ${pago ? 'pagou' : 'deve'} ${valor} a ${nomePara}`
          : `${nomeDe} ${verbo} ${valor} a ${nomePara}`;
      const data = dataCurta(g.marcadoEm);
      const status = pago ? (data ? `Pago em ${data}` : 'Pago') : podeMarcar ? 'Pendente' : MSG_AGUARDANDO;
      return { ...g, nomeDe, nomePara, euRecebo, euDevo, podeMarcar, titulo, status };
    });
  return { pendentes: montar(grupos.pendente, false), pagos: montar(grupos.pago, true) };
}

/**
 * Marca (pago=true) ou desfaz (pago=false) uma lista de pagamentos, um por vez, parando no primeiro erro.
 * Nunca lança. Devolve { ok, feitos, estado }: `feitos` diz quantos já mudaram (para a tela recarregar a verdade).
 */
export async function alterarPagamentos(ids, pago, chamar = chamarApi) {
  let feitos = 0;
  for (const id of ids) {
    const r = await chamar('/api/pagamentos/' + encodeURIComponent(id) + '/pago', { method: pago ? 'POST' : 'DELETE' });
    if (r.estado !== 'ok') return { ok: false, feitos, estado: r.estado };
    feitos += 1;
  }
  return { ok: true, feitos, estado: 'ok' };
}

/** Aviso de 5 s depois de mudar o status de uma dívida (tela 9). Só texto; o botão Desfazer chama a API inversa. */
export const AVISO_PAGAMENTO_MS = 5000;
export const MSG_AVISO_PAGO = 'Marcado como pago.';
export const MSG_AVISO_PENDENTE = 'Voltou para pendente.';
export const MSG_AVISO_DESFEITO = 'Desfeito. A dívida voltou ao estado anterior.';
export function avisoDePagamento(virouPago) {
  return virouPago ? MSG_AVISO_PAGO : MSG_AVISO_PENDENTE;
}

/** Chave estável de um cartão de dívida (quem deve, quem recebe, status). Sobrevive ao recarregar a lista. */
export function chaveCartao(d, pago) {
  return `${d?.de ?? ''}|${d?.para ?? ''}|${pago ? 'pago' : 'pendente'}`;
}

/** Centavos -> texto só com o número, para colar no app do banco: 3250 -> "32,50". Inválido vira "0,00". */
export function valorParaCopiar(c) {
  const n = Number(c);
  const t = Number.isInteger(n) && n > 0 ? n : 0;
  return `${Math.floor(t / 100)},${String(t % 100).padStart(2, '0')}`;
}

/** Link da Tela 8 (Pagar com Pix) a partir de um cartão de dívida (usa o primeiro pagamento da lista). */
export const linkPagar = (grupoId, pagamentoId) => `/app/pagar/?id=${encodeURIComponent(grupoId)}&p=${encodeURIComponent(pagamentoId)}`;

export const AVISO_PIX = (nome) => `O Pix vai direto de você para ${nome}. O Pagamos não recebe, não guarda nem repassa nada.`;
