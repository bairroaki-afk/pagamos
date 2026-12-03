# Vendas: blocos de anúncio e links nas calculadoras

Responsável: Vendedor. Data: 02/12/2026. Sem promessa de receita: nenhum valor de ganho é estimado aqui.

## Estado atual (verificado no repositório)
- O componente `src/components/Anuncio.astro` aceita três posições: `topo`, `meio` e `fim`.
- Em `src/config.ts`, o `adsenseClient` está preenchido, mas os três `adsenseSlots` estão vazios. Enquanto os slots não forem criados no painel do AdSense, nenhum bloco aparece no site.
- As calculadoras ainda não existem no código (não há `src/pages/calculadoras/`). Esta é uma proposta de posição para quando forem criadas.

## Posição dos blocos

Regra: o bloco não pode ficar entre o campo de entrada e o botão de cálculo, nem empurrar o resultado para fora da tela no celular.

### `/calculadoras/racha-conta/` (dividir conta igual ou por item)
| Posição | Usar? | Motivo |
|---|---|---|
| Topo (antes do formulário) | Não | A pessoa chega para dividir a conta. Um bloco no topo empurra o formulário para baixo no celular e atrapalha o uso. |
| Meio (abaixo do resultado) | Sim | Depois do resultado, a pessoa já tem a informação que veio buscar, então o bloco não interfere. |
| Fim (rodapé, antes do texto de apoio) | Sim | Quem lê o texto explicativo tem tempo de ver o bloco. |

### `/calculadoras/desconto-multa/` (desconto de 20% ou 40% na multa)
| Posição | Usar? | Motivo |
|---|---|---|
| Topo (antes do formulário) | Não | Mesmo motivo. A multa é um cálculo de uso rápido. |
| Meio (abaixo do resultado) | Sim | Após o valor com desconto, sem tocar no botão de calcular. |
| Fim (rodapé) | Sim | Com o texto explicativo sobre os dois descontos do CTB, art. 284. |

Observação para o Checador: a calculadora de multa trata de dinheiro público e do CTB. Os textos de apoio precisam seguir a fonte oficial já usada no guia (Planalto e Senatran), e o bloco de anúncio não pode ser colocado perto de mensagens de alerta.

## Guias existentes que devem linkar para cada calculadora

Guias encontrados em `content/`:
- `content/detran/multa-de-transito-com-desconto.mdx` (URL `/detran/multa-de-transito-com-desconto/`)
- `content/contas/como-pagar-boleto-com-pix.mdx` (URL `/contas/como-pagar-boleto-com-pix/`)
- `content/ipva/como-pagar-ipva.mdx` e `content/mei/como-pagar-das-mei.mdx` (sem relação com as calculadoras)

Propostas (a aplicar pelo time de SEO e Redator, sem alterar código aqui):

| Calculadora | Guia que deve linkar | Trecho sugerido | Prioridade |
|---|---|---|---|
| `/calculadoras/desconto-multa/` | `/detran/multa-de-transito-com-desconto/` | "Calcule o valor da sua multa com 20% ou 40% de desconto" | Alta: tema direto |
| `/calculadoras/racha-conta/` | `/contas/como-pagar-boleto-com-pix/` | "Quer dividir a conta antes de pagar? Use a calculadora racha-conta" | Baixa: o tema é próximo, mas o guia é de boleto |
| `/calculadoras/desconto-multa/` | `/detran/` (página do tema) | "Veja todos os guias de multas e licenciamento" | Média |

Não há guia sobre divisão de conta entre amigos. Para o racha-conta, o link de entrada é a página de guias (`/guias/`), e isso precisa de decisão do SEO.

## Pendências
1. Criar os slots no painel do AdSense (Dono) antes de definir `adsenseSlots` no `src/config.ts` (TI).
2. Decidir se o racha-conta entra em `/guias/` ou só na home (SEO).
3. Não clicar nos próprios anúncios nem pedir cliques (regra do AdSense).
