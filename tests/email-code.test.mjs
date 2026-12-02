import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createContext, runInContext} from 'node:vm';

test('email code verification stores a session only after Supabase accepts the code', async () => {
  const source = await readFile(new URL('../src/client/00-auth.js', import.meta.url), 'utf8');
  const requests = [];
  const storage = new Map();
  const email = 'reader@example.test';
  const browser = createContext({
    URL,
    location: {origin: 'https://constellation.test'},
    localStorage: {setItem: (key, value) => storage.set(key, value)},
    window: {fetch: async (url, init) => {
      if (url === '/api/auth-config') {
        return Response.json({supabaseUrl: 'https://project.supabase.test', publishableKey: 'test-public-key'});
      }
      const path = new URL(url).pathname;
      const data = JSON.parse(init.body);
      requests.push({path, data});
      if (path.endsWith('/otp')) return Response.json({});
      return data.token === '012345'
        ? Response.json({access_token: 'test-token', refresh_token: 'test-refresh', expires_in: 3600})
        : Response.json({}, {status: 403});
    }}
  });
  runInContext(source, browser);
  await browser.requestEmailCode(email);
  await assert.rejects(browser.verifyEmailCode(email, '111111'), /만료/);
  assert.equal(storage.size, 0);
  await browser.verifyEmailCode(email, '012345');
  assert.deepEqual(requests, [
    {path: '/auth/v1/otp', data: {email, create_user: true}},
    {path: '/auth/v1/verify', data: {email, token: '111111', type: 'email'}},
    {path: '/auth/v1/verify', data: {email, token: '012345', type: 'email'}}
  ]);
  assert.equal(JSON.parse([...storage.values()][0]).access_token, 'test-token');
});
