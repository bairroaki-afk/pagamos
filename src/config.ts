// Configuração central do site.
export const SITE = {
  name: 'Pagamos',
  url: 'https://pagamos.com.br',
  description:
    'Guias práticos para pagar contas, impostos e taxas no Brasil: IPVA, IPTU, multas, DAS do MEI, boletos e Pix, com prazos e fontes oficiais.',
  locale: 'pt_BR',
  lang: 'pt-BR',
  email: 'contato@pagamos.com.br',
  // Mesma conta do AdSense do Brasil Viagem. O site precisa ser adicionado e aprovado no painel do AdSense.
  adsenseClient: 'ca-pub-3241057099489363',
  adsenseSlots: { topo: '', meio: '', fim: '' } as Record<'topo' | 'meio' | 'fim', string>,
  googleVerificacao: '',
  bingVerificacao: '',
  gaId: 'GTM-MFSZNJTW', // Tag do Google da propriedade GA4 "pagamos.com.br" (criada em 06/12/2026); só carrega com consentimento
};

// Autor/editor responsável (E-E-A-T)
export const AUTOR = {
  nome: 'Flávio Cerqueira',
};

export const ESTADOS: Record<string, string> = {
  ac: 'Acre', al: 'Alagoas', ap: 'Amapá', am: 'Amazonas', ba: 'Bahia', ce: 'Ceará',
  df: 'Distrito Federal', es: 'Espírito Santo', go: 'Goiás', ma: 'Maranhão',
  mt: 'Mato Grosso', ms: 'Mato Grosso do Sul', mg: 'Minas Gerais', pa: 'Pará',
  pb: 'Paraíba', pr: 'Paraná', pe: 'Pernambuco', pi: 'Piauí', rj: 'Rio de Janeiro',
  rn: 'Rio Grande do Norte', rs: 'Rio Grande do Sul', ro: 'Rondônia', rr: 'Roraima',
  sc: 'Santa Catarina', sp: 'São Paulo', se: 'Sergipe', to: 'Tocantins',
};

// Temas do site (1º nível da URL: /ipva/, /mei/ ...)
export const TEMAS: Record<string, { nome: string; icone: string; resumo: string }> = {
  ipva: { nome: 'IPVA', icone: '🚗', resumo: 'Como pagar, calendário por placa, desconto e parcelamento.' },
  iptu: { nome: 'IPTU', icone: '🏠', resumo: '2ª via, cota única, parcelas e isenções por cidade.' },
  detran: { nome: 'Licenciamento e multas', icone: '🚦', resumo: 'Licenciamento anual, multas com desconto e débitos do veículo.' },
  mei: { nome: 'MEI', icone: '💼', resumo: 'DAS mensal, declaração anual, atrasos e parcelamento.' },
  receita: { nome: 'Receita Federal', icone: '🧾', resumo: 'DARF, Imposto de Renda, restituição e dívidas federais.' },
  contas: { nome: 'Contas e boletos', icone: '💡', resumo: 'Boletos, Pix, contas de luz e água, 2ª via e golpes.' },
};

export const MENU = [
  { nome: 'IPVA', href: '/ipva/' },
  { nome: 'IPTU', href: '/iptu/' },
  { nome: 'Multas', href: '/detran/' },
  { nome: 'MEI', href: '/mei/' },
  { nome: 'Boletos e Pix', href: '/contas/' },
  { nome: 'Todos os guias', href: '/guias/' },
];
