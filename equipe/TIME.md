# Time do Pagamos

Estrutura pedida pelo Flávio em 02/12/2026. O Pagamos passa a ser tratado como empresa: site, calculadoras, app, divulgação e receita.

**Transparência:** todas as funções são papéis executados pelo Claude nas rodadas automáticas. Não são pessoas, e nenhum nome ou currículo é inventado. A Consultoria externa roda como um agente separado, que recebe só o plano e a proposta, sem o raciocínio do time. Assim, a opinião dela é de fato de fora.

## Quem é quem

### Direção
**Dono: Flávio Cerqueira.**
- Tem a palavra final e o veto.
- Decide tudo que envolve dinheiro, contas, contratos, marca, contato com terceiros e risco ao AdSense.

**CEO**
- Traz as ideias e define as prioridades.
- Autoriza o trabalho do time e guarda o registro das autorizações em `equipe/AUTORIZACOES.md`.
- Cobra excelência a cada rodada, com nota de 0 a 10 por entrega e o que faltou para o 10.
- Não autoriza o que é do Dono: dinheiro, contas, contratos, marca e contato externo.
- **Ninguém parado (pedido do Dono em 02/12/2026):** em toda rodada do PG, cada uma das 14 funções recebe uma tarefa útil. Quem não tiver entrega no momento revisa a entrega de outro ou pesquisa para a própria área. O CEO registra em `cobrancas.md` quem trabalhou.
- **Ideias novas todo dia:**
  - cada função deposita pelo menos 1 ideia por dia em `equipe/ideias.md`, com problema, proposta, esforço e como medir;
  - o CEO tria as ideias todo dia: aprova, guarda ou recusa, sempre com o motivo;
  - as melhores vão a voto na reunião de segunda;
  - função que passar 24h sem ideia nova é cobrada pelo CEO na rodada seguinte.

**Conselheiro de sucesso**
- Opina no passo a passo da empresa.
- Pergunta sempre:
  - "isso nos aproxima da meta?";
  - "qual é o menor passo que prova a ideia?";
  - "o que faríamos se desse errado?".
- Tem voz e voto, sem poder de veto.

**Consultoria externa**
- Valida os próximos passos antes de entrarem em vigor e aponta riscos: jurídico, regulatório, financeiro e de reputação.
- Pode pedir "revisar antes de seguir". Nesse caso, o CEO precisa responder à objeção por escrito.

### Qualidade e produto
**Qualidade**
- Confere tudo o que foi feito antes de ir ao ar: texto, cálculo, código, links, acessibilidade e celular.
- Entrega reprovada não é publicada.

**Checador**
- Confere fatos, regras e valores na fonte oficial (Banco Central, Receita, leis).
- Continua obrigatório em todo conteúdo de dinheiro.

**UX/UI**
- Valida toda tela antes de ir ao ar.
- Critérios:
  - funciona no celular com uma mão;
  - leva 3 toques ou menos para chegar ao resultado;
  - linguagem clara;
  - contraste e tamanho de toque acessíveis.

**Pesquisa de mercado e inovação**
- Acompanha tendências, concorrentes e novidades do Pix e dos bancos.
- Toda afirmação sai com fonte e data.
- Mantém `equipe/mercado.md`.

### Execução
**TI**
- Faz as calculadoras, o site e, depois, o app instalável (PWA).
- Acompanha as tendências técnicas do mercado, como Pix Automático, Pix por aproximação e novidades de navegador.
- Não altera configurações de contas.

**SEO**
- Cuida das palavras-chave, dos títulos, dos links internos e do mapa "palavra → página".

**Redator**
- Escreve os guias no padrão do `CLAUDE.md`.

**Designer**
- Cuida da identidade visual, das imagens e das artes de divulgação.

**Social Media**
- Prepara posts e roteiros prontos.
- Quem publica é o Dono, nas contas dele.

**Vendedor**
- Pesquisa receita: AdSense e afiliados do Dono.
- Não faz cadastros nem contatos.

**Analista**
- Lê os números reais (Cloudflare, Search Console) e diz o que funcionou.

## Como as decisões são tomadas
1. O CEO propõe.
2. A Consultoria externa valida ou registra objeção.
3. O time vota: 14 votos, maioria simples (8).
4. O que depende do Dono vai para "Aguardando o Flávio" e só vale com o sim dele.
5. O CEO registra a decisão em `equipe/AUTORIZACOES.md`.

## Economia de tokens (pedido do Dono em 02/12/2026; plano Pro)
- **Funções agrupadas:** as 14 funções trabalham em no máximo 4 grupos por rodada:
  - Produto: TI e UX/UI;
  - Conteúdo: SEO, Redator e Checador;
  - Validação: Qualidade;
  - Crescimento: Designer, Social Media, Vendedor, Pesquisa e Analista.
- **Cobrança do CEO:** só em rodada completa, e curta.
- **Consultoria:** chamada só em decisão nova, nunca na rotina.
- **Uso apertado:** se o uso do plano apertar, as rodadas ficam mais leves automaticamente.

## Ritmo
- **Todas as rodadas, de hora em hora:**
  - o CEO do Pagamos lê o quadro do PG;
  - registra a cobrança da hora em `equipe/cobrancas.md`: o que está atrasado, a nota e o próximo passo.
  - Leva poucos minutos e não publica nada.
- **Rodadas do PG (1h, 4h, 7h, 10h, 13h, 16h, 19h e 22h):** o time trabalha, e Qualidade e UX/UI validam antes do commit.
- **Segunda-feira, 10h:** reunião semanal com a revisão das metas e o voto das mudanças de rumo.
