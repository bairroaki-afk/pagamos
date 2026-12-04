// Camada de serviço do Pagamos v1: funções sobre um objeto de banco INJETADO (interface parecida com a do D1).
// Sem rota HTTP, sem login, sem relógio escondido: quem chama passa `agora` (ISO UTC) e, se quiser, `gerarId`.
//
// Interface de banco esperada (subconjunto do D1):
//   db.prepare(sql).bind(...valores)  -> instrução com .run() / .all() / .first()
//   db.batch([instrucoes])            -> executa tudo em UMA transação: ou grava tudo, ou nada
//   .run()   -> { meta: { changes } }
//   .all()   -> { results: [...] }
//   .first() -> objeto ou null
// O servidor repete aqui as checagens de permissoes.js: a tela esconde botão, a regra de verdade está aqui.
// O Pagamos nunca recebe nem movimenta dinheiro: só registra quem deve quanto a quem.
import {
  podeLancarDespesa, podeMarcarPago, podeApagarDespesa, podeConvidar, convidoValido,
} from './permissoes.js';
import { gerarDivisoes, gerarPagamentos, RachaError } from './divisao.js';
import { validarChave, gerarPixCopiaECola, normalizarTexto, PixError } from './pix.js';

export class ServicoError extends Error {
  /** @param {'invalido'|'nao_encontrado'|'sem_permissao'|'convite_invalido'|'conflito'|'ja_pago'} codigo */
  constructor(codigo, message) {
    super(message);
    this.name = 'ServicoError';
    this.codigo = codigo;
  }
}

const novoId = () => globalThis.crypto.randomUUID();
const agoraIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

function texto(v, max, rotulo) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length < 1 || s.length > max) throw new ServicoError('invalido', `${rotulo} precisa ter de 1 a ${max} caracteres.`);
  return s;
}

async function usuarioAtivo(db, usuarioId) {
  const u = usuarioId
    ? await db.prepare('SELECT id, nome, apagado_em AS apagadoEm FROM usuarios WHERE id = ?').bind(usuarioId).first()
    : null;
  if (!u || u.apagadoEm) throw new ServicoError('sem_permissao', 'Usuário não encontrado.');
  return u;
}

/** Carrega o grupo no formato de permissoes.js. Devolve null se não existir. */
async function carregarGrupo(db, grupoId) {
  if (typeof grupoId !== 'string' || grupoId === '') return null; // undefined/objeto no bind do D1 viraria erro 500
  const g = await db.prepare('SELECT id FROM grupos WHERE id = ?').bind(grupoId).first();
  if (!g) return null;
  const { results } = await db
    .prepare('SELECT usuario_id AS usuarioId, papel, removido_em AS removidoEm FROM membros WHERE grupo_id = ?')
    .bind(grupoId)
    .all();
  return { id: g.id, membros: results };
}

async function exigirGrupo(db, grupoId) {
  const g = await carregarGrupo(db, grupoId);
  if (!g) throw new ServicoError('nao_encontrado', 'Grupo não encontrado.');
  return g;
}

const ehMembroAtivo = (grupo, id) => grupo.membros.some((m) => m.usuarioId === id && !m.removidoEm);

/** Cria o grupo e coloca quem criou como dono, numa transação só. */
export async function criarGrupo(db, { usuarioId, nome, gerarId = novoId, agora = agoraIso() }) {
  await usuarioAtivo(db, usuarioId);
  const n = texto(nome, 80, 'O nome do grupo');
  const id = gerarId();
  await db.batch([
    db.prepare('INSERT INTO grupos (id, nome, criado_por, criado_em) VALUES (?, ?, ?, ?)').bind(id, n, usuarioId, agora),
    db
      .prepare("INSERT INTO membros (grupo_id, usuario_id, papel, entrou_em) VALUES (?, ?, 'dono', ?)")
      .bind(id, usuarioId, agora),
  ]);
  return { grupoId: id };
}

/** Cria um convite de uso único (membro ativo). `token` deve vir de crypto.getRandomValues (128 bits ou mais). */
export async function criarConvite(db, { usuarioId, grupoId, token, validadeMs = 7 * 24 * 3600 * 1000, agora = agoraIso() }) {
  const grupo = await exigirGrupo(db, grupoId);
  if (!podeConvidar(grupo, usuarioId)) throw new ServicoError('sem_permissao', 'Só quem está no grupo convida.');
  if (typeof token !== 'string' || token.length < 22) throw new ServicoError('invalido', 'Token de convite fraco demais.');
  const expira = new Date(Date.parse(agora) + validadeMs).toISOString().replace(/\.\d{3}Z$/, 'Z');
  await db
    .prepare('INSERT INTO convites (token, grupo_id, criado_por, criado_em, expira_em) VALUES (?, ?, ?, ?, ?)')
    .bind(token, grupoId, usuarioId, agora, expira)
    .run();
  return { token, expiraEm: expira };
}

/**
 * Prévia do convite, para a tela mostrar o grupo e quem convidou ANTES de entrar. Não consome o convite.
 * Devolve só o mínimo: nome do grupo, primeiro nome de quem convidou (sem e-mail nem id) e se a pessoa já é do grupo.
 */
export async function verConvite(db, { usuarioId, token, agora = agoraIso() }) {
  await usuarioAtivo(db, usuarioId);
  const c = await db
    .prepare(
      `SELECT c.grupo_id AS grupoId, c.expira_em AS expiraEm, c.usado_em AS usadoEm, g.nome AS grupoNome, u.nome AS convidadoPor
       FROM convites c JOIN grupos g ON g.id = c.grupo_id LEFT JOIN usuarios u ON u.id = c.criado_por
       WHERE c.token = ?`,
    )
    .bind(typeof token === 'string' ? token : '')
    .first();
  if (!c || !convidoValido(c, agora)) throw new ServicoError('convite_invalido', 'Convite inválido ou vencido.');
  const grupo = await exigirGrupo(db, c.grupoId);
  const nome = String(c.convidadoPor ?? '').trim().split(/\s+/)[0] || null;
  return { grupoNome: c.grupoNome, convidadoPor: nome, jaMembro: ehMembroAtivo(grupo, usuarioId) };
}

/**
 * Entra no grupo pelo convite. O uso do convite e a entrada acontecem na mesma transação,
 * e o UPDATE só vale se `usado_em IS NULL`: dois cliques simultâneos não usam o mesmo link.
 */
export async function entrarPorConvite(db, { usuarioId, token, agora = agoraIso() }) {
  await usuarioAtivo(db, usuarioId);
  const c = await db
    .prepare(
      'SELECT token, grupo_id AS grupoId, expira_em AS expiraEm, usado_em AS usadoEm FROM convites WHERE token = ?',
    )
    .bind(token ?? '')
    .first();
  if (!c || !convidoValido(c, agora)) throw new ServicoError('convite_invalido', 'Convite inválido ou vencido.');
  const grupo = await exigirGrupo(db, c.grupoId);
  if (ehMembroAtivo(grupo, usuarioId)) return { grupoId: c.grupoId, jaMembro: true };

  await db.batch([
    db
      .prepare('UPDATE convites SET usado_em = ?, usado_por = ? WHERE token = ? AND usado_em IS NULL AND expira_em > ?')
      .bind(agora, usuarioId, token, agora),
    // só entra se este convite foi mesmo consumido por esta pessoa
    db
      .prepare(
        `INSERT INTO membros (grupo_id, usuario_id, papel, entrou_em)
         SELECT ?, ?, 'membro', ? WHERE EXISTS (SELECT 1 FROM convites WHERE token = ? AND usado_por = ?)
         ON CONFLICT (grupo_id, usuario_id) DO UPDATE SET removido_em = NULL, entrou_em = excluded.entrou_em, papel = 'membro'`,
      )
      .bind(c.grupoId, usuarioId, agora, token, usuarioId),
  ]);
  const ok = await db
    .prepare('SELECT 1 AS ok FROM convites WHERE token = ? AND usado_por = ?')
    .bind(token, usuarioId)
    .first();
  if (!ok) throw new ServicoError('convite_invalido', 'Esse convite acabou de ser usado por outra pessoa.');
  return { grupoId: c.grupoId, jaMembro: false };
}

/**
 * Lança a despesa: despesa + divisões + pagamentos pendentes num batch só (tudo ou nada).
 * @param {{usuarioId:string, grupoId:string, pagoPor?:string, descricao:string, valorCentavos:number,
 *   participantes:string[], pesos?:number[], fotoChave?:string|null}} p
 */
export async function lancarDespesa(db, p) {
  const { usuarioId, grupoId, descricao, valorCentavos, participantes, pesos, fotoChave = null } = p;
  const { gerarId = novoId, agora = agoraIso() } = p;
  const pagoPor = p.pagoPor ?? usuarioId;
  const grupo = await exigirGrupo(db, grupoId);
  if (!podeLancarDespesa(grupo, usuarioId, pagoPor)) throw new ServicoError('sem_permissao', 'Você não pode lançar despesa neste grupo.');
  const desc = texto(descricao, 120, 'A descrição');
  // a foto só pode apontar para o prefixo do PRÓPRIO grupo: senão um membro anexaria a foto de outro grupo e a leria
  if (fotoChave !== null && fotoChave !== undefined) {
    const prefixo = `fotos/${grupoId}/`;
    if (typeof fotoChave !== 'string' || fotoChave.length > 200 || !fotoChave.startsWith(prefixo) || fotoChave.length === prefixo.length || fotoChave.includes('..'))
      throw new ServicoError('invalido', 'Foto inválida para este grupo.');
  }
  if (!Array.isArray(participantes) || !participantes.every((id) => ehMembroAtivo(grupo, id)))
    throw new ServicoError('invalido', 'Só quem está no grupo pode dividir a despesa.');
  let divisoes;
  try {
    divisoes = gerarDivisoes({ valorCentavos, participantes, pesos });
  } catch (e) {
    if (e instanceof RachaError) throw new ServicoError('invalido', e.message);
    throw e;
  }
  const pagamentos = gerarPagamentos({ pagoPor, divisoes });
  // foto de uso único: a mesma chave em duas despesas faria apagar uma remover do R2 a foto da outra
  // (a chave de uma despesa apagada vira NULL e já foi removida do R2, então não conta como "em uso")
  if (typeof fotoChave === 'string') {
    const emUso = await db.prepare('SELECT 1 AS ok FROM despesas WHERE foto_chave = ?').bind(fotoChave).first();
    if (emUso) throw new ServicoError('conflito', 'Esta foto já está anexada a outra despesa.');
  }
  const id = gerarId();
  const stmts = [
    db
      .prepare(
        'INSERT INTO despesas (id, grupo_id, pago_por, descricao, valor_centavos, foto_chave, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(id, grupoId, pagoPor, desc, valorCentavos, fotoChave, agora),
    ...divisoes.map((d) =>
      db
        .prepare('INSERT INTO divisoes (despesa_id, usuario_id, valor_centavos) VALUES (?, ?, ?)')
        .bind(id, d.usuarioId, d.valorCentavos),
    ),
    ...pagamentos.map((pg) =>
      db
        .prepare(
          "INSERT INTO pagamentos (id, grupo_id, despesa_id, de, para, valor_centavos, status) VALUES (?, ?, ?, ?, ?, ?, 'pendente')",
        )
        .bind(gerarId(), grupoId, id, pg.de, pg.para, pg.valorCentavos),
    ),
  ];
  try {
    await db.batch(stmts);
  } catch (e) {
    // corrida: duas requisições com a mesma chave passaram na checagem; o índice único (0002) barra a segunda
    if (typeof fotoChave === 'string' && /UNIQUE/i.test(String(e?.message)) && /foto_chave/.test(String(e?.message)))
      throw new ServicoError('conflito', 'Esta foto já está anexada a outra despesa.');
    throw e;
  }
  return { despesaId: id, divisoes, pagamentos };
}

/**
 * Só quem recebe marca como pago (ou volta para pendente). Exceção decidida pelo CEO: se quem recebe
 * virou "Ex-membro" (conta apagada), o dono do grupo pode marcar.
 */
export async function marcarPago(db, { usuarioId, grupoId, pagamentoId, pago = true, agora = agoraIso() }) {
  const grupo = await exigirGrupo(db, grupoId);
  const pg = await db
    .prepare(
      `SELECT p.id, p.grupo_id AS grupoId, p.de, p.para, p.status, u.apagado_em AS paraApagadoEm
       FROM pagamentos p JOIN usuarios u ON u.id = p.para WHERE p.id = ? AND p.grupo_id = ?`,
    )
    .bind(pagamentoId ?? '', grupoId)
    .first();
  if (!pg) throw new ServicoError('nao_encontrado', 'Pagamento não encontrado.');
  const dono = grupo.membros.some((m) => m.usuarioId === usuarioId && m.papel === 'dono' && !m.removidoEm);
  const permitido = podeMarcarPago(grupo, usuarioId, pg) || (!!pg.paraApagadoEm && dono);
  if (!permitido) throw new ServicoError('sem_permissao', 'Só quem recebe o Pix pode marcar como pago.');
  const r = pago
    ? await db
        .prepare("UPDATE pagamentos SET status = 'pago', marcado_em = ?, marcado_por = ? WHERE id = ?")
        .bind(agora, usuarioId, pagamentoId)
        .run()
    : await db
        .prepare("UPDATE pagamentos SET status = 'pendente', marcado_em = NULL, marcado_por = NULL WHERE id = ?")
        .bind(pagamentoId)
        .run();
  return { alterado: r.meta.changes === 1, status: pago ? 'pago' : 'pendente' };
}

/**
 * Apaga a despesa (exclusão lógica) e os pagamentos dela; a foto, se houver, sai do banco e
 * a chave volta em `fotosParaRemover` para o chamador apagar do R2 depois da transação.
 */
export async function apagarDespesa(db, { usuarioId, grupoId, despesaId, agora = agoraIso() }) {
  const grupo = await exigirGrupo(db, grupoId);
  const d = await db
    .prepare(
      'SELECT id, pago_por AS pagoPor, apagado_em AS apagadoEm, foto_chave AS fotoChave FROM despesas WHERE id = ? AND grupo_id = ?',
    )
    .bind(despesaId ?? '', grupoId)
    .first();
  if (!d) throw new ServicoError('nao_encontrado', 'Despesa não encontrada.');
  const { results: pagamentos } = await db.prepare('SELECT status FROM pagamentos WHERE despesa_id = ?').bind(despesaId).all();
  if (!podeApagarDespesa(grupo, usuarioId, d, pagamentos))
    throw new ServicoError('sem_permissao', 'Você não pode apagar esta despesa (ou ela já tem pagamento marcado como pago).');
  await db.batch([
    db.prepare('UPDATE despesas SET apagado_em = ?, foto_chave = NULL WHERE id = ?').bind(agora, despesaId),
    db.prepare('DELETE FROM pagamentos WHERE despesa_id = ?').bind(despesaId),
  ]);
  return { fotosParaRemover: d.fotoChave ? [d.fotoChave] : [] };
}

/**
 * Apaga a conta = anonimiza (modelo de dados, "Quando alguém apaga a conta"), tudo numa transação:
 *  - nome vira "Ex-membro", e-mail NULL, apagado_em preenchido; chave Pix apagada (DELETE explícito);
 *  - fotos das despesas que ele lançou: foto_chave NULL, e as chaves voltam para o chamador apagar do R2;
 *  - sai de todos os grupos; se era dono, o membro ativo mais antigo assume; sem ninguém, o grupo é apagado
 *    (as chaves de foto desse grupo também voltam na lista);
 *  - convites que ele criou e ninguém usou são apagados.
 * @returns {{fotosParaRemover:string[]}}
 */
export async function apagarConta(db, { usuarioId, agora = agoraIso() }) {
  const u = await db.prepare('SELECT id, apagado_em AS apagadoEm FROM usuarios WHERE id = ?').bind(usuarioId ?? '').first();
  if (!u) throw new ServicoError('nao_encontrado', 'Usuário não encontrado.');
  if (u.apagadoEm) return { fotosParaRemover: [] };

  const fotos = new Set();
  const stmts = [];
  const { results: ativos } = await db
    .prepare('SELECT grupo_id AS grupoId, papel FROM membros WHERE usuario_id = ? AND removido_em IS NULL')
    .bind(usuarioId)
    .all();

  for (const m of ativos) {
    if (m.papel !== 'dono') continue;
    const prox = await db
      .prepare(
        `SELECT usuario_id AS usuarioId FROM membros WHERE grupo_id = ? AND removido_em IS NULL AND usuario_id <> ?
         ORDER BY entrou_em ASC, usuario_id ASC LIMIT 1`,
      )
      .bind(m.grupoId, usuarioId)
      .first();
    if (prox) {
      // tira o papel de dono antes de promover o outro (índice: no máximo 1 dono ativo)
      stmts.push(
        db.prepare("UPDATE membros SET papel = 'membro', removido_em = ? WHERE grupo_id = ? AND usuario_id = ?").bind(agora, m.grupoId, usuarioId),
        db.prepare("UPDATE membros SET papel = 'dono' WHERE grupo_id = ? AND usuario_id = ?").bind(m.grupoId, prox.usuarioId),
      );
    } else {
      const { results: fs } = await db
        .prepare('SELECT foto_chave AS chave FROM despesas WHERE grupo_id = ? AND foto_chave IS NOT NULL')
        .bind(m.grupoId)
        .all();
      fs.forEach((f) => fotos.add(f.chave));
      stmts.push(db.prepare('DELETE FROM grupos WHERE id = ?').bind(m.grupoId)); // cascata: membros, convites, despesas...
    }
  }
  const { results: minhas } = await db
    .prepare('SELECT foto_chave AS chave FROM despesas WHERE pago_por = ? AND foto_chave IS NOT NULL')
    .bind(usuarioId)
    .all();
  minhas.forEach((f) => fotos.add(f.chave));

  stmts.push(
    db.prepare('UPDATE despesas SET foto_chave = NULL WHERE pago_por = ? AND foto_chave IS NOT NULL').bind(usuarioId),
    db.prepare('UPDATE membros SET removido_em = ? WHERE usuario_id = ? AND removido_em IS NULL').bind(agora, usuarioId),
    db.prepare('DELETE FROM chaves_pix WHERE usuario_id = ?').bind(usuarioId),
    db.prepare('DELETE FROM convites WHERE criado_por = ? AND usado_em IS NULL').bind(usuarioId),
    db.prepare("UPDATE usuarios SET nome = 'Ex-membro', email = NULL, apagado_em = ? WHERE id = ?").bind(agora, usuarioId),
  );
  await db.batch(stmts);
  return { fotosParaRemover: [...fotos] };
}

/**
 * Rotina das fotos de cupom vencidas (Política de Privacidade: no máximo 12 meses). Zera foto_chave das despesas
 * com foto e criado_em anterior a (agora - meses), no máximo `limite` por chamada, e devolve as chaves zeradas.
 * Se `bucket` (R2) vier, apaga cada chave dele DEPOIS do banco. Falha do R2 não desfaz nada: a chave já saiu do
 * banco, então só se conta a falha (console, sem dado pessoal). Valor, divisão e pagamentos não são tocados.
 * Não há rota pública: quem dispara é um Worker com Cron Trigger (ver equipe/app/modelo-de-dados.md).
 * @returns {Promise<{zeradas: string[], falhas: number}>}
 */
export async function apagarFotosVencidas(db, { agora = agoraIso(), meses = 12, limite = 500, bucket } = {}) {
  const corte = new Date(Date.parse(agora));
  if (Number.isNaN(corte.getTime())) throw new ServicoError('invalido', 'Data inválida.');
  if (!Number.isInteger(meses) || meses < 1) throw new ServicoError('invalido', 'Prazo inválido.');
  // Meses de calendário sem estouro (31/03 menos 1 mês = 28/02, não 03/03): fixa o dia 1, recua e limita o dia ao fim do mês.
  const dia = corte.getUTCDate();
  corte.setUTCDate(1);
  corte.setUTCMonth(corte.getUTCMonth() - meses);
  corte.setUTCDate(Math.min(dia, new Date(Date.UTC(corte.getUTCFullYear(), corte.getUTCMonth() + 1, 0)).getUTCDate()));
  const corteIso = corte.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const lim = Math.max(1, Math.min(Number.isInteger(limite) ? limite : 500, 500));
  const { results } = await db
    .prepare('SELECT id, foto_chave AS chave FROM despesas WHERE foto_chave IS NOT NULL AND criado_em < ? ORDER BY criado_em ASC, id ASC LIMIT ?')
    .bind(corteIso, lim)
    .all();
  if (results.length === 0) return { zeradas: [], falhas: 0 };
  await db.batch(
    results.map((r) => db.prepare('UPDATE despesas SET foto_chave = NULL WHERE id = ? AND foto_chave = ?').bind(r.id, r.chave)),
  );
  const zeradas = results.map((r) => r.chave);
  let falhas = 0;
  if (bucket) {
    for (const chave of zeradas) {
      try {
        await bucket.delete(chave);
      } catch {
        falhas += 1;
      }
    }
    if (falhas > 0) console.error('fotos vencidas: falhas ao apagar do R2 (chaves já zeradas no banco):', falhas);
  }
  return { zeradas, falhas };
}

/** A chave Pix da PRÓPRIA pessoa (a tela de cadastro mostra o que está salvo). Nunca lê a de outra pessoa. */
export async function lerChavePix(db, { usuarioId }) {
  await usuarioAtivo(db, usuarioId);
  const r = await db.prepare('SELECT chave FROM chaves_pix WHERE usuario_id = ?').bind(usuarioId).first();
  return { chave: r?.chave ?? null };
}

/** Cadastra ou troca a chave Pix da própria pessoa (só ela; validada com validarChave de pix.js). */
export async function salvarChavePix(db, { usuarioId, chave, agora = agoraIso() }) {
  await usuarioAtivo(db, usuarioId);
  let ok;
  try {
    ok = validarChave(chave);
  } catch (e) {
    if (e instanceof PixError) throw new ServicoError('invalido', e.message);
    throw e;
  }
  await db
    .prepare(
      'INSERT INTO chaves_pix (usuario_id, chave, atualizado_em) VALUES (?, ?, ?) ON CONFLICT (usuario_id) DO UPDATE SET chave = excluded.chave, atualizado_em = excluded.atualizado_em',
    )
    .bind(usuarioId, ok, agora)
    .run();
  return { chave: ok };
}

/** Apaga a chave Pix da própria pessoa. Sem chave cadastrada não é erro. */
export async function apagarChavePix(db, { usuarioId }) {
  await usuarioAtivo(db, usuarioId);
  const r = await db.prepare('DELETE FROM chaves_pix WHERE usuario_id = ?').bind(usuarioId).run();
  return { apagada: r.meta.changes === 1 };
}

// Cidade do BR Code: o Pagamos não guarda cidade de ninguém (não pedimos dado além do necessário) e o app do banco
// confere o recebedor pela chave. Fica a cidade genérica "BRASIL" no campo obrigatório. Ponto para a Consultoria validar.
const CIDADE_PIX = 'BRASIL';

/**
 * Monta o Pix Copia e Cola para QUEM DEVE pagar (Tela 8). Só o devedor (`de`) e só membro ativo do grupo.
 * O valor é a soma dos pagamentos PENDENTES do mesmo par (de -> para) no grupo, o mesmo total do cartão da tela do grupo.
 * Pagamento já pago: erro 'ja_pago'. Recebedor sem chave: copiaECola null (a tela oferece só "Copiar valor").
 * A chave usada é sempre a do recebedor, cadastrada por ele; nada é gravado.
 * @returns {{valorCentavos:number, recebedorNome:string, copiaECola:string|null}}
 */
export async function montarPixDoPagamento(db, { usuarioId, grupoId, pagamentoId }) {
  const grupo = await exigirGrupo(db, grupoId);
  if (!ehMembroAtivo(grupo, usuarioId)) throw new ServicoError('sem_permissao', 'Você não faz parte deste grupo.');
  const pg = await db
    .prepare('SELECT id, de, para, status FROM pagamentos WHERE id = ? AND grupo_id = ?')
    .bind(typeof pagamentoId === 'string' ? pagamentoId : '', grupoId)
    .first();
  if (!pg) throw new ServicoError('nao_encontrado', 'Pagamento não encontrado.');
  if (pg.de !== usuarioId) throw new ServicoError('sem_permissao', 'Só quem deve vê o Pix para pagar.');
  if (pg.status === 'pago') throw new ServicoError('ja_pago', 'Este pagamento já foi marcado como pago.');
  const soma = await db
    .prepare("SELECT COALESCE(SUM(valor_centavos), 0) AS total FROM pagamentos WHERE grupo_id = ? AND de = ? AND para = ? AND status = 'pendente'")
    .bind(grupoId, pg.de, pg.para)
    .first();
  const valorCentavos = Number(soma.total);
  const rec = await db.prepare('SELECT nome, apagado_em AS apagadoEm FROM usuarios WHERE id = ?').bind(pg.para).first();
  const recebedorNome = rec?.apagadoEm ? 'Ex-membro' : String(rec?.nome ?? 'Ex-membro');
  const chave = rec?.apagadoEm ? null : await db.prepare('SELECT chave FROM chaves_pix WHERE usuario_id = ?').bind(pg.para).first();
  if (!chave) return { valorCentavos, recebedorNome, copiaECola: null };
  let copiaECola;
  try {
    copiaECola = gerarPixCopiaECola({
      chave: chave.chave,
      nome: normalizarTexto(recebedorNome) || 'RECEBEDOR',
      cidade: CIDADE_PIX,
      valorCentavos,
    });
  } catch (e) {
    if (e instanceof PixError) copiaECola = null; // chave antiga fora do padrão: sem código, a tela cai no "Copiar valor"
    else throw e;
  }
  return { valorCentavos, recebedorNome, copiaECola };
}
