import type { APIRoute } from 'astro';
import { SITE } from '../config';

// ads.txt exigido pelo AdSense. Gerado a partir do adsenseClient em src/config.ts.
export const GET: APIRoute = () => {
  const pub = SITE.adsenseClient.replace(/^ca-/, '');
  const corpo = pub ? `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n` : '# Preencha adsenseClient em src/config.ts\n';
  return new Response(corpo, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
