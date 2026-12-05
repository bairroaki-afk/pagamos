# Pagamos v1 enxuta: protótipo de telas

Rodada de 03/12/2026 (UX/UI). Só documento, sem código. Base: `equipe/app/modelo-de-dados.md` e `app/lib/permissoes.js`.

## Fora da v1 (ficam na v1.1)
Localização, saldo do mês e lembretes. Nenhuma tela abaixo os usa.

## Regras de ouro que valem para todas as telas
- O Pagamos nunca recebe dinheiro. O Pix vai de pessoa para pessoa, no app do banco.
- Peça só o necessário: nome e e-mail (login Google). Sem CPF, sem telefone.
- Valores sempre em reais com vírgula; por baixo, centavos inteiros.
- O servidor repete toda checagem de permissão. A tela esconde o botão, mas a regra de verdade está em `permissoes.js`.
- Texto curto, botões de 44 px ou mais, uso com uma mão.

## Mapa de navegação
```
1 Entrar ──► 2 Meus grupos ──► 3 Criar grupo ──► 4 Convite
                  │                                   ▲
                  └──────────► 5 Grupo ───────────────┘
                                 ├─► 6 Nova despesa ─► 7 Divisão
                                 ├─► 8 Pagar com Pix ─► 9 Pago/pendente
                                 └─ (menu da conta) ─► 10 Apagar minha conta
Convidado (sem cadastro): link do convite ─► 4b Entrada ─► 5 Grupo (vê só o que a regra permite) ─► 8
```

---

## Tela 1: Entrar / criar conta
**Objetivo:** entrar com um toque, sem senha.
**Permissão:** nenhuma ainda. Depois do login, tudo passa por `podeVerGrupo`.
```
+--------------------------------+
|  Pagamos                       |
|  Divida a conta e pague por Pix|
|                                |
|  [ Continuar com Google ]      |
|                                |
|  Recebeu um convite? Abra o    |
|  link pelo WhatsApp: não       |
|  precisa de conta para pagar.  |
|                                |
|  Ao entrar, você aceita os     |
|  Termos e a Política de        |
|  Privacidade (links).          |
+--------------------------------+
```
- Pede só e-mail e nome do Google (escopos `openid`, `email`, `profile`). Não guarda senha.
- **Vazio:** não se aplica.
- **Erro:** "Não deu para entrar com o Google. Tente de novo." + botão "Tentar de novo". Se o usuário cancelar o Google, volta a esta tela sem mensagem de erro.

## Tela 2: Meus grupos
**Objetivo:** ver os grupos de que participo e abrir um.
**Permissão:** lista só grupos onde sou membro ativo (`podeVerGrupo`); quem foi removido não vê o grupo.
```
+--------------------------------+
| Meus grupos            [conta] |
|--------------------------------|
| Churrasco do Zé                |
| 5 pessoas · você deve R$ 32,50 |
|--------------------------------|
| Viagem Floripa                 |
| 4 pessoas · tudo acertado      |
|                                |
|            [ + Criar grupo ]   |
+--------------------------------+
```
- O resumo de cada grupo mostra só quanto eu devo naquele grupo. Sem "saldo do mês" (v1.1).
- **Vazio:** "Você ainda não está em nenhum grupo." + botão "Criar grupo" + frase "Ou abra o link de convite que um amigo mandou."
- **Erro:** "Não conseguimos carregar seus grupos." + "Tentar de novo".

## Tela 3: Criar grupo
**Objetivo:** criar o grupo com um nome e já convidar.
**Permissão:** qualquer usuário logado cria; quem cria vira `dono` (1 dono ativo por grupo).
```
+--------------------------------+
| < Novo grupo                   |
|                                |
| Nome do grupo                  |
| [ Churrasco do Zé          ]   |
|                                |
|     [ Criar e convidar ]       |
+--------------------------------+
```
- **Vazio/erro:** nome em branco: "Dê um nome ao grupo." Nome muito longo: "Use até 60 caracteres." Falha de rede: "Não foi possível criar. Seus dados continuam aqui, tente de novo."

## Tela 4: Convite
**Objetivo:** mandar o link pelo WhatsApp; o convidado entra e paga sem cadastro.
**Permissão:** `podeConvidar` (qualquer membro ativo). Ao abrir o link, `convidoValido(convite, agora, grupoId)`: existe, `usado_em` vazio, `agora < expira_em`. Uso único: o servidor grava `usado_em` na mesma operação.

4a. Quem convida
```
+--------------------------------+
| < Convidar para Churrasco      |
|                                |
| [ Enviar pelo WhatsApp ]       |
| [ Copiar link ]                |
|                                |
| O link vale para 1 pessoa e    |
| expira em breve. Gere outro    |
| para cada amigo.               |
+--------------------------------+
```
4b. Quem recebe (convidado)
```
+--------------------------------+
| Zé chamou você para            |
| "Churrasco do Zé"              |
|                                |
| Seu nome no grupo              |
| [ Ana                      ]   |
|                                |
| [ Entrar no grupo ]            |
| Entrar com Google (opcional,   |
| para ver o grupo em outro      |
| aparelho)                      |
+--------------------------------+
```
- O convidado só informa um nome de exibição. Sem e-mail, sem telefone.
- **Erro de convite** (usado, expirado ou de outro grupo; a regra não diferencia e a tela também não): "Este convite não vale mais. Peça um novo a quem te chamou." + sem botão de entrar.
- **Regra a decidir com o time:** como o convidado sem conta volta ao grupo depois (cookie do aparelho x pedir login). Registrar na rodada do servidor; a tela já deixa o login Google como opcional.

## Tela 5: Grupo (despesas e quem deve a quem)
**Objetivo:** ver o que foi gasto e o que cada um deve a quem.
**Permissão:** `podeVerGrupo` para tudo; `podeVerFoto` para o ícone de foto; `podeLancarDespesa` para mostrar "Nova despesa"; `podeApagarDespesa` para mostrar "Apagar" na despesa.
```
+--------------------------------+
| < Churrasco do Zé    [convidar]|
|--------------------------------|
| QUEM DEVE A QUEM               |
| Ana deve R$ 32,50 ao Zé [Pagar]|
| Bia deve R$ 10,00 ao Zé        |
|--------------------------------|
| DESPESAS                       |
| Carvão e carne  R$ 180,00      |
|  pago por Zé · 02/12 · [foto]  |
| Bebidas         R$ 60,00       |
|  pago por Bia · 02/12          |
|                                |
|         [ + Nova despesa ]     |
+--------------------------------+
```
- O botão "Pagar" só aparece nas dívidas em que eu sou quem deve. Nas minhas dívidas a receber aparece "Aguardando pagamento" ou "Marcar como pago" (tela 9).
- Despesa apagada some da lista e do cálculo.
- **Vazio:** "Nenhuma despesa ainda. Lance a primeira." + botão "Nova despesa". Bloco "Quem deve a quem": "Tudo acertado." quando não há pendência.
- **Erro:** "Você não faz parte deste grupo." (quem foi removido ou não é membro; sem revelar se o grupo existe) + botão "Voltar aos meus grupos".

## Tela 6: Nova despesa (com foto do cupom)
**Objetivo:** lançar quanto foi gasto, quem pagou e, se quiser, a foto do cupom.
**Permissão:** `podeLancarDespesa(grupo, eu, pagoPor)`: eu e quem pagou precisamos ser membros ativos. A foto é gravada em bucket privado e entregue só por rota que checa `podeVerFoto`; não existe link público.
```
+--------------------------------+
| < Nova despesa                 |
|                                |
| O que foi?                     |
| [ Carvão e carne           ]   |
| Valor (R$)                     |
| [ 180,00                   ]   |
| Quem pagou                     |
| [ Zé  v ]                      |
|                                |
| Foto do cupom (opcional)       |
| [ Tirar foto ] [ Da galeria ]  |
| Só quem está neste grupo vê a  |
| foto. Ela fica guardada por 12 |
| meses e você pode apagá-la     |
| quando quiser.                 |
| [ ] Concordo em enviar esta    |
|     foto ao grupo              |
|                                |
|        [ Continuar ]           |
+--------------------------------+
```
- **Texto de consentimento (fixo, ao lado da caixa):** "Só quem está neste grupo vê a foto. Ela fica guardada por 12 meses e você pode apagá-la quando quiser. Concordo em enviar esta foto ao grupo." Sem outro dado pedido: a foto sobe sozinha (POST `/api/grupos/:id/fotos`) e a tela guarda só a chave devolvida.
- **Consentimento:** a caixa é obrigatória apenas quando há foto, desmarcada por padrão, com o texto acima. Sem marcar, o botão de enviar a foto fica desativado, mas a despesa pode ser lançada sem foto.
- A foto não pode mostrar dados de terceiros por obrigação do usuário; a tela avisa: "Evite fotografar CPF ou cartão. Cubra antes de tirar a foto."
- **Vazio:** sem foto, a despesa segue normalmente.
- **Erro:** valor vazio ou zero: "Digite o valor." Valor inválido: "Use o formato 180,00." Foto grande demais ou formato não aceito: "Essa foto não pôde ser enviada. Tente outra ou lance sem foto." Sem rede: "Sem conexão. A despesa não foi lançada."
- **Erro de envio da foto** (arquivo acima de 5 MB, formato que não seja JPEG, PNG ou WEBP, sem rede ou serviço de fotos indisponível): mensagem em cima do campo da foto, em vermelho com ícone (não só cor): "Não foi possível enviar a foto. Tente de novo, escolha outra ou lance a despesa sem foto." Botões "Tentar de novo" e "Lançar sem foto", ambos com área de toque de 44 px. Os dados já digitados ficam na tela; a despesa nunca é bloqueada pela foto.

## Tela 7: Divisão (igual ou por valor)
**Objetivo:** dizer quanto cada pessoa deve da despesa; a soma sempre fecha ao centavo.
**Permissão:** mesma de `podeLancarDespesa`; só membros ativos entram na divisão. A parte de quem pagou não vira cobrança.
```
+--------------------------------+
| < Dividir R$ 180,00            |
|  ( Igual )   ( Por valor )     |
|--------------------------------|
| [x] Zé    R$ 36,00             |
| [x] Ana   R$ 36,00             |
| [x] Bia   R$ 36,00             |
| [x] Caio  R$ 36,00             |
| [x] Duda  R$ 36,00             |
|--------------------------------|
| Soma: R$ 180,00  ✔             |
|        [ Salvar despesa ]      |
+--------------------------------+
```
- **Igual:** divide entre os marcados, sobra de centavos vai a quem aparece primeiro (`repartir`, maior resto). Ex.: R$ 1,00 por 3 = 0,34 + 0,33 + 0,33.
- **Por valor:** cada linha vira campo editável; mostra "Falta R$ X" ou "Passou R$ X" e só libera salvar quando a diferença é zero.
- **Vazio:** nenhum marcado: "Escolha pelo menos uma pessoa."
- **Erro:** "A soma não bate com o valor da despesa." (por valor). Se alguém saiu do grupo durante a edição: "Fulano não está mais no grupo. Atualize a divisão."

## Tela 8: Pagar com Pix Copia e Cola
**Objetivo:** quem deve paga a outra pessoa, direto no app do banco. O Pagamos não toca no dinheiro.
**Permissão:** `podeVerGrupo` para abrir a dívida. A chave Pix usada é a do recebedor, cadastrada por ele e guardada em tabela separada (`chaves_pix`), nunca a de outra pessoa.
```
+--------------------------------+
| < Pagar ao Zé                  |
|                                |
|  Você deve   R$ 32,50          |
|                                |
| [ Copiar Pix Copia e Cola ]    |
|                                |
| 1. Toque em copiar.            |
| 2. Abra o app do seu banco.    |
| 3. Escolha Pix > Copia e Cola. |
| 4. Confira o nome do Zé e o    |
|    valor, e pague.             |
|                                |
| O Pix vai direto de você para  |
| o Zé. O Pagamos não recebe,    |
| não guarda nem repassa nada.   |
|                                |
| [ Já paguei: avisar o Zé ]     |  <- v1.1, não entra agora
+--------------------------------+
```
- O botão "Já paguei" fica de fora da v1 (decisão registrada no modelo de dados; entra na v1.1).
- **Vazio (recebedor sem chave Pix):** "O Zé ainda não cadastrou uma chave Pix. Peça a chave a ele e pague pelo seu banco." + botão "Copiar valor (32,50)". Sem chave, não se monta Copia e Cola.
- **Erro:** "Não foi possível copiar. Selecione o código e copie à mão." (mostrar o código em caixa de texto como alternativa).
- **Cuidado de golpe:** a tela manda conferir o nome do recebedor no banco antes de confirmar.

## Tela 9: Marcar como pago / pendente
**Objetivo:** quem recebeu o Pix confirma na lista que a dívida foi paga.
**Permissão:** `podeMarcarPago(grupo, eu, pagamento)`: só quem recebe (`para`) marca; quem deve não se autoconfirma. Quem recebe pode voltar para pendente se errou o toque. Se o recebedor apagou a conta ("Ex-membro"), o dono do grupo passa a poder marcar (decisão do CEO de 02/12; a rota precisa implementar).
```
+--------------------------------+
| Ana deve R$ 32,50 a você       |
| Status: Pendente               |
| [ Marcar como pago ]           |
+--------------------------------+
+--------------------------------+
| Ana pagou R$ 32,50 a você      |
| Status: Pago em 03/12          |
| [ Voltar para pendente ]       |
+--------------------------------+
```
- Para quem deve, o status aparece sem botão: "Aguardando o Zé confirmar".
- **Vazio:** sem dívidas: "Tudo acertado."
- **Erro:** "Só quem recebe pode marcar como pago." (quando alguém sem permissão chega à rota). Falha de rede: "Não foi possível salvar. O status não mudou."
- Efeito colateral: com algum pagamento da despesa já pago, `podeApagarDespesa` passa a negar; na tela 5 o botão "Apagar" some e uma nota explica: "Despesa com pagamento confirmado não pode ser apagada."

## Tela 10: Apagar minha conta
**Objetivo:** o usuário sai e leva os dados dele, com confirmação clara.
**Permissão:** só o próprio usuário logado apaga a própria conta. Se for o `dono` de grupos, o papel passa ao membro ativo mais antigo; se não houver ninguém, o grupo é apagado (regras do modelo de dados).
```
+--------------------------------+
| < Apagar minha conta           |
|                                |
| O que acontece:                |
| - Seu nome vira "Ex-membro".   |
| - Seu e-mail e sua chave Pix   |
|   são apagados.                |
| - As fotos de cupom que você   |
|   enviou são apagadas.         |
| - Os convites que você criou e |
|   ninguém usou são apagados.   |
| - Você sai de todos os grupos. |
| - Os valores das despesas e as |
|   dívidas continuam para o     |
|   grupo fechar a conta.        |
| - Tudo é feito na hora.        |
|                                |
| Você é dono de 2 grupos. A     |
| posse passa ao membro mais     |
| antigo; grupo sem outros       |
| membros é apagado.             |
|                                |
| Digite APAGAR para confirmar   |
| [                          ]   |
|                                |
| [ Apagar minha conta ]         |
| [ Cancelar ]                   |
+--------------------------------+
```
- Botão de apagar só ativa com "APAGAR" digitado. Ação irreversível, dita sem rodeios.
- **Vazio:** não se aplica.
- **Erro:** "Não foi possível pedir a exclusão. Tente de novo ou fale com a gente." + link de contato. Depois do pedido: "Conta apagada. Obrigado por ter usado o Pagamos." e volta para a página inicial. A exclusão é executada na hora (sem prazo de espera; não existe "7 dias"). Cada promessa desta tela é conferida em tests/apagar-conta-promessas.test.mjs. O bloco "Você é dono de N grupo(s)" vem de GET /api/grupos (papel "dono"); sem login (401) ele não aparece.

---

## Pendências e decisões para a rodada de servidor
- Como o convidado sem conta volta ao grupo (cookie do aparelho x login Google opcional): definir na rota.
- Recebedor "Ex-membro": rota deve permitir que o dono marque como pago.
- Política de Privacidade (atualizada em 04/12/2026): 12 meses para fotos; apagar conta é na hora (o "7 dias" da reunião 02 foi trocado pela execução imediata do código).
- Teste de usabilidade: 5 pessoas fazendo "criar grupo, convidar, lançar despesa, pagar" sem ajuda; medir toques e onde travam.
