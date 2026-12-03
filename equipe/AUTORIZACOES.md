# Autorizações do Pagamos

Registro mantido pelo CEO. Cada linha tem: data, decisão, quem autorizou e onde está o detalhe.

O que é do Dono (dinheiro, contas, contratos, marca, contato externo e risco ao AdSense) só entra com o sim do Flávio.

| Data | Decisão | Autorização | Detalhe |
|---|---|---|---|
| 02/12/2026 | Novo rumo: "pagamos juntos", com calculadoras para dividir contas e compras (fase 1, custo zero) | Time, 14 a 0, dentro da autonomia dada pelo Dono | `reunioes/2026-12-02-reuniao-01.md` |
| 02/12/2026 | Condições da Consultoria viram regra: nunca tocar no dinheiro do usuário, nenhum dado pessoal no servidor, aviso "ferramenta de cálculo", gerador de Pix só com teste | Time, 14 a 0 | idem |
| 02/12/2026 | Fase 2 (PWA, grupos salvos, Pix Copia e Cola) só após a revisão de 31/01/2027 com números reais | Time, 14 a 0 | idem |
| 02/12/2026 | Plano revisado pela crítica do Dono: app com conta e retenção (grupos, convites, foto do cupom, confirmação de presença, Pix, saldo, lembretes); calculadoras como porta de entrada. Substitui a reunião 01 no que for diferente | Time, 14 a 0 | `reunioes/2026-12-02-reuniao-02.md` |
| 02/12/2026 | Novas condições da Consultoria (LGPD, localização só da própria pessoa, segurança, teste fechado) | Time, 14 a 0 | idem |
| 02/12/2026 | **v1 enxuta (13/12):** só grupo, convite, despesa com foto, divisão, Pix Copia e Cola e pago/pendente. Localização (opcional, desligada por padrão), saldo do mês e lembretes vão para a v1.1 (20/12), depois do teste fechado | **Dono (Flávio)**, por recomendação do Conselheiro | `reunioes/2026-12-02-reuniao-02.md`, seção 7b |
| 02/12/2026 | Aprovação total do Dono. Tudo é feito e testado localmente (D1/R2 simulados, login de desenvolvimento). O PG não faz push até o Dono dar o comando de subir | **Dono (Flávio)** | mensagem de 02/12 |
| 02/12/2026 | Economia de tokens: as 14 funções agrupadas em até 4 subagentes; cobrança do CEO só em rodada completa; Consultoria só em decisão nova | **Dono (Flávio)** | `TIME.md` |
| 02/12/2026 | **Carta branca ao CEO** para decidir no lugar do Dono. Ficam fora: senhas, contas, cadastros, termos, pagamentos, mensagens, posts em nome dele, configurações de contas e o comando de subir o PG | **Dono (Flávio)** | mensagem de 02/12, 23h |
| 02/12/2026 | Prazos de guarda: fotos de cupom 12 meses, localização 90 dias, conta apagada a pedido em até 7 dias | CEO, pela carta branca | sugestão da reunião 02 |
| 02/12/2026 | Teste fechado: começa pelo próprio Dono. Os convidados são escolhidos e chamados por ele, porque o time não manda mensagens | CEO, pela carta branca | idem |
| 02/12/2026 | Racha-conta: FAQ e frase "Calculado em pagamos.com.br" no resumo copiado aprovadas; taxa de serviço segue em "opcional" (padrão 0%) | CEO, pela carta branca | rodada 22h |
| 02/12/2026 | Calculadora de desconto de multa (item de dinheiro do backlog) entra em /calculadoras/; o fator multiplicador é digitado pelo usuário até haver tabela conferida | CEO, pela carta branca | idem |
| 02/12/2026 | Correção do guia de multas pelo art. 284, § 6º do CTB, conferida pela Qualidade no Planalto | CEO, pela carta branca (conteúdo) | idem, `checagem.md` |
| Pendente | Login Google (OAuth), D1 e R2 na Cloudflare, prazos de guarda dos dados, lista do teste fechado | Precisa do Dono | idem, seção 8 |
| Pendente | Fase 3 (compra coletiva com parceiros) | Precisa de novo voto e do sim do Dono | idem |
| 02/12/2026 23h | Modelo de dados da v1 aprovado (Qualidade, nota 8,5): marcar pago só por quem recebe; apagar despesa só por quem lançou ou pelo dono, sem pagamento já pago; dono não sai sem passar o papel; conta anonimizada como "Ex-membro" | CEO, pela carta branca (produto) | `equipe/app/modelo-de-dados.md` |
| 02/12/2026 23h | Recebedor que vira Ex-membro: o dono do grupo pode marcar o pagamento como pago | CEO, pela carta branca (produto) | idem |
| 02/12/2026 23h | Marcadores `{{AFILIADO:pagbank}}` comentados nos guias do boleto com Pix e do DAS (invisíveis até o Flávio enviar o link) | CEO, pela carta branca (afiliado a recomendar) | `CLAUDINHO/equipe/MONETIZACAO.md` |
| 03/12/2026 04h | Item de dinheiro "Precisa de contador?" sem formulário (regra: nunca pedir dados do leitor); bloco "Contador parceiro" vazio, marcado como "Parceiro" | CEO, pela carta branca (monetização interna) | `CLAUDINHO/equipe/DECISOES-CEO.md` |
| 03/12/2026 05h | Rotas da API da v1 (Pages Functions) com login de desenvolvimento só com DEV_LOGIN === "1" local; produção responde 401 até o login Google (Qualidade 8,5) | CEO, pela carta branca (produto) | `equipe/app/modelo-de-dados.md`, `checagem.md` |
| 03/12/2026 05h | Fica como está: não-membro recebe 403 em despesa/pagamento existente e 404 em inexistente (ids são UUID aleatórios, risco baixo) | CEO, pela carta branca (produto) | `checagem.md` |
| 03/12/2026 05h | Página /anuncie/ do PG (sob consulta, "Parceiro", sem audiência; destaque nas calculadoras "em preparação") como item de dinheiro (Qualidade 9) | CEO, pela carta branca (monetização) | `src/pages/anuncie.astro` |
| 03/12/2026 07h | Calculadora de amigo secreto antecipada para 03/12 (pico de dezembro), sorteio só no aparelho, sem salvar nomes nem pedir dados | CEO, pela carta branca (conteúdo e monetização) | `CLAUDINHO/equipe/DECISOES-CEO.md` |
| 03/12/2026 08h | Foto do cupom: envio a R2 privado (só JPEG/PNG/WEBP por bytes, até 5 MB, chave presa ao grupo, leitura só por membro, sem URL pública); rotas respondem 503 até o Flávio criar o bucket | CEO, pela carta branca (produto) | `app/lib/fotos.js`, Qualidade 9 |
| 03/12/2026 08h | Kit de venda "Contador parceiro" (CRC ativo obrigatório, sem número de audiência, envio só depois do push do PG e pelo Flávio) como item de dinheiro | CEO, pela carta branca (monetização) | `equipe/vendas/kit-contadores.md`, Qualidade 9 |
| 03/12/2026 10h | Foto do cupom com chave de uso único (índice UNIQUE parcial na migração 0002, 409 "conflito"); a chave volta a valer depois de apagar a despesa, porque cada envio gera UUID novo | CEO, pela carta branca (produto) | `app/db/migrations/0002_foto_unica.sql`, Qualidade 9 |
| 03/12/2026 10h | Blocos de anúncio "meio" (depois da ferramenta) e "fim" (depois do FAQ) nas 5 calculadoras, nunca no topo nem colados a alerta de golpe; nada aparece até existirem os slots | CEO, pela carta branca (monetização) | `src/pages/calculadoras/*.astro`, Qualidade 9 |
| 03/12/2026 11h | Front do app v1: telas 2, 3 e 5 em /app/ (noindex, fora do sitemap, sem anúncio, "teste fechado" quando a API responde 401) | CEO, pela carta branca (produto) | `src/pages/app/` |
| 03/12/2026 11h | Item de dinheiro: teste no `dist/` que reprova anúncio antes do h1, perto de alerta de golpe ou em /app/ (ideia da Qualidade aprovada) | CEO, pela carta branca (monetização) | `tests/` |
| 03/12/2026 13h | Rota GET /api/eu (só id e nome), saldo "Você deve / Te devem" na tela do grupo, tela "Nova despesa" com foto opcional só depois do consentimento e barra fixa "+ Nova despesa" | CEO, pela carta branca (produto) | `functions/api/eu.js`, `src/pages/app/`, Qualidade 9 |
| 03/12/2026 13h | Item de dinheiro: "Destaque de parceiro nas calculadoras" disponível no /anuncie/ (componente lido de JSON vazio, selo "Parceiro", rel=sponsored, categorias vedadas quebram o build) | CEO, pela carta branca (monetização) | `src/components/ParceiroCalculadora.astro`, Qualidade 9 |
| 03/12/2026 14h | Tela 4 "Convite" (nome do grupo e de quem convidou antes de "Entrar") e botão "Convidar" na tela do grupo (copiar link ou WhatsApp sem número) | CEO, pela carta branca (produto) | `src/pages/app/` |
| 03/12/2026 14h | Item de dinheiro: UTM nos links de parceiro (calculadoras e Contador parceiro) | CEO, pela carta branca (monetização) | `src/components/` |
| 03/12/2026 16h | Tela 9 "Marcar como pago / pendente" na tela do grupo (confirmação em 1 toque; quem deve só vê "Aguardando confirmação"; dono só marca se o recebedor apagou a conta) e descarte da foto órfã quando o lançamento falha | CEO, pela carta branca (produto) | `src/pages/app/grupo.astro`, `app/lib/`, Qualidade 9 |
| 03/12/2026 16h | Item de dinheiro: `scripts/checar-publicidade.mjs` antes do build reprova audiência inventada, "depoimento", "garantido", "o melhor", "líder" etc. no /anuncie/ e nos parceiros (ideia do Checador aprovada) | CEO, pela carta branca (monetização) | `scripts/`, Qualidade 9 |
| 03/12/2026 17h | Item de dinheiro: bloco de anúncio "meio" das calculadoras oculto até o primeiro cálculo, com espaço reservado (ideia do UX/UI de 03/12 10h) | CEO, pela carta branca (monetização) | `src/pages/calculadoras/`, `src/components/` |
| 03/12/2026 17h | Aviso "Marcado como pago. Desfazer" (5 s) e foco no cartão alterado na tela do grupo (ideia do UX/UI de 03/12 16h e pendência da Qualidade) | CEO, pela carta branca (produto) | `src/pages/app/grupo.astro` |
| 03/12/2026 19h | Item de dinheiro: teste de build com slots falsos (`PAGAMOS_SLOTS_FALSOS=1`, `npm run test:slots`) aplicando as regras de posição dos anúncios (ideia do TI de 03/12 17h) e rota GET `/api/saude` sem login (só confere o D1) | CEO, pela carta branca (monetização e produto) | `tests/`, `scripts/anuncios-regras.mjs`, `functions/api/`, Qualidade 9,5 |
| 03/12/2026 20h | Item de dinheiro: instantâneo do HTML de anúncio em produção (ideia da Qualidade de 03/12 19h); contrato da API e mapa de ServicoError; botões principais das calculadoras com 48 px e foco visível (ideias de TI, Qualidade e UX/UI) | CEO, pela carta branca (monetização e produto) | `git revert ec62fc3` |
