// Permissões do Pagamos v1: funções PURAS (sem banco, sem relógio escondido, sem rede).
// Quem chama carrega os dados e passa aqui; o servidor repete essas checagens em TODA rota.
//
// Formas dos dados:
//   membro:  { usuarioId, papel: 'dono'|'membro', removidoEm?: string|null }
//   grupo:   { id, membros: membro[] }
//   despesa: { pagoPor, apagadoEm?: string|null }
//   pagamento: { de, para, status: 'pendente'|'pago' }
//   convite: { grupoId, expiraEm, usadoEm?: string|null }   (datas ISO ou ms)
//
// DECISÕES (documentadas em equipe/app/modelo-de-dados.md):
//  - Só membro ATIVO (não removido) vê grupo, despesas e fotos.
//  - Marcar como PAGO: só quem RECEBE (campo `para`), porque é quem vê o Pix chegar no banco dele.
//    Quem deve não se auto-confirma. Quem recebe também pode voltar para pendente (erro de clique).
//  - Apagar despesa: quem a lançou (pagoPor) ou o dono do grupo, e só enquanto nenhum pagamento dela foi pago.
//  - Convidar: dono ou membro ativo (grupo de amigos); o convite vale 1 uso e expira.

function ativo(m) {
  return !!m && !m.removidoEm;
}

function acharMembro(grupo, usuarioId) {
  if (!grupo || !Array.isArray(grupo.membros) || !usuarioId) return null;
  const m = grupo.membros.find((x) => x.usuarioId === usuarioId);
  return ativo(m) ? m : null;
}

export function podeVerGrupo(grupo, usuarioId) {
  return acharMembro(grupo, usuarioId) !== null;
}

/** Foto de cupom: mesma regra do grupo. Não existe link público. */
export function podeVerFoto(grupo, usuarioId) {
  return podeVerGrupo(grupo, usuarioId);
}

export function podeConvidar(grupo, usuarioId) {
  return acharMembro(grupo, usuarioId) !== null;
}

/** Quem lança precisa ser membro ativo; quem pagou (pagoPor) também precisa ser membro ativo. */
export function podeLancarDespesa(grupo, usuarioId, pagoPor = usuarioId) {
  return acharMembro(grupo, usuarioId) !== null && acharMembro(grupo, pagoPor) !== null;
}

/** Só quem recebe marca como pago (ou volta para pendente). Precisa ser membro ativo. */
export function podeMarcarPago(grupo, usuarioId, pagamento) {
  if (!pagamento || !acharMembro(grupo, usuarioId)) return false;
  // pagamento de OUTRO grupo nunca vale (o servidor deve carregar o pagamento já filtrado pelo grupo da rota)
  if (pagamento.grupoId !== undefined && pagamento.grupoId !== grupo.id) return false;
  return pagamento.para === usuarioId;
}

/**
 * Quem lançou (pagoPor) ou o dono; despesa já apagada não apaga de novo;
 * e não se apaga despesa que já tem pagamento marcado como pago (evita bagunçar o que já foi acertado).
 */
export function podeApagarDespesa(grupo, usuarioId, despesa, pagamentos = []) {
  const m = acharMembro(grupo, usuarioId);
  if (!m || !despesa || despesa.apagadoEm) return false;
  if (pagamentos.some((p) => p.status === 'pago')) return false;
  return despesa.pagoPor === usuarioId || m.papel === 'dono';
}

function ms(v) {
  if (typeof v === 'number') return v;
  const t = Date.parse(v);
  return Number.isNaN(t) ? NaN : t;
}

/**
 * Remover membro (ou sair do grupo). Dono ativo remove qualquer outro; membro só sai por conta própria.
 * O dono NÃO pode sair nem ser removido: antes é preciso passar o papel de dono a outro membro ativo
 * (senão o grupo ficaria sem dono). Alvo precisa ser membro ativo.
 */
export function podeRemoverMembro(grupo, usuarioId, alvoId) {
  const quem = acharMembro(grupo, usuarioId);
  const alvo = acharMembro(grupo, alvoId);
  if (!quem || !alvo || alvo.papel === 'dono') return false;
  return usuarioId === alvoId || quem.papel === 'dono';
}

/**
 * Convite válido: existe, não foi usado e ainda não expirou. `agora` é passado de fora (teste e servidor).
 * Se `grupoId` for informado, o convite precisa ser DESSE grupo (convite de outro grupo não vale).
 */
export function convidoValido(convite, agora, grupoId) {
  if (!convite || convite.usadoEm) return false;
  if (grupoId !== undefined && convite.grupoId !== grupoId) return false;
  const exp = ms(convite.expiraEm);
  const t = ms(agora);
  if (Number.isNaN(exp) || Number.isNaN(t)) return false;
  return t < exp;
}
