// Avisa Bing/Copilot/ChatGPT Search, Yandex e outros (protocolo IndexNow) sobre URLs novas ou alteradas.
// Uso: node scripts/indexnow.mjs            -> envia todas as URLs do dist/sitemap.xml
//      node scripts/indexnow.mjs URL1 URL2   -> envia só essas
import { readFileSync, readdirSync } from 'node:fs';

const HOST = 'pagamos.com.br';
const chave = readdirSync(new URL('../public/', import.meta.url)).find((f) => /^[0-9a-f]{16,128}\.txt$/.test(f))?.replace('.txt', '');
if (!chave) throw new Error('Arquivo de chave IndexNow não encontrado em public/');

let urls = process.argv.slice(2);
if (urls.length === 0) {
  const xml = readFileSync(new URL('../dist/sitemap.xml', import.meta.url), 'utf8');
  urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

const r = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: chave, keyLocation: `https://${HOST}/${chave}.txt`, urlList: urls.slice(0, 10000) }),
});
console.log(`IndexNow: HTTP ${r.status} para ${urls.length} URLs`);
