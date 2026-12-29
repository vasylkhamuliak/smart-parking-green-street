import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';

const routes = new Map([
  ['/', 'index.html'],
  ['/map.js', 'map.js'],
]);
for (const name of ['geometry', 'model', 'validate', 'import-draft', 'edit', 'index']) {
  routes.set('/' + name + '.ts', '../packages/yard/src/' + name + '.ts');
}
for (const name of ['irregular', 'obstacles', 'rectangle']) {
  routes.set('/' + name + '.json', '../packages/yard/fixtures/valid/' + name + '.json');
}

createServer(async (req, res) => {
  const file = routes.get(req.url);
  if (!file || req.method !== 'GET') return res.writeHead(404).end();
  try {
    const raw = await readFile(new URL(file, import.meta.url), 'utf8');
    const body = file.endsWith('.ts') ? stripTypeScriptTypes(raw) : raw;
    const type = file.endsWith('.json') ? 'application/json' : file.endsWith('.html') ? 'text/html' : 'text/javascript';
    res
      .writeHead(200, {
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      })
      .end(body);
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
}).listen(Number(process.env.PORT || 3081), process.env.HOST || '127.0.0.1');
