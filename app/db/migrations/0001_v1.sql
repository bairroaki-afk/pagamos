-- Pagamos v1 (teste fechado): esquema SQLite para Cloudflare D1.
-- Regras de ouro:
--  * O Pagamos NUNCA recebe, guarda ou movimenta dinheiro. Aqui só se registra QUEM DEVE QUANTO A QUEM.
--    Não existe saldo de carteira nem conta de custódia. O Pix vai de pessoa para pessoa.
--  * Dinheiro sempre em CENTAVOS INTEIROS (INTEGER). Nunca REAL.
--  * LGPD: só o necessário. Sem CPF, sem telefone, sem localização (localização é v1.1).
--  * Datas em texto ISO 8601 UTC (ex.: 2026-12-03T14:30:00Z).
--  * Conta apagada = ANONIMIZAÇÃO (a linha de usuarios fica, sem dados pessoais), para a soma do grupo não mudar.
-- Espaço para a v1.1: tabelas novas (presenca, localizacoes, lembretes, saldo mensal) entram em 0002_*.sql,
-- apontando para grupos/usuarios. Nada na v1 precisa mudar para isso.

PRAGMA foreign_keys = ON;

CREATE TABLE usuarios (
  id          TEXT PRIMARY KEY,                       -- id aleatório (UUID), gerado no servidor
  nome        TEXT NOT NULL CHECK (length(nome) BETWEEN 1 AND 80),
  email       TEXT CHECK (email IS NULL OR length(email) <= 254), -- vem do login Google; vira NULL ao apagar a conta
  criado_em   TEXT NOT NULL,
  apagado_em  TEXT                                    -- preenchido ao pedir a exclusão; nome vira 'Ex-membro'
);
-- e-mail único entre contas ativas (contas anonimizadas têm e-mail nulo)
CREATE UNIQUE INDEX ux_usuarios_email ON usuarios (lower(email)) WHERE email IS NOT NULL;

-- Chave Pix: OPCIONAL e SÓ a do próprio usuário. Serve apenas para montar o Pix Copia e Cola
-- quando OUTRA pessoa do grupo for pagar este usuário. Nunca guardamos chave de terceiros.
-- Fica em tabela separada para ser apagada de forma simples. ATENÇÃO: como a conta é ANONIMIZADA (a linha de usuarios
-- não é removida), o ON DELETE CASCADE NÃO dispara; a rotina de apagar conta precisa fazer DELETE FROM chaves_pix explícito.
-- O Pagamos não valida nem movimenta nada: só monta o texto do Pix para a pessoa pagar no app do banco dela.
CREATE TABLE chaves_pix (
  usuario_id    TEXT PRIMARY KEY REFERENCES usuarios (id) ON DELETE CASCADE,
  chave         TEXT NOT NULL CHECK (length(chave) BETWEEN 1 AND 77),
  atualizado_em TEXT NOT NULL
);

CREATE TABLE grupos (
  id         TEXT PRIMARY KEY,
  nome       TEXT NOT NULL CHECK (length(nome) BETWEEN 1 AND 80),
  criado_por TEXT NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT, -- usuário só é anonimizado, não apagado de verdade
  criado_em  TEXT NOT NULL
);

CREATE TABLE membros (
  grupo_id    TEXT NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
  usuario_id  TEXT NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
  papel       TEXT NOT NULL CHECK (papel IN ('dono', 'membro')),
  entrou_em   TEXT NOT NULL,
  removido_em TEXT,                                   -- saiu ou foi removido: perde acesso, histórico fica
  PRIMARY KEY (grupo_id, usuario_id)
);
CREATE INDEX ix_membros_usuario ON membros (usuario_id);
-- no máximo 1 dono ativo por grupo
CREATE UNIQUE INDEX ux_membros_dono ON membros (grupo_id) WHERE papel = 'dono' AND removido_em IS NULL;

CREATE TABLE convites (
  token       TEXT PRIMARY KEY,                       -- aleatório, 128 bits ou mais, vindo de crypto.getRandomValues
  grupo_id    TEXT NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
  criado_por  TEXT REFERENCES usuarios (id) ON DELETE SET NULL,
  criado_em   TEXT NOT NULL,
  expira_em   TEXT NOT NULL,
  usado_em    TEXT,                                   -- uso único: preenchido no primeiro uso
  usado_por   TEXT REFERENCES usuarios (id) ON DELETE SET NULL
);
CREATE INDEX ix_convites_grupo ON convites (grupo_id);

CREATE TABLE despesas (
  id             TEXT PRIMARY KEY,
  grupo_id       TEXT NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
  pago_por       TEXT NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT, -- quem adiantou o dinheiro
  descricao      TEXT NOT NULL CHECK (length(descricao) BETWEEN 1 AND 120),
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0 AND valor_centavos <= 1000000000),
  foto_chave     TEXT,                                -- chave do objeto no R2 (bucket PRIVADO) ou NULL. Nunca URL pública.
  criado_em      TEXT NOT NULL,
  apagado_em     TEXT                                 -- exclusão lógica da despesa (desfaz as divisões do cálculo)
);
CREATE INDEX ix_despesas_grupo ON despesas (grupo_id, criado_em);
CREATE INDEX ix_despesas_pago_por ON despesas (pago_por);

-- Uma linha por pessoa que divide a despesa (inclui quem pagou). A soma de valor_centavos
-- por despesa tem de ser igual a despesas.valor_centavos (garantido por app/lib/divisao.js e testado).
CREATE TABLE divisoes (
  despesa_id     TEXT NOT NULL REFERENCES despesas (id) ON DELETE CASCADE,
  usuario_id     TEXT NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT,
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos >= 0),
  PRIMARY KEY (despesa_id, usuario_id)
);
CREATE INDEX ix_divisoes_usuario ON divisoes (usuario_id);

-- Cada linha é "de deve a para". NÃO é transferência feita pelo Pagamos: a pessoa paga por Pix no app do banco
-- e o status só registra pendente/pago.
CREATE TABLE pagamentos (
  id             TEXT PRIMARY KEY,
  grupo_id       TEXT NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
  despesa_id     TEXT REFERENCES despesas (id) ON DELETE CASCADE,
  de             TEXT NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT, -- quem deve
  para           TEXT NOT NULL REFERENCES usuarios (id) ON DELETE RESTRICT, -- quem recebe
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  status         TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago')),
  marcado_em     TEXT,                                -- quando virou 'pago'
  marcado_por    TEXT REFERENCES usuarios (id) ON DELETE SET NULL,
  CHECK (de <> para),
  CHECK ((status = 'pago') = (marcado_em IS NOT NULL))
);
CREATE INDEX ix_pagamentos_grupo ON pagamentos (grupo_id, status);
CREATE INDEX ix_pagamentos_de ON pagamentos (de);
CREATE INDEX ix_pagamentos_para ON pagamentos (para);
CREATE INDEX ix_pagamentos_despesa ON pagamentos (despesa_id);
