import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRouter } from './router.js';
import { DomainError } from '../domain/errors.js';
import { applySecurityHeaders } from './securityHeaders.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const DOMAIN_ERROR_STATUS = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  PAYMENT_DECLINED: 402,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID_TRANSITION: 409,
  INVALID_STATE: 409,
  SOLD_OUT: 409,
  NOT_SOLD_OUT: 409,
  EMAIL_TAKEN: 409,
  EVENT_STARTED: 409,
  BOOKING_EXPIRED: 409,
  ALREADY_ON_WAITLIST: 409,
  INVALID_TICKET: 400,
  WRONG_EVENT: 409,
  ALREADY_CHECKED_IN: 409,
  RATE_LIMITED: 429,
  OFFER_EXPIRED: 409,
};

export function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

export function sendError(res, statusCode, code, message) {
  sendJson(res, statusCode, {
    error: { code, message },
  });
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (raw === '') return {};

  try {
    return JSON.parse(raw);
  } catch {
    throw new DomainError('VALIDATION', 'Request body must be valid JSON');
  }
}

async function serveStaticFile(res, publicDir, pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendError(res, 400, 'VALIDATION', 'Invalid URL path');
    return;
  }

  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const resolvedRoot = path.resolve(publicDir);
  const fullPath = path.resolve(resolvedRoot, relativePath);

  // Prevent path traversal outside publicDir
  if (fullPath !== resolvedRoot && !fullPath.startsWith(resolvedRoot + path.sep)) {
    sendError(res, 403, 'FORBIDDEN', 'Access denied');
    return;
  }

  try {
    const stat = await fs.stat(fullPath);
    if (!stat.isFile()) {
      sendError(res, 404, 'NOT_FOUND', 'File not found');
      return;
    }

    const data = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': data.length,
    });
    res.end(data);
  } catch {
    sendError(res, 404, 'NOT_FOUND', 'File not found');
  }
}

export function createApp({ publicDir, registerRoutes } = {}) {
  const router = createRouter();

  router.get('/health', async (_req, res) => {
    sendJson(res, 200, { status: 'ok' });
  });

  if (typeof registerRoutes === 'function') {
    registerRoutes(router);
  }

  const server = http.createServer(async (req, res) => {
    applySecurityHeaders(res);
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname;
      const method = (req.method || 'GET').toUpperCase();

      // Parse JSON body for write requests before routing
      let body = undefined;
      if (['POST', 'PUT', 'PATCH'].includes(method)) {
        body = await readJsonBody(req);
      }

      const matched = router.match(method, pathname);
      if (matched) {
        await matched.handler(req, res, {
          params: matched.params,
          query: url.searchParams,
          body,
        });
        return;
      }

      // Unknown /api paths always return a JSON 404
      if (pathname === '/api' || pathname.startsWith('/api/')) {
        sendError(res, 404, 'NOT_FOUND', `Route not found: ${method} ${pathname}`);
        return;
      }

      // Otherwise try serving a static file from public/
      if (method === 'GET' && publicDir) {
        await serveStaticFile(res, publicDir, pathname);
        return;
      }

      sendError(res, 404, 'NOT_FOUND', 'Not found');
    } catch (err) {
      // Never leak stack traces to the client
      if (err instanceof DomainError) {
        const status = DOMAIN_ERROR_STATUS[err.code] || 400;
        sendError(res, status, err.code, err.message);
        return;
      }
      sendError(res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred');
    }
  });

  return server;
}