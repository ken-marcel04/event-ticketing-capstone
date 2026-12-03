import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolvePublicPath } from './publicPath.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function send(res, status, body, type) {
  const payload = Buffer.from(body);
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': payload.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

async function handler(req, res) {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, {
        Allow: 'GET, HEAD',
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end(req.method === 'HEAD' ? undefined : 'Method not allowed');
      return;
    }
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const filePath = resolvePublicPath(root, url.pathname);
    if (!filePath) {
      send(res, 404, 'Not found', 'text/plain; charset=utf-8');
      return;
    }
    let info;
    try {
      info = await stat(filePath);
    } catch {
      send(res, 404, 'Not found', 'text/plain; charset=utf-8');
      return;
    }
    if (!info.isFile()) {
      send(res, 404, 'Not found', 'text/plain; charset=utf-8');
      return;
    }
    const body = await readFile(filePath);
    const type = TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': body.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') res.end();
    else res.end(body);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) send(res, 500, 'Server error', 'text/plain; charset=utf-8');
    else res.end();
  }
}

export function startServer(port = 0) {
  const server = createServer((req, res) => {
    handler(req, res);
  });
  server.listen(port);
  return server;
}

function launchedDirectly() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(entry).href;
}

if (launchedDirectly()) {
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error('PORT must be a whole number from 0 to 65535');
    process.exit(1);
  }
  const server = startServer(port);
  server.on('listening', () => {
    console.log(`Website at http://localhost:${server.address().port}`);
  });
  server.on('error', (error) => {
    console.error(error.message);
    process.exit(1);
  });
}
