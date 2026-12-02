import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('Vercel serves the built client and deploys the Worker API adapter', async () => {
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(config.framework, null);
  assert.equal(config.buildCommand, 'pnpm run build');
  assert.equal(config.outputDirectory, 'dist/client');
  assert.equal(config.functions['api/ai-editorial-ab.js'].maxDuration, 60);

  const api = await import(new URL('../api/[...path].js', import.meta.url));
  const response = await api.GET(new Request('https://example.vercel.app/api/health'));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.runtime, 'production-hardening-v1');
});

test('Vercel exposes archive item mutations through an explicit nested route', async () => {
  const archiveItemApi = await import(new URL('../api/archive/[id].js', import.meta.url));

  assert.equal(typeof archiveItemApi.PATCH, 'function');
  assert.equal(typeof archiveItemApi.DELETE, 'function');
});

test('Vercel explicitly routes every nested operational API', async () => {
  const routes = [
    ['../api/ai-editorial-ab.js', ['GET', 'POST']],
    ['../api/ai-assist/status.js', ['GET']],
    ['../api/health/deep.js', ['GET']],
    ['../api/health/alerts/[id].js', ['PATCH']],
    ['../api/duplicate-merges/[id].js', ['PATCH']],
    ['../api/identity-exceptions/[id].js', ['DELETE']],
    ['../api/metadata-changes/[id].js', ['PATCH']],
    ['../api/metadata-reports/[id].js', ['PATCH']]
  ];

  for (const [path, methods] of routes) {
    const api = await import(new URL(path, import.meta.url));
    for (const method of methods) assert.equal(typeof api[method], 'function', `${path} must export ${method}`);
  }
});
