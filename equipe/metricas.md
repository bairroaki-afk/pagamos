# Métricas do Analista (Pagamos)

Data: 02/12/2026. Não há dados reais ainda. Nenhum número é previsão. Todas as metas ficam em aberto até a primeira medição.

## 1. Retenção do app (reunião 02, seção 3)

As cinco métricas da seção 3 da reunião 02 (`equipe/reunioes/2026-12-02-reuniao-02.md`), com definição operacional para o app, ainda não construído.

| Métrica | Definição | Fonte do dado | Quando medir |
|---|---|---|---|
| % de grupos com 2ª despesa em 7 dias | Grupos que lançam uma segunda despesa até 7 dias depois da primeira, sobre o total de grupos criados | Banco do app (D1, tabela de despesas) | Semana a semana, a partir da v1 (teste fechado, até 13/12) |
| % de usuários que voltam em 7 e em 30 dias | Usuários com pelo menos uma sessão entre o dia 7 e o dia 30 após o primeiro uso, sobre o total de novos usuários | Banco do app (sessões) | Coorte mensal, revisão em 31/01 |
| Convites por grupo | Número de convites enviados dividido pelo número de grupos | Banco do app (convites) | Por grupo, mediana e média |
| % de convidados que criam conta | Convidados que criam conta sobre o total de convidados que abriram o link | Banco do app (convites e cadastros) | Por convite, semanal |
| Grupos fixos ativos no mês | Grupos com despesa em três meses seguidos, ou com acerto do mês feito | Banco do app | Mensal |

Regras:
- Medição só dentro do app, sem rastreador de terceiros. Nenhuma métrica usa dado de pessoa além do necessário.
- Antes de qualquer conclusão, o mínimo de grupos a definir pela Consultoria (tamanho de amostra). Sem isso, a métrica é só registro.

## 2. Calculadoras (racha-conta e desconto-multa)

Sem rastreador de terceiros. Ferramenta proposta: Cloudflare Web Analytics, que é um painel de visitas da própria Cloudflare (já usada pelo Pagamos).

O que dá para medir com ele:
- visitas por página, incluindo `/calculadoras/racha-conta/` e `/calculadoras/desconto-multa/`;
- origem do tráfego (busca, redes, link direto) quando o painel mostrar essa visão.

O que não dá para medir com ele:
- cliques em botões dentro da calculadora (exigiria evento customizado: decidir com TI e Consultoria antes);
- quem voltou (não há identificação de pessoa).

Pendências:
- Dono: ativar o Cloudflare Web Analytics no painel da Cloudflare do Pagamos (a ativação depende de conta do Dono).
- TI: confirmar se o painel já mede as duas URLs depois do push.

## 3. Leitura para o time
- Até haver dados reais, nenhuma meta de números é fixada. A primeira revisão de métricas é em 31/01/2027, como definido na reunião 02.
- Se o teste fechado não mostrar grupos com segunda despesa, a métrica de retenção sinaliza para o Conselheiro antes de qualquer divulgação pública.
