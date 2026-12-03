# Kit de venda: Contador parceiro (Pagamos)

Uso interno. Responsável: Vendedor (rodada 03/12/2026, 08h). O time não envia nada, não contata ninguém e não faz cadastro: quem envia é o Flávio, pelo próprio WhatsApp e e-mail.

**Atenção:** as páginas citadas abaixo (`/mei/mei-precisa-de-contador/`, `/calculadoras/das-atrasado/` e `/anuncie/`) estão só em commit local. Só envie a mensagem **depois** que o Flávio der o comando de subir o PG e os links responderem.

A seção 6 é interna (preço). Não copiar para mensagens nem para o site.

## 0. O que o contador recebe (conferido no código em 03/12/2026)

Fontes: `src/components/ContadorParceiro.astro`, `src/data/parceiros-contador.json`, `src/pages/anuncie.astro`.

- Um bloco "Contador parceiro" no fim do guia "MEI precisa de contador?" (`/mei/mei-precisa-de-contador/`).
- O bloco mostra o selo "Parceiro", o nome do escritório, uma descrição curta e o link para o site dele.
- Abaixo de cada parceiro aparece fixo: "Link de parceiro. Pergunte o preço e as condições antes de contratar."
- O link sai com `rel="sponsored noopener"`. Obrigatório, não negociável.
- O bloco só aparece com o item ativo, link `https://` e dentro do prazo (campo `ate`, formato AAAA-MM-DD). Passou da data, sai sozinho no próximo build.
- **Não há formulário nem captura de contato do leitor.** O Pagamos nunca pede dados do leitor; o leitor só clica no link do escritório.
- O texto do guia não muda por causa do parceiro: continua baseado na fonte oficial (LC 123, LC 238/2026, Portal do Empreendedor).
- "Destaque de parceiro nas calculadoras" está em /anuncie/ como **formato em preparação**. Não vender como pronto.
- Audiência: o site é novo. Não citar número de visitas até haver dado real do Web Analytics.

## 1. Quem procurar (o Flávio monta a lista)

- Escritórios de contabilidade que **já anunciam publicamente** atendimento a MEI (site próprio com `https://`, CRC visível no site).
- Usar só dados públicos do próprio escritório: nome, site, telefone ou e-mail comercial publicado por ele.
- Conferir o registro no CRC do estado antes de aceitar (consulta pública no site do CRC). Sem CRC ativo, não entra.
- Não procurar nem aceitar: despachante, "limpa nome", crédito, parcelamento de dívida, "regularização garantida" (lista de /anuncie/).

Modelo vazio da lista (preencher fora do repositório, ou aqui só com dados públicos):

| Escritório | Cidade/UF | Site (https) | CRC conferido? | Contato publicado | Enviado em | Resposta |
|---|---|---|---|---|---|---|
| | | | | | | |

## 2. Mensagens base

### WhatsApp (até 6 linhas)

> Olá! Aqui é o Flávio Cerqueira, do Pagamos (pagamos.com.br), site com guias e calculadoras de contas, impostos e MEI.
> Temos o guia "MEI precisa de contador?": [link]. No fim dele há um espaço "Contador parceiro" para um escritório que atende MEI.
> Seria o nome do escritório, uma descrição curta aprovada por você e o link para o seu site, sempre marcado como "Parceiro".
> O site é novo, então mostro os números reais assim que tiver. Valores sob consulta: posso te explicar?

### E-mail

**Assunto:** Espaço "Contador parceiro" no guia de MEI do Pagamos

> Olá, [nome do escritório],
>
> Sou o Flávio Cerqueira, responsável pelo Pagamos (pagamos.com.br), site com guias e calculadoras gratuitas sobre contas da casa, impostos e MEI.
>
> No guia "MEI precisa de contador?" ([link]) há um espaço chamado "Contador parceiro". Ele mostra o nome do escritório, uma descrição curta e o link para o site de vocês. O bloco é sempre marcado como "Parceiro", e o guia continua com o mesmo texto, baseado em fonte oficial.
>
> Alguns cuidados que mantemos: o bloco não coleta dados de quem lê (o interessado clica no link e fala direto com vocês), não aceitamos anúncio de crédito, parcelamento ou "limpa nome" e exigimos CRC ativo.
>
> O site é novo, e por isso não vou prometer número de visitas: compartilho os dados reais assim que tiver. Os valores são sob consulta. Detalhes em [link de /anuncie/].
>
> Se fizer sentido, me responda com o melhor horário para conversarmos.
>
> Flávio Cerqueira
> Pagamos

## 3. Três perguntas para a conversa

1. Hoje vocês atendem quantos MEI e querem crescer em qual cidade ou atendimento (online ou presencial)? (Serve para escrever a descrição certa.)
2. O que um MEI precisa saber antes de falar com vocês? (Vira a descrição de uma linha, sem promessa.)
3. Qual página do site de vocês deve receber o clique? (Precisa ser `https://` e falar de MEI.)

## 4. Objeções e respostas honestas

| Objeção | Resposta |
|---|---|
| "Quantas visitas o site tem?" | "O site é novo. Prefiro não chutar: te mando o número real do painel assim que tiver, e você decide com dado na mão." |
| "Vocês mandam os contatos dos leitores?" | "Não. O bloco de parceiro não tem formulário nem pede contato: o leitor clica no seu link e fala direto com você." |
| "Posso escrever que sou o melhor contador para MEI?" | "Não. A descrição é curta e objetiva, sem superlativo nem promessa de resultado. Ex.: 'Atende MEI de todo o Brasil, online.'" |
| "O guia vai falar bem do meu escritório?" | "Não. O texto do guia é independente e segue a lei. O destaque é um bloco à parte, marcado como Parceiro." |
| "E se eu quiser sair?" | "O destaque tem data de término. Passou da data, sai sozinho." |

## 5. Como ativar (TI, depois do aceite e do pagamento combinados pelo Flávio)

Acrescentar um item em `src/data/parceiros-contador.json`:

```json
{ "nome": "Nome do escritório", "descricao": "Uma linha aprovada pelo parceiro, sem superlativo.", "url": "https://site-do-escritorio", "ativo": true, "ate": "AAAA-MM-DD" }
```

Antes do commit: Checador confere CRC, link `https://` e descrição sem promessa; rodar `npm run build`.

## 6. Preço (interno, decisão do Flávio)

Sugestão do CEO para o Flávio decidir, nunca publicada como preço final: começar com um valor mensal baixo e prazo curto (1 a 3 meses), porque o site ainda não tem audiência medida, e reajustar quando houver dado real do Web Analytics. O valor fica "sob consulta" em /anuncie/.
