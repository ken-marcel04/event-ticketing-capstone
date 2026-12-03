import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BOOKING_STATES,
  ALLOWED_TRANSITIONS,
  canTransition,
  assertTransition,
} from '../src/domain/bookingStateMachine.js';
import { createRouter } from '../src/http/router.js';
import { createApp, sendJson } from '../src/http/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '..', 'public');

describe('Booking state machine', () => {
  it('allows every valid transition and rejects every illegal transition', () => {
    for (const from of BOOKING_STATES) {
      const allowedTargets = new Set(ALLOWED_TRANSITIONS[from]);

      for (const to of BOOKING_STATES) {
        if (allowedTargets.has(to)) {
          assert.equal(canTransition(from, to), true, `Expected ${from} -> ${to} to be allowed`);
          assert.doesNotThrow(() => assertTransition(from, to));
        } else {
          assert.equal(canTransition(from, to), false, `Expected ${from} -> ${to} to be illegal`);
          assert.throws(
            () => assertTransition(from, to),
            (err) => err.code === 'INVALID_TRANSITION'
          );
        }
      }
    }
  });

  it('treats cancelled, refunded, and checked_in as final states', () => {
    for (const finalState of ['cancelled', 'refunded', 'checked_in']) {
      assert.deepEqual(ALLOWED_TRANSITIONS[finalState], []);
    }
  });
});

describe('HTTP Router', () => {
  it('matches static routes and extracts :params', () => {
    const router = createRouter();
    const handler = () => {};
    router.get('/api/events/:eventId/tiers/:tierId', handler);

    const hit = router.match('GET', '/api/events/evt-123/tiers/tier-456');
    assert.ok(hit);
    assert.equal(hit.handler, handler);
    assert.deepEqual(hit.params, { eventId: 'evt-123', tierId: 'tier-456' });
  });

  it('returns null when method or path does not match', () => {
    const router = createRouter();
    router.get('/api/events', () => {});

    assert.equal(router.match('POST', '/api/events'), null);
    assert.equal(router.match('GET', '/api/unknown'), null);
  });
});

describe('HTTP App', () => {
  const server = createApp({
    publicDir,
    registerRoutes(router) {
      router.post('/api/echo', (_req, res, { body }) => {
        sendJson(res, 200, { received: body });
      });
    },
  });

  let baseUrl;

  it('starts the server and responds to GET /health with {"status":"ok"}', async () => {
    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.deepEqual(data, { status: 'ok' });
  });

  it('returns JSON 404 with standard error shape for unknown /api paths', async () => {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(res.status, 404);
    const data = await res.json();
    assert.equal(data.error.code, 'NOT_FOUND');
    assert.equal(typeof data.error.message, 'string');
  });

  it('returns JSON 400 with standard error shape for bad JSON body', async () => {
    const res = await fetch(`${baseUrl}/api/echo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.error.code, 'VALIDATION');
  });

  it('blocks path traversal attempts outside public/', async () => {
    const statusCode = await new Promise((resolve, reject) => {
      const req = http.request(`${baseUrl}/..%2Fpackage.json`, { method: 'GET' }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(statusCode, 403);
  });

  after(() => {
    server.close();
  });
});