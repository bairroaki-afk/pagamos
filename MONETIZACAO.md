# Plano de monetização: pagamos.com.br

Versão 1, de 02/12/2026. Responsáveis: Vendedor (pesquisa), Gestor (aprova) e Flávio (contas, cadastros e dinheiro).

## Por que este tema dá dinheiro
- **Busca que se repete todo ano:**
  - IPVA (janeiro a abril);
  - IPTU (fevereiro a março);
  - licenciamento (o ano todo, por placa);
  - declaração do MEI (até maio);
  - Imposto de Renda (março a maio).
- **Busca local:** cada estado e cada cidade grande gera páginas próprias ("IPVA SP 2027", "IPTU Recife 2027", "2ª via conta de luz Enel"). É o mesmo modelo de escala do Brasil Viagem.
- **Anúncios de finanças:** costumam pagar mais por clique do que os de turismo (bancos, cartões, seguros, crédito). Não há número real até o site ter tráfego, por isso nada de promessa de receita.

## Fontes de receita, em ordem

### 1. Google AdSense (principal, a partir do 1º mês)
- **Conta:** a mesma do Brasil Viagem (`ca-pub-3241057099489363`), com ads.txt já gerado no build.
- **Passo do Flávio:** adicionar o site em AdSense → Sites → "Adicionar site" → pagamos.com.br e pedir a revisão quando o site tiver de 15 a 20 guias.
- **Formato:** anúncios automáticos no começo. Depois, blocos fixos no topo, no meio e no fim do artigo (o código já está pronto em `src/components/Anuncio.astro`, faltam só os IDs dos blocos).
- **Cuidado:** o Google é rigoroso com páginas sobre dinheiro (YMYL). Por isso:
  - fontes oficiais em cada guia;
  - data de atualização visível;
  - autor identificado;
  - política editorial publicada.

### 2. Afiliados próprios (a partir do 2º mês, só com links do Flávio)
Só programas em que o dinheiro vai para o Flávio. O Vendedor pesquisa em `equipe/oportunidades.md` do Brasil Viagem, na seção "Pagamos":
- **Contas digitais e cartões:** programas de indicação de bancos digitais. Encaixam nos guias de Pix e boletos.
- **Seguro auto:** comparadores com programa de afiliados. Encaixam nos guias de IPVA e licenciamento.
- **Contabilidade online para MEI e ME:** programas de parceria. Encaixam nos guias de MEI, DAS e migração para ME.
- **Consulta de crédito e score:** só se o programa for oficial e transparente.
- **Regra:** nunca indicar despachante, "limpa nome" ou empresa de parcelamento de multas com juros altos. Esse tipo de indicação causa risco de reputação e de AdSense.

### 3. Produto digital próprio (a partir do 4º mês, se houver tráfego)
- Planilha "Calendário de contas do ano" (IPVA, IPTU, licenciamento, DAS e IR), grátis em troca do e-mail ou por um valor baixo.
- Lista de e-mail com lembretes de vencimento, mandada por ferramenta escolhida pelo Flávio.

### 4. Ferramentas (aumentam acesso e tempo na página, então mais anúncio)
São calculadoras que rodam só no navegador, sem guardar dados:
- desconto da multa (20% e 40%);
- IPVA estimado (valor venal × alíquota);
- atraso do DAS MEI (multa de 0,33% ao dia, limitada a 20%);
- juros de boleto atrasado.

## Plano de conteúdo (ordem do Redator)
1. **Guias nacionais, como base:**
   - DAS MEI;
   - multas com desconto;
   - boleto com Pix;
   - IPVA geral;
   - licenciamento;
   - IPTU geral;
   - DARF;
   - DASN-SIMEI;
   - 2ª via de boleto;
   - restituição do IR.
2. **Calendário 2027 por estado**, assim que cada Sefaz publicar o oficial:
   - IPVA SP, MG, RJ, PR, RS, SC, BA, GO, PE e CE;
   - licenciamento 2027 por estado.
3. **IPTU 2027 das 20 maiores capitais**, quando cada prefeitura publicar.
4. **Contas de consumo:** 2ª via de luz e água pelas principais concessionárias de cada estado.

**Meta da 1ª fase:** 20 guias antes de pedir o AdSense. Depois, de 2 a 3 guias por dia, dentro do limite de rodada do time.

## Métricas que o Analista acompanha
- Search Console: impressões, cliques e CTR por página (assim que o Flávio adicionar a propriedade).
- Páginas por sessão e tempo na página (GA4, quando a propriedade for criada).
- Receita por mil visitas (RPM) no AdSense, depois da aprovação.

## O que depende do Flávio
1. Search Console: adicionar a propriedade de domínio pagamos.com.br. A verificação é por DNS na Cloudflare, e o TI prepara o registro.
2. AdSense: adicionar o site quando houver 20 guias. O time avisa.
3. GA4: criar a propriedade, se quiser números de visita.
4. E-mail contato@pagamos.com.br: o roteamento depende do mesmo ajuste de DNS (MX nulo) feito no Brasil Viagem.
5. Cadastros de afiliado: só com os links e IDs próprios do Flávio.
