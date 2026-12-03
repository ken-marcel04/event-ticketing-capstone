import assert from 'node:assert/strict';
import { once } from 'node:events';
import path from 'node:path';
import { describe, it } from 'node:test';
import { resolvePublicPath } from '../../scripts/publicPath.js';
import { startServer } from '../../scripts/serve-frontend.js';

describe('static file server', () => {
  it('rejects paths that leave the public folder', () => {
    const root = path.join(path.parse(process.cwd()).root, 'site-root');
    assert.equal(resolvePublicPath(root, '/'), path.join(root, 'index.html'));
    assert.equal(
      resolvePublicPath(root, '/js/pages/home.js'),
      path.join(root, 'js', 'pages', 'home.js'),
    );
    assert.equal(resolvePublicPath(root, '/../package.json'), null);
    assert.equal(resolvePublicPath(root, '/%2e%2e/package.json'), null);
    assert.equal(resolvePublicPath(root, '/index.html/../../package.json'), null);
  });

  it('serves the website and refuses missing or escaping paths', async () => {
    const server = startServer(0);
    await once(server, 'listening');
    const { port } = server.address();
    try {
      const home = await fetch(`http://127.0.0.1:${port}/`);
      assert.equal(home.status, 200);
      assert.match(home.headers.get('content-type'), /text\/html/);
      assert.match(await home.text(), /Published events/);

      const eventPage = await fetch(`http://127.0.0.1:${port}/event.html`);
      assert.equal(eventPage.status, 200);

      const script = await fetch(`http://127.0.0.1:${port}/js/pages/home.js`);
      assert.equal(script.status, 200);
      assert.match(script.headers.get('content-type'), /javascript/);

      const missing = await fetch(`http://127.0.0.1:${port}/missing.html`);
      assert.equal(missing.status, 404);

      const escaped = await fetch(`http://127.0.0.1:${port}/../package.json`);
      assert.equal(escaped.status, 404);
      assert.equal(await escaped.text(), 'Not found');
    } finally {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });
});
