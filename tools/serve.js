// @ts-check
// 手元での確認とテスト用のサーバー。GitHub Pages と同じ /jumoku-karte/ の下で配信し、
// 「/」始まりのパスの書き間違いに気づけるようにする。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = '/jumoku-karte/';
/** @type {Record<string, string>} */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
export const ROOT = fileURLToPath(new URL('..', import.meta.url));

/**
 * @param {{ root?: string, port?: number }} [options] port 0 は空いている番号を使う
 * @returns {Promise<{ url: string, close: () => Promise<void> }>}
 */
export async function serve({ root = ROOT, port = 0 } = {}) {
  const base = resolve(root);
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
      if (!path.startsWith(BASE)) throw new Error('対象外');
      const file = join(base, path.slice(BASE.length) || 'index.html');
      if (!file.startsWith(base + sep)) throw new Error('対象外');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    }
  });
  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => done(undefined));
  });
  const address = /** @type {import('node:net').AddressInfo} */ (server.address());
  return {
    url: `http://localhost:${address.port}${BASE}`,
    close: () => new Promise((done) => {
      server.close(() => done());
      server.closeAllConnections();
    }),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log((await serve({ port: 8080 })).url);
}
