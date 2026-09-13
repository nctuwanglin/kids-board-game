import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';

// Isolated acceptance fixture: real production files and SW, never shipped.
export async function startUpdateServer({ dropFirstActivation = false } = {}) {
  const root = resolve('dist');
  let generation = 1;
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!path.startsWith(root + '/')) {
      response.writeHead(403).end();
      return;
    }
    try {
      let body = await readFile(path);
      if (pathname === '/sw.js') {
        // A byte-different worker triggers the real waiting/controlling lifecycle.
        let prefix = `// Acceptance release ${generation}\n`;
        if (generation > 1 && dropFirstActivation) {
          prefix += `let dropped = false;
self.addEventListener('message', event => {
  if (!dropped && event.data?.type === 'SKIP_WAITING') {
    dropped = true;
    event.stopImmediatePropagation();
  }
});\n`;
        }
        body = prefix + body.toString();
      }
      response.writeHead(200, {
        'Content-Type': ({ '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' })[extname(path)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((ready, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', ready);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    release: () => { generation += 1; },
    close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }),
  };
}
