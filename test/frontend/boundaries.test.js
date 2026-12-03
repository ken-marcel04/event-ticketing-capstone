import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';

async function jsFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await jsFiles(full));
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.html')) files.push(full);
  }
  return files;
}

describe('frontend boundaries', () => {
  it('keeps markup and network calls out of the page scripts', async () => {
    const files = await jsFiles('public');
    assert.ok(files.length > 0);
    for (const file of files) {
      const source = await readFile(file, 'utf8');
      assert.equal(source.includes('innerHTML'), false, file);
      assert.equal(source.includes('insertAdjacentHTML'), false, file);
      assert.equal(source.includes('fetch('), false, file);
    }
  });

  it('keeps pages off the mock catalogue and the payment gateway', async () => {
    for (const file of ['public/js/pages/home.js', 'public/js/pages/event.js']) {
      const source = await readFile(file, 'utf8');
      assert.equal(source.includes('mockData'), false, file);
      assert.equal(source.includes('mockPayment'), false, file);
      assert.equal(source.includes('cardNumber'), false, file);
    }
  });
});
