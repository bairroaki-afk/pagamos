// Leituras (somente consulta) do Pagamos v1, com a checagem de permissão do servidor.
import { podeVerGrupo } from './permissoes.js';
import { ServicoError } from './servico.js';

export async function listarGrupos(db, usuarioId) {
  const { results } = await db
    .prepare(
      `SELECT g.id, g.nome, m.papel FROM membros m JOIN grupos g ON g.id = m.grupo_id
       WHERE m.usuario_id = ? AND m.removido_em IS NULL ORDER BY g.criado_em DESC, g.id`,
    )
    .bind(usuarioId)
    .all();
  return results;
}

/** Grupo com membros, despesas (não apagadas) e pagamentos. Quem não é membro ativo recebe 404 (não revela que existe). */
export async function detalharGrupo(db, usuarioId, grupoId) {
  const g = await db.prepare('SELECT id, nome FROM grupos WHERE id = ?').bind(grupoId ?? '').first();
  const { results: ms } = g
    ? await db
        .prepare(
          `SELECT m.usuario_id AS usuarioId, m.papel, m.removido_em AS removidoEm, u.nome
           FROM membros m JOIN usuarios u ON u.id = m.usuario_id WHERE m.grupo_id = ?`,
        )
        .bind(grupoId)
        .all()
    : { results: [] };
  if (!g || !podeVerGrupo({ id: g.id, membros: ms }, usuarioId)) throw new ServicoError('nao_encontrado', 'Grupo não encontrado.');
  const { results: despesas } = await db
    .prepare(
      `SELECT id, pago_por AS pagoPor, descricao, valor_centavos AS valorCentavos, criado_em AS criadoEm
       FROM despesas WHERE grupo_id = ? AND apagado_em IS NULL ORDER BY criado_em DESC, id`,
    )
    .bind(grupoId)
    .all();
  const { results: pagamentos } = await db
    .prepare(
      `SELECT p.id, p.despesa_id AS despesaId, p.de, p.para, p.valor_centavos AS valorCentavos, p.status,
              p.marcado_em AS marcadoEm, (u.apagado_em IS NOT NULL) AS paraApagado
       FROM pagamentos p LEFT JOIN usuarios u ON u.id = p.para WHERE p.grupo_id = ? ORDER BY p.id`,
    )
    .bind(grupoId)
    .all();
  return {
    id: g.id,
    nome: g.nome,
    membros: ms.filter((m) => !m.removidoEm).map(({ usuarioId: id, papel, nome }) => ({ usuarioId: id, papel, nome })),
    despesas,
    pagamentos: pagamentos.map((p) => ({ ...p, paraApagado: !!p.paraApagado })),
  };
}
