import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import vercelHandler, { normalizeVercelApiUrl } from '../api/index.ts';
import { createApiApp } from '../server/apiApp.ts';

async function withServer(
  handler: http.RequestListener,
  fn: (baseUrl: string) => Promise<void>
): Promise<void> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind ephemeral test server.');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

test('normalizeVercelApiUrl restores /api path and preserves query params', () => {
  assert.equal(normalizeVercelApiUrl('/api/index?__vercel_path=health'), '/api/health');
  assert.equal(
    normalizeVercelApiUrl('/api/index?__vercel_path=chat/stream&foo=bar'),
    '/api/chat/stream?foo=bar'
  );
  assert.equal(normalizeVercelApiUrl('/api/index?__vercel_path='), '/api');
  assert.equal(
    normalizeVercelApiUrl('/api/index?__vercel_path=models&provider=gemini'),
    '/api/models?provider=gemini'
  );
  assert.equal(normalizeVercelApiUrl('/api/status'), '/api/status');
});

test('Vercel handler serves /api/health, /api/status without secrets, and JSON 404 on unknown /api paths', async () => {
  await withServer(vercelHandler as unknown as http.RequestListener, async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/index?__vercel_path=health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await healthRes.json(), { ok: true });

    const statusRes = await fetch(`${baseUrl}/api/index?__vercel_path=status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as Record<string, unknown>;
    assert.equal(statusJson.ok, true);
    assert.equal(typeof statusJson.geminiKeySet, 'boolean');
    assert.equal(typeof statusJson.openrouterKeySet, 'boolean');
    assert.equal(typeof statusJson.modelKeySet, 'boolean');
    assert.equal(Array.isArray(statusJson.freeModels), true);
    assert.equal(JSON.stringify(statusJson).includes('AIza'), false);
    assert.equal(JSON.stringify(statusJson).includes('sk-or-'), false);

    const unknownRes = await fetch(`${baseUrl}/api/index?__vercel_path=nonexistent/endpoint`);
    assert.equal(unknownRes.status, 404);
    assert.match(unknownRes.headers.get('content-type') || '', /application\/json/i);
    assert.deepEqual(await unknownRes.json(), {
      code: 'NOT_FOUND',
      error: 'API endpoint not found.',
    });

    const rootApiRes = await fetch(`${baseUrl}/api/index?__vercel_path=`);
    assert.equal(rootApiRes.status, 404);
    assert.deepEqual(await rootApiRes.json(), {
      code: 'NOT_FOUND',
      error: 'API endpoint not found.',
    });
  });
});

test('Shared API app enforces Firebase auth, rejects unknown fields, and enforces 32 KB text budget', async () => {
  const app = createApiApp();
  await withServer(app, async (baseUrl) => {
    const unauthChatRes = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'gemini',
        modelId: 'gemini-4-hydrogen',
        messages: [{ role: 'user', content: 'Hello' }],
      }),
    });
    assert.equal(unauthChatRes.status, 401);
    const unauthJson = (await unauthChatRes.json()) as { code?: string };
    assert.equal(unauthJson.code, 'AUTH_REQUIRED');

    const unauthStreamRes = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'gemini',
        modelId: 'gemini-4-hydrogen',
        messages: [{ role: 'user', content: 'Hello' }],
      }),
    });
    assert.equal(unauthStreamRes.status, 401);

    const badProviderValidateRes = await fetch(`${baseUrl}/api/providers/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'openrouter',
        apiKey: 'not-a-valid-key',
        unexpectedField: true,
      }),
    });
    assert.equal(badProviderValidateRes.status, 400);

    const oversizedProviderValidateRes = await fetch(`${baseUrl}/api/providers/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'openrouter',
        apiKey: 'sk-or-v1-' + 'a'.repeat(35 * 1024),
      }),
    });
    assert.equal(oversizedProviderValidateRes.status, 413);
  });
});
