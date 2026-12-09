import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { app } from '../src/app.js';

async function withServer(fn) {
  const server = app.listen(0);
  try {
    const address = server.address();
    return await fn(`http://127.0.0.1:${address.port}`);
  } finally { await new Promise(resolve => server.close(resolve)); }
}

test('admin route requires JWT', () => withServer(async base => {
  const response = await fetch(`${base}/api/clubs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'Требуется токен');
}));

test('unknown route returns JSON 404', () => withServer(async base => {
  const response = await fetch(`${base}/api/missing`);
  assert.equal(response.status, 404);
  assert.match(response.headers.get('content-type'), /application\/json/);
}));

test('website and its assets are served by the API server', () => withServer(async base => {
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /Sports Clubs — панель API/);
  for (const asset of ['/styles.css', '/app.js']) {
    const response = await fetch(`${base}${asset}`);
    assert.equal(response.status, 200, asset);
    assert.ok((await response.text()).length > 100, asset);
  }
}));

test('registration rejects client-supplied admin role before database access', () => withServer(async base => {
  const response = await fetch(`${base}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'a@example.test', name: 'A', password: 'password123', role: 'admin' })
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'Ошибка валидации');
}));

test('invalid JSON returns 400', () => withServer(async base => {
  const response = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{'
  });
  assert.equal(response.status, 400);
}));

test('ordinary user cannot create a club', () => withServer(async base => {
  process.env.JWT_SECRET = 'test-secret-012345678901234567890123456789';
  const token = jwt.sign({ role: 'user' }, process.env.JWT_SECRET, { subject: '2', issuer: 'sports-clubs-api', algorithm: 'HS256' });
  const response = await fetch(`${base}/api/clubs`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: 'Олимп', city: 'Алматы' })
  });
  assert.equal(response.status, 403);
}));
