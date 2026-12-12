import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { handleSalesRecap } from './local-ai.mjs';

const types = {
  '/': 'text/html; charset=utf-8',
  '/style.css': 'text/css',
  '/app.mjs': 'text/javascript',
  '/pos.mjs': 'text/javascript',
  '/menu.json': 'application/json',
  '/manifest.webmanifest': 'application/manifest+json',
  '/icons/app-192.png': 'image/png',
  '/icons/app-512.png': 'image/png',
  '/sw.js': 'text/javascript'
};
const port = Number(process.env.EROMART_PORT || 4173);
createServer(async (req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/api/sales-recap') return handleSalesRecap(req, res);
  if (!Object.hasOwn(types, path)) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const content = await readFile(new URL('./app' + (path === '/' ? '/index.html' : path), import.meta.url));
    res.writeHead(200, { 'Content-Type': types[path], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }).end(content);
  } catch {
    res.writeHead(500).end('Could not read the application file');
  }
}).listen(port, '127.0.0.1', function () {
  console.log('Eromart POS · http://127.0.0.1:' + this.address().port);
});
