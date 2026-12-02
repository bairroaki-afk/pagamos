# pagamos.com.br

Portal estático de guias para pagar contas, impostos e taxas no Brasil. Monetizado com Google AdSense (mesma conta do Brasil Viagem).
Faz parte da mesma equipe do Brasil Viagem (`C:\Users\HOME\Documents\CLAUDINHO\equipe\`). O tempo do time é dividido entre os três sites (ver `equipe/REGRAS.md` do Brasil Viagem).

## Stack
- Astro 5 (saída estática), Tailwind CSS 4 e Pagefind, com layout mobile-first.
- Hospedagem: Cloudflare Pages ligado ao GitHub `bairroaki-afk/pagamos` (branch `main`).
  - Build: `npm run build`, com saída em `dist`.
  - O build roda a auditoria de SEO e precisa terminar com "0 problema(s)".
- DNS na Cloudflare (nameservers carol/rob.ns.cloudflare.com, definidos no Registro.br em 02/12/2026).

## Estrutura
- **Artigos:** `content/[tema]/[slug].mdx`, com schema em `src/content.config.ts`.
  - Temas válidos: ipva, iptu, detran, mei, receita, contas.
  - `uf` é opcional: use quando o guia vale para um estado só (ex.: IPVA SP 2027).
- **Rotas:**
  - `/[tema]/`
  - `/[tema]/[slug]/`
  - `/estado/[uf]/`
  - `/guias/`
- **Configuração:** `src/config.ts`.

## Padrão dos artigos (assunto de dinheiro: YMYL, regras mais rígidas que no Brasil Viagem)
- **Tamanho e tom:** mínimo de 1.200 palavras, em português do Brasil, com tom prático e direto.
- **Primeiro parágrafo:** responde a pergunta do título. Diz como pagar, onde e até quando.
- **Estrutura:**
  - pelo menos uma tabela;
  - listas de passo a passo;
  - alerta de golpe (`<Dica tipo="alerta">`) sempre que houver risco.
- **`fontes` no frontmatter (obrigatório):** só fontes oficiais:
  - leis no Planalto;
  - Receita Federal;
  - Senatran/Detran;
  - Sefaz;
  - prefeituras;
  - Banco Central.
- **Números:** cada número (prazo, valor, alíquota, percentual) precisa estar na fonte oficial. Sem fonte, não publica. Escreva "confira no site oficial".
- **Ano de referência:** valores que mudam todo ano (salário mínimo, calendário do IPVA) indicam o ano de referência.
- **FAQ:** 4 ou mais perguntas no `faq` do frontmatter. O layout renderiza o FAQ, então não repita no corpo.
- **Proibido:**
  - "descubra", "em resumo", "neste artigo" e clichês do tipo;
  - prometer desconto ou "limpar nome";
  - indicar despachante ou empresa paga;
  - pedir dados do leitor.
- **Checagem:** o Checador confere todo artigo antes de publicar e registra em `equipe/checagem.md`.

## Git
- Use `C:\Program Files\Git\cmd\git.exe` com `GIT_TERMINAL_PROMPT=0`.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
