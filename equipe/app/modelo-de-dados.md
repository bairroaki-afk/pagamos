# Pagamos v1: modelo de dados e regras de segurança

Rodada de 03/12 a 06/12/2026. Tudo local; nenhuma conta externa foi criada.
Arquivos: `app/db/migrations/0001_v1.sql`, `app/lib/permissoes.js`, `app/lib/divisao.js`, testes em `tests/app-*.test.mjs`.

## Regras de ouro
- O Pagamos nunca recebe, guarda ou movimenta dinheiro. O Pix vai de pessoa para pessoa, no app do banco. Não existe saldo de carteira nem conta de custódia. A tabela `pagamentos` só diz "fulano deve X a beltrano" e se já foi pago.
- Dinheiro sempre em centavos inteiros.
- LGPD: só o necessário. Sem CPF, sem telefone. Fotos só para o grupo. Apagar a conta é possível.
- v1.1 (localização, presença, saldo do mês, lembretes) não está modelada. Entra depois em `0002_*.sql` sem mudar nada da v1.

## O esquema em linguagem simples
| Tabela | Para que serve |
|---|---|
| usuarios | Quem tem conta: nome, e-mail (do login Google), criado_em e apagado_em. |
| chaves_pix | Chave Pix opcional, só a do próprio usuário. Serve para montar o Pix Copia e Cola quando outra pessoa for pagar. Tabela separada para apagar fácil. |
| grupos | O grupo (nome, quem criou). |
| membros | Quem está em qual grupo. Papel: dono ou membro. `removido_em` marca quem saiu ou foi removido (perde o acesso, o histórico fica). Só 1 dono ativo por grupo. |
| convites | Link de convite: token aleatório, `expira_em`, `usado_em`. Uso único. |
| despesas | Valor em centavos, quem pagou (`pago_por`), descrição, `foto_chave` (objeto no R2, ou nulo) e data. |
| divisoes | Quanto cada pessoa deve da despesa. A soma sempre bate com o valor da despesa, ao centavo. |
| pagamentos | De quem deve, para quem recebe, valor, status (pendente ou pago) e quando foi marcado. |

Apagar grupo apaga em cascata membros, convites, despesas, divisões e pagamentos. Usuários nunca são apagados de verdade (FK `RESTRICT`); são anonimizados (ver abaixo).

## Regras de permissão (`app/lib/permissoes.js`)
Funções puras; o servidor repete essas checagens em toda rota e nunca confia no que o celular manda.
- Ver grupo, despesas e fotos: só membro ativo. Quem foi removido perde tudo na hora. Não existe link público de foto; o bucket é privado e a foto é entregue por uma rota que checa `podeVerFoto`.
- Lançar despesa: membro ativo; quem pagou também precisa ser membro ativo.
- Convidar: membro ativo (dono ou membro).
- Convite válido: existe, `usado_em` vazio e `agora < expira_em`. No instante exato do vencimento já está vencido. Ao usar, o servidor grava `usado_em` na mesma operação (UPDATE ... WHERE usado_em IS NULL) para dois cliques simultâneos não usarem o mesmo link.
- Marcar como pago: **só quem recebe** (`para`). Decisão: quem recebe é quem vê o Pix cair no banco; quem deve não se autoconfirma. Quem recebe pode voltar para pendente se errou o toque. Fica para decidir na v1.1: um botão "avisar que paguei" para quem deve (não muda o status, só avisa).
- Apagar despesa: quem a lançou ou o dono do grupo, e só se nenhum pagamento dela estiver pago.

## Divisão (`app/lib/divisao.js`)
Usa `repartir` de `src/lib/racha.js` (maior resto; sobra vai para quem aparece primeiro na lista). Exemplos testados: 100 centavos por 3 = 34 + 33 + 33; 1 centavo por 2 = 1 + 0; 1.000 casos aleatórios com soma igual ao total. A parte de quem pagou não vira cobrança.

## Prazos de guarda (decididos pelo CEO)
| Dado | Prazo |
|---|---|
| Fotos de cupom | 12 meses; depois o objeto é apagado do R2 e `foto_chave` vira nulo. |
| Localização (v1.1, quando existir) | 90 dias. |
| Conta apagada a pedido | Na hora, anonimização completa (alinhado em 05/12 ao serviço e à tela 10; teste `tests/apagar-conta-promessas.test.mjs`). |

Falta implementar a rotina que apaga as fotos vencidas (job agendado). Fica para o ciclo do servidor.

## Quando alguém apaga a conta
1. Na hora: `usuarios.nome` vira "Ex-membro", `email` vira nulo, `apagado_em` é preenchido. A linha do usuário fica (as despesas e divisões dele continuam apontando para ela).
2. A chave Pix dele é apagada com `DELETE FROM chaves_pix` explícito. A cascata não dispara, porque a linha de `usuarios` é anonimizada e não apagada (apontado pela Qualidade em 02/12, 23h).
3a. Pagamento pendente cujo recebedor virou "Ex-membro": o dono do grupo passa a poder marcar como pago (decisão do CEO em 02/12, 23h; implementar na rota).
3b. Fotos: a v1 grava `foto_enviada_por` igual a `pago_por` (só quem lança a despesa envia a foto). Se isso mudar, crie a coluna antes.
3. As fotos de cupom das despesas que ele lançou são apagadas do R2 e `foto_chave` fica nulo. Os valores das despesas ficam.
4. Ele sai de todos os grupos (`removido_em`). A soma do grupo não muda; os pagamentos pendentes dele continuam aparecendo com o nome "Ex-membro" para o grupo poder fechar a conta.
5. Se ele era o dono, o papel passa ao membro ativo mais antigo; se não houver ninguém, o grupo é apagado.
6. O login do Google é desvinculado; o Pagamos não guarda senha.

## O que fica para o Flávio criar (nada foi criado)
Todos os passos são no painel da Cloudflare ou do Google, com a conta dele. Não passar senhas ou tokens por mensagem.

### Banco D1
1. Painel Cloudflare > Workers & Pages > D1 SQL Database > Create database. Nome sugerido: `pagamos-v1`.
2. Na aba Console do banco, colar o conteúdo de `app/db/migrations/0001_v1.sql` e executar (ou usar `wrangler d1 execute`, se o Flávio já tiver o wrangler logado).
3. Avisar a equipe que o banco existe. A ligação (binding) com o projeto do Pages é feita por quem tem a decisão de configuração, depois.

### Bucket R2 (fotos)
1. Painel > R2 > Create bucket. Nome sugerido: `pagamos-fotos`. Deixar PRIVADO (não ativar acesso público nem domínio público).
2. Criar regra de ciclo de vida (Object lifecycle) para apagar objetos após 12 meses (365 dias), como rede de segurança dos prazos.
3. Confirmar o plano e o limite gratuito do R2 antes de ligar (conferir na página de preços da Cloudflare; não há número definido aqui).

### OAuth do Google (login)
1. Console do Google Cloud > APIs e serviços > Tela de consentimento OAuth. Tipo Externo; nome "Pagamos"; e-mail de suporte; domínio `pagamos.com.br`; links da política de privacidade e dos termos (precisam existir no site).
2. Escopos: só `openid`, `email` e `profile`. Nada além.
3. Modo teste: adicionar os e-mails dos testadores (teste fechado até 13/12/2026).
4. Credenciais > Criar ID do cliente OAuth > Aplicativo da Web. Origem autorizada: `https://pagamos.com.br`. URI de redirecionamento: será informado pelo TI quando a rota de login existir.
5. Guardar o Client ID e o Client Secret só nos segredos do Cloudflare Pages (nunca no GitHub nem no chat).

## Pendências desta rodada
- Rotas do servidor (Pages Functions) que usam estas regras: próxima rodada.
- Revisão de UX da tela de convite e do texto de "marcar como pago".
- Texto da política de privacidade conforme os prazos acima (Jurídico/CEO).

## Camada de serviço (`app/lib/servico.js`)
Rodada de 03/12/2026, 04h. Funções assíncronas sobre um banco injetado, com a forma do D1: `prepare().bind().run()/all()/first()` e `batch()` (transação). Sem rota HTTP, sem login e sem tela ainda; nada disso entra em `src/pages`. Quem chama passa `agora` (ISO UTC) e, se quiser, `gerarId`.
| Função | O que faz |
|---|---|
| `criarGrupo` | Grupo + dono (quem criou) no mesmo batch. |
| `criarConvite` | Membro ativo cria convite de uso único com validade (7 dias por padrão). O token vem de `crypto.getRandomValues` (22 caracteres ou mais). |
| `entrarPorConvite` | Valida com `convidoValido`; marca o convite usado e insere o membro no mesmo batch (`UPDATE ... WHERE usado_em IS NULL`), então dois cliques não usam o mesmo link. Quem já saiu do grupo volta como membro. |
| `lancarDespesa` | Checa `podeLancarDespesa`, exige que todos os participantes sejam membros ativos, divide com `gerarDivisoes` e grava despesa, divisões e pagamentos pendentes num batch só. Falhou no meio, nada fica gravado. |
| `marcarPago` | Só quem recebe (`para`) marca ou desfaz. Exceção do CEO (02/12, 23h): se quem recebe virou "Ex-membro", o dono do grupo marca. |
| `apagarDespesa` | `podeApagarDespesa`; exclusão lógica, apaga os pagamentos dela e devolve a chave da foto em `fotosParaRemover`. |
| `apagarConta` | Anonimização em um batch: nome "Ex-membro", e-mail nulo, `DELETE FROM chaves_pix`, sai dos grupos, passa o dono ao membro ativo mais antigo (ou apaga o grupo se ninguém sobra), apaga convites dele não usados e zera `foto_chave` das despesas dele. Devolve `{ fotosParaRemover }`. |
Erros: `ServicoError` com `codigo` em `invalido`, `nao_encontrado`, `sem_permissao` ou `convite_invalido`.
- Quem chama apaga as fotos do R2 **depois** que o banco confirmou. Se o apagamento no R2 falhar, repetir com a lista; a chave já saiu do banco.
- Testes: `tests/app-servico.test.mjs` (SQLite em memória com `node:sqlite`, aplicando a migração 0001 de verdade).
- Pendente: rotas (Pages Functions) que chamam estas funções; adaptador D1 real é só passar o binding do D1, que já tem esta interface.

## Rotas da API
Rodada de 03/12/2026 (PG). Cloudflare Pages Functions em `functions/api/`, JSON, sobre `app/lib/servico.js`. O binding D1 se chama `DB` (declarado só como comentário em `wrangler.toml`: o banco real é criado pelo Flávio). Utilitários em `app/lib/http.js` e leituras em `app/lib/leitura.js`.
| Método e rota | Faz |
|---|---|
| `GET /api/grupos` | Meus grupos. |
| `POST /api/grupos` `{nome}` | Cria grupo (201). |
| `GET /api/grupos/:id` | Membros, despesas e pagamentos; quem não é membro ativo recebe 404. |
| `POST /api/grupos/:id/convites` | Cria convite de uso único (201), token de 22 caracteres. |
| `POST /api/convites/:codigo` | Entra no grupo. |
| `POST /api/despesas` `{grupoId, descricao, valorCentavos, participantes, pesos?, pagoPor?}` | Lança despesa (201). Valor sempre em centavos inteiros. Foto de cupom fica para quando o R2 existir. |
| `DELETE /api/despesas/:id` | Apaga despesa (lógico). |
| `POST` / `DELETE /api/pagamentos/:id/pago` | Marca como pago / volta para pendente (só quem recebe; exceção do dono para Ex-membro). |
| `DELETE /api/conta` | Anonimiza a conta de quem chama. |
Status: 400 dado inválido, 401 sem login, 403 sem permissão, 404 não encontrado (inclui convite inválido ou vencido), 500 erro inesperado sem detalhes.
- **Login:** o login real (Google) ainda não existe, então em produção `functions/api/_middleware.js` responde 401 em toda rota. O login de desenvolvimento só liga com `DEV_LOGIN=1` em `.dev.vars` (local, no `.gitignore`): envie o cabeçalho `x-dev-user: ana` (ou cookie `dev_user`) e o usuário de teste é criado. Nunca definir `DEV_LOGIN` no painel da Cloudflare.
- **Teste local:** `tests/app-rotas.test.mjs` chama middleware e handlers direto, com SQLite em memória. `wrangler` não está instalado no projeto; não foi feito teste com `wrangler pages dev` (exigiria instalar o pacote).
- **Fotos (feito em 03/12, ainda sem R2 real):** `POST /api/grupos/:id/fotos` (corpo binário; JPEG/PNG/WEBP conferidos pelos bytes; até 5 MB, senão 413; devolve `{chave}` no formato `fotos/<grupoId>/<uuid>.<ext>`) e `GET /api/fotos?chave=...` (só membro ativo do grupo da chave; `Cache-Control: private, no-store`; chave fora do formato = 400). Sem o binding `FOTOS` as duas respondem 503 (login continua exigido antes: 401). `DELETE /api/despesas/:id` e `DELETE /api/conta` apagam do R2 as chaves de `fotosParaRemover` depois da transação; falha do R2 só vai para o console (a chave já saiu do banco). `POST /api/despesas` aceita `fotoChave` opcional. Lógica em `app/lib/fotos.js`, testes em `tests/app-fotos.test.mjs`. O binding está comentado em `wrangler.toml`.
- **Pendente:** criar o bucket e ligar o binding (Flávio); ligar o disparo da rotina das fotos vencidas (seção abaixo); rota de login Google; telas.

## Rotina das fotos vencidas
Rodada de 04/12/2026 (TI). A função `apagarFotosVencidas(db, { agora, meses = 12, limite = 500, bucket })` em `app/lib/servico.js` está pronta e testada (`tests/app-fotos-vencidas.test.mjs`). Ela acha despesas com `foto_chave` e `criado_em` anterior a (agora menos 12 meses), zera a chave no banco (valor, divisão e pagamentos não mudam), apaga a chave do R2 se receber o `bucket` e devolve `{ zeradas, falhas }`. Falha do R2 vira só uma contagem no console (sem dado pessoal): a chave já saiu do banco e não há tabela de pendências nesta versão. Processa no máximo 500 por chamada, das mais antigas; o disparo seguinte pega o resto.
- **Sem rota pública, de propósito.** Cloudflare Pages Functions não têm Cron. Quem dispara é outra peça, criada pelo Flávio. Duas opções, que podem ser usadas juntas:
  1. **Worker com Cron Trigger** (diário): **o arquivo existe** (rodada de 04/12/2026): `app/worker-fotos/index.js` (só `scheduled`, que chama `apagarFotosVencidas(env.DB, { bucket: env.FOTOS, agora: <horário agendado> })` e loga só contagens; qualquer requisição HTTP responde 404) e `app/worker-fotos/wrangler.toml.exemplo` (nome, cron `0 6 * * *` = 03h de Brasília, bindings com marcador `<ID_DO_D1>`). Não há `wrangler.toml` real e o build do site não empacota essa pasta. Criar o Worker na conta é do Flávio. Passo a passo:
     1. Já ter o D1 `pagamos-v1` (com as migrações aplicadas) e o bucket R2 privado `pagamos-fotos`, os mesmos do app.
     2. Copiar `app/worker-fotos/wrangler.toml.exemplo` para `app/worker-fotos/wrangler.toml` e trocar `<ID_DO_D1>` pelo `database_id` mostrado no painel (Workers e Pages, D1). Conferir `database_name` e `bucket_name`.
     3. Conferir os bindings no arquivo: `DB` (D1) e `FOTOS` (R2), com esses nomes exatos.
     4. Conferir o cron: `crons = ["0 6 * * *"]` (diário, 06h UTC = 03h de Brasília).
     5. Publicar: `npx wrangler deploy -c app/worker-fotos/wrangler.toml` (pede login na Cloudflare; o login é do Flávio).
     6. No painel, em Workers e Pages, `pagamos-fotos-vencidas`, Settings, Triggers: confirmar o Cron Trigger. Para testar sem esperar, usar `npx wrangler dev -c app/worker-fotos/wrangler.toml --test-scheduled`.
     7. Ver os logs do primeiro disparo (Observability ou `npx wrangler tail`): deve aparecer `fotos vencidas: zeradas=N falhas=0`. `falhas` diferente de 0 quer dizer que o R2 recusou algum apagamento (a chave já saiu do banco; revisar o bucket).
  2. **Regra de ciclo de vida do bucket** (R2, painel: bucket, Settings, Object lifecycle rules): apagar objetos com 365 dias de idade. Garante a remoção do arquivo mesmo se o Worker falhar, mas não zera `foto_chave` no banco; por isso o ideal é ter as duas.
- Antes da abertura do app ao público: ligar pelo menos a opção 1 e conferir no primeiro disparo o resultado (`falhas` igual a 0).
