import type { APIRoute } from 'astro';
import { SITE } from '../config';
import { todosGuias, urlDe } from '../lib/guias';

export const GET: APIRoute = async () => {
  const guias = await todosGuias();
  const hoje = new Date().toISOString().slice(0, 10);
  const urls: { loc: string; lastmod: string }[] = [];
  const add = (path: string, d?: Date) => urls.push({ loc: SITE.url + path, lastmod: d ? d.toISOString().slice(0, 10) : hoje });

  add('/');
  add('/guias/');
  for (const p of ['/calculadoras/', '/calculadoras/racha-conta/', '/calculadoras/amigo-secreto/', '/calculadoras/vaquinha-presente/', '/calculadoras/dividir-aluguel/', '/calculadoras/dividir-combustivel-viagem/', '/calculadoras/acerto-de-contas/', '/calculadoras/desconto-multa/', '/calculadoras/das-atrasado/', '/calculadoras/ipva-a-vista-ou-parcelado/']) add(p);
  for (const p of ['/sobre/', '/politica-editorial/', '/contato/', '/anuncie/', '/politica-de-privacidade/', '/termos-de-uso/']) add(p);

  const vistos = new Set<string>();
  for (const g of guias) {
    const d = g.data.atualizadoEm ?? g.data.publicadoEm;
    add(urlDe(g), d);
    for (const p of [`/${g.data.tema}/`, ...(g.data.uf ? [`/estado/${g.data.uf}/`] : [])]) {
      if (!vistos.has(p)) { vistos.add(p); add(p, d); }
    }
  }

  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n') +
    '\n</urlset>\n';
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
