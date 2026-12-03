import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  podeVerGrupo, podeVerFoto, podeLancarDespesa, podeMarcarPago, podeApagarDespesa, podeConvidar, convidoValido, podeRemoverMembro,
} from '../app/lib/permissoes.js';

const grupo = {
  id: 'g1',
  membros: [
    { usuarioId: 'ana', papel: 'dono' },
    { usuarioId: 'bia', papel: 'membro' },
    { usuarioId: 'caio', papel: 'membro', removidoEm: '2026-12-01T10:00:00Z' },
  ],
};

test('não membro não vê grupo nem foto', () => {
  assert.equal(podeVerGrupo(grupo, 'zeca'), false);
  assert.equal(podeVerFoto(grupo, 'zeca'), false);
  assert.equal(podeVerFoto(grupo, undefined), false);
  assert.equal(podeVerFoto(null, 'ana'), false);
});

test('membro ativo vê grupo e foto', () => {
  assert.equal(podeVerGrupo(grupo, 'bia'), true);
  assert.equal(podeVerFoto(grupo, 'ana'), true);
});

test('membro removido perde tudo', () => {
  assert.equal(podeVerGrupo(grupo, 'caio'), false);
  assert.equal(podeVerFoto(grupo, 'caio'), false);
  assert.equal(podeConvidar(grupo, 'caio'), false);
  assert.equal(podeLancarDespesa(grupo, 'caio'), false);
});

test('lançar despesa: quem pagou também precisa ser membro ativo', () => {
  assert.equal(podeLancarDespesa(grupo, 'bia'), true);
  assert.equal(podeLancarDespesa(grupo, 'bia', 'ana'), true);
  assert.equal(podeLancarDespesa(grupo, 'bia', 'caio'), false);
  assert.equal(podeLancarDespesa(grupo, 'zeca'), false);
});

test('marcar pago: só quem recebe', () => {
  const pg = { de: 'bia', para: 'ana', status: 'pendente' };
  assert.equal(podeMarcarPago(grupo, 'ana', pg), true);
  assert.equal(podeMarcarPago(grupo, 'bia', pg), false);
  assert.equal(podeMarcarPago(grupo, 'zeca', pg), false);
  assert.equal(podeMarcarPago(grupo, 'ana', null), false);
  assert.equal(podeMarcarPago(grupo, 'caio', { de: 'bia', para: 'caio', status: 'pendente' }), false);
});

test('apagar despesa: autor ou dono, nunca com pagamento já pago', () => {
  const d = { pagoPor: 'bia' };
  assert.equal(podeApagarDespesa(grupo, 'bia', d), true);
  assert.equal(podeApagarDespesa(grupo, 'ana', d), true); // dono
  assert.equal(podeApagarDespesa(grupo, 'zeca', d), false);
  assert.equal(podeApagarDespesa(grupo, 'bia', d, [{ status: 'pago' }]), false);
  assert.equal(podeApagarDespesa(grupo, 'bia', { pagoPor: 'ana' }), false); // membro comum, despesa de outro
  assert.equal(podeApagarDespesa(grupo, 'ana', { pagoPor: 'bia', apagadoEm: 'x' }), false);
});

test('convidar: só membro ativo', () => {
  assert.equal(podeConvidar(grupo, 'ana'), true);
  assert.equal(podeConvidar(grupo, 'zeca'), false);
});

const agora = '2026-12-10T12:00:00Z';

test('convite válido', () => {
  assert.equal(convidoValido({ grupoId: 'g1', expiraEm: '2026-12-11T12:00:00Z', usadoEm: null }, agora), true);
});

test('convite expirado (inclusive no instante exato)', () => {
  assert.equal(convidoValido({ expiraEm: '2026-12-09T12:00:00Z' }, agora), false);
  assert.equal(convidoValido({ expiraEm: agora }, agora), false);
});

test('convite reusado', () => {
  assert.equal(convidoValido({ expiraEm: '2026-12-11T12:00:00Z', usadoEm: '2026-12-10T11:00:00Z' }, agora), false);
});

test('convite inexistente ou data inválida', () => {
  assert.equal(convidoValido(null, agora), false);
  assert.equal(convidoValido({ expiraEm: 'lixo' }, agora), false);
  assert.equal(convidoValido({ expiraEm: '2026-12-11T12:00:00Z' }, 'lixo'), false);
});

test('convite de outro grupo não vale', () => {
  const c = { grupoId: 'g2', expiraEm: '2026-12-11T12:00:00Z', usadoEm: null };
  assert.equal(convidoValido(c, agora, 'g1'), false);
  assert.equal(convidoValido(c, agora, 'g2'), true);
  assert.equal(convidoValido({ expiraEm: '2026-12-11T12:00:00Z' }, agora, 'g1'), false);
});

test('pagamento de outro grupo não pode ser marcado', () => {
  assert.equal(podeMarcarPago(grupo, 'ana', { grupoId: 'g2', de: 'bia', para: 'ana', status: 'pendente' }), false);
  assert.equal(podeMarcarPago(grupo, 'ana', { grupoId: 'g1', de: 'bia', para: 'ana', status: 'pendente' }), true);
});

test('remover membro: dono nunca sai/é removido sem passar o papel', () => {
  assert.equal(podeRemoverMembro(grupo, 'ana', 'bia'), true);
  assert.equal(podeRemoverMembro(grupo, 'bia', 'bia'), true);
  assert.equal(podeRemoverMembro(grupo, 'bia', 'ana'), false);
  assert.equal(podeRemoverMembro(grupo, 'ana', 'ana'), false);
  assert.equal(podeRemoverMembro(grupo, 'ana', 'caio'), false);
  assert.equal(podeRemoverMembro(grupo, 'caio', 'bia'), false);
  assert.equal(podeRemoverMembro(grupo, 'zeca', 'bia'), false);
});
