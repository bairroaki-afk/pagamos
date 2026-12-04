// Worker com Cron Trigger diário: apaga fotos de cupom com mais de 12 meses (Política de Privacidade).
// Este arquivo NÃO é empacotado pelo build do site (Astro só lê src/). Quem cria o Worker na Cloudflare é o Flávio
// (passo a passo em equipe/app/modelo-de-dados.md). Sem rota pública: qualquer requisição HTTP recebe 404.
// Log só de contagens: nunca chave de foto, nome, e-mail nem outro dado pessoal.
import { apagarFotosVencidas } from '../lib/servico.js';

export default {
  /** Disparado pelo Cron Trigger. `event.scheduledTime` é o horário agendado (ms desde 1970). */
  async scheduled(event, env, ctx) {
    const agora = new Date(event.scheduledTime).toISOString();
    try {
      const { zeradas, falhas } = await apagarFotosVencidas(env.DB, { bucket: env.FOTOS, agora });
      console.log(`fotos vencidas: zeradas=${zeradas.length} falhas=${falhas}`);
    } catch {
      // Não repete a mensagem do erro: pode conter detalhe do banco. O Cloudflare registra a falha do disparo.
      console.error('fotos vencidas: a rotina falhou (ver status do disparo no painel).');
      throw new Error('rotina de fotos vencidas falhou');
    }
  },

  /** Sem rota pública, de propósito. */
  async fetch() {
    return new Response('Não encontrado', { status: 404 });
  },
};
