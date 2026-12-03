// Foto de cupom no R2 (binding FOTOS, bucket privado). Sem dependência de Cloudflare além do objeto `bucket`
// (put/get/delete), então é testável em Node com um R2 falso. Nunca existe URL pública: a leitura passa por rota
// que confere se quem pede é membro ativo do grupo da chave.
import { podeVerFoto } from './permissoes.js';
import { ServicoError } from './servico.js';

export const LIMITE_FOTO_BYTES = 5 * 1024 * 1024;

const TIPOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MIME_POR_EXT = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
// chave: fotos/<grupoId>/<id>.<ext>, sem barra extra, sem ponto duplo, sem caractere fora de [A-Za-z0-9_-]
const CHAVE = /^fotos\/([A-Za-z0-9_-]{1,64})\/([A-Za-z0-9_-]{1,64})\.(jpg|png|webp)$/;

/** Confere os bytes mágicos. Devolve o tipo real ('image/jpeg' etc.) ou null. */
export function tipoPelosBytes(b) {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a)
    return 'image/png';
  // WEBP: "RIFF" + 4 bytes de tamanho + "WEBP"
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50)
    return 'image/webp';
  return null;
}

/** Interpreta a chave. Devolve { grupoId, ext } ou null se o formato não for exatamente o nosso. */
export function lerChave(chave) {
  if (typeof chave !== 'string' || chave.length > 200) return null;
  const m = CHAVE.exec(chave);
  return m ? { grupoId: m[1], ext: m[3] } : null;
}

/** Lê o corpo parando assim que passar do limite (não depende do Content-Length, que pode faltar ou mentir). */
export async function lerCorpoLimitado(request, limite = LIMITE_FOTO_BYTES) {
  const cl = request.headers.get('content-length');
  if (cl !== null && Number(cl) > limite) throw new ServicoError('grande', 'A foto passa de 5 MB.');
  if (!request.body) return new Uint8Array(0);
  const partes = [];
  let total = 0;
  const leitor = request.body.getReader();
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > limite) {
      await leitor.cancel().catch(() => {});
      throw new ServicoError('grande', 'A foto passa de 5 MB.');
    }
    partes.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of partes) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export async function exigirMembro(db, grupoId, usuarioId) {
  const { results } = await db
    .prepare('SELECT usuario_id AS usuarioId, papel, removido_em AS removidoEm FROM membros WHERE grupo_id = ?')
    .bind(grupoId)
    .all();
  // grupo inexistente e não-membro dão a mesma resposta (não revela quais grupos existem)
  if (!podeVerFoto({ id: grupoId, membros: results }, usuarioId)) throw new ServicoError('sem_permissao', 'Você não faz parte deste grupo.');
}

/**
 * Grava a foto e devolve só a chave. `contentType` é o cabeçalho informado; os bytes precisam bater com ele.
 * @param {{put:Function}} bucket R2
 */
export async function enviarFoto(db, bucket, { usuarioId, grupoId, contentType, bytes, gerarId = () => globalThis.crypto.randomUUID() }) {
  if (typeof grupoId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(grupoId)) throw new ServicoError('sem_permissao', 'Você não faz parte deste grupo.');
  await exigirMembro(db, grupoId, usuarioId);
  const tipo = String(contentType ?? '').split(';')[0].trim().toLowerCase();
  if (!TIPOS[tipo]) throw new ServicoError('invalido', 'Use uma foto JPEG, PNG ou WEBP.');
  if (bytes.length === 0) throw new ServicoError('invalido', 'A foto está vazia.');
  if (bytes.length > LIMITE_FOTO_BYTES) throw new ServicoError('grande', 'A foto passa de 5 MB.');
  if (tipoPelosBytes(bytes) !== tipo) throw new ServicoError('invalido', 'O arquivo não é uma foto do tipo informado.');
  const chave = `fotos/${grupoId}/${gerarId()}.${TIPOS[tipo]}`;
  await bucket.put(chave, bytes, { httpMetadata: { contentType: tipo } });
  return { chave };
}

/** Devolve { objeto, tipo } da foto, só para membro ativo do grupo da chave. */
export async function lerFoto(db, bucket, { usuarioId, chave }) {
  const c = lerChave(chave);
  if (!c) throw new ServicoError('invalido', 'Chave de foto inválida.');
  await exigirMembro(db, c.grupoId, usuarioId);
  const objeto = await bucket.get(chave);
  if (!objeto) throw new ServicoError('nao_encontrado', 'Foto não encontrada.');
  return { objeto, tipo: MIME_POR_EXT[c.ext] };
}

/** Apaga as chaves do R2 DEPOIS da transação. Nunca lança: falha vira console.error e a resposta segue. */
export async function removerFotos(env, chaves) {
  if (!Array.isArray(chaves) || chaves.length === 0) return;
  if (!env?.FOTOS) {
    console.error('fotos: binding FOTOS ausente; chaves a apagar depois:', chaves.length);
    return;
  }
  for (const chave of chaves) {
    try {
      await env.FOTOS.delete(chave);
    } catch (e) {
      console.error('fotos: falha ao apagar do R2', chave, e?.message);
    }
  }
}

/**
 * Foto órfã: a foto subiu para o R2, mas o lançamento da despesa falhou. Apaga a chave do R2 SÓ se:
 *  - a chave é do grupo informado (formato estrito);
 *  - quem pede é membro ativo desse grupo (quem não é do grupo nunca apaga foto alheia);
 *  - nenhuma despesa (por exemplo, de um lançamento que deu certo) aponta para a chave.
 * Nunca lança: qualquer falha vira console.error e o erro original da despesa segue para o usuário.
 */
export async function descartarFotoOrfa(db, env, { usuarioId, grupoId, chave }) {
  try {
    const c = lerChave(chave);
    if (!c || c.grupoId !== grupoId || !env?.FOTOS) return false;
    await exigirMembro(db, grupoId, usuarioId);
    const emUso = await db.prepare('SELECT 1 AS ok FROM despesas WHERE foto_chave = ?').bind(chave).first();
    if (emUso) return false;
    await env.FOTOS.delete(chave);
    return true;
  } catch (e) {
    console.error('fotos: falha ao descartar foto órfã', e?.message);
    return false;
  }
}
