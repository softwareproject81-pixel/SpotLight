'use strict';
/**
 * Phase 0 smoke tests for the shared foundation: config, DB pool, sessions,
 * error handler, validation, routing, static files.
 * Run with: npm test   (needs MySQL running, .env filled in, and npm run db:reset done)
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { startTestServer } = require('./helpers/testServer');
const { loadConfig } = require('../src/config');
const { pageParams, pageResult } = require('../src/utils/paginate');
const { AppError, ERROR_CODES } = require('../src/utils/errors');

const ROOT = path.join(__dirname, '..');
let srv;

before(async () => { srv = await startTestServer(); });
after(async () => { if (srv) await srv.stop(); });

function cookieFrom(res) {
  const raw = res.headers.get('set-cookie');
  return raw ? raw.split(';')[0] : null;
}

describe('config', () => {
  const good = {
    PORT: '3000', DB_HOST: 'localhost', DB_PORT: '3306', DB_USER: 'u', DB_PASSWORD: 'p',
    DB_NAME: 'spotlight', SESSION_SECRET: 'x'.repeat(32), UPLOAD_DIR: 'uploads', NODE_ENV: 'development',
  };
  test('accepts a complete environment', () => {
    const c = loadConfig(good);
    assert.equal(c.port, 3000);
    assert.equal(c.isProduction, false);
  });
  test('fails fast on a missing variable', () => {
    const env = { ...good }; delete env.DB_NAME;
    assert.throws(() => loadConfig(env), /DB_NAME is missing/);
  });
  test('rejects a SESSION_SECRET shorter than 32 characters', () => {
    assert.throws(() => loadConfig({ ...good, SESSION_SECRET: 'short' }), /at least 32/);
  });
});

describe('utils', () => {
  test('paginate clamps page and pageSize', () => {
    assert.deepEqual(pageParams({}), { page: 1, pageSize: 12, limit: 12, offset: 0 });
    assert.deepEqual(pageParams({ page: 3, pageSize: 500 }), { page: 3, pageSize: 50, limit: 50, offset: 100 });
    assert.deepEqual(pageParams({ page: -2, pageSize: 0 }), { page: 1, pageSize: 1, limit: 1, offset: 0 });
    assert.deepEqual(pageResult([1], '7', 1, 12), { items: [1], page: 1, pageSize: 12, total: 7 });
  });
  test('bcrypt (cost 10) verifies the seeded admin password', async () => {
    const bcrypt = require('bcrypt');
    const [[row]] = await srv.pool.execute('SELECT password_hash FROM users WHERE email = ?', ['admin@spotlight.local']);
    assert.equal(await bcrypt.compare('Admin@2026', row.password_hash), true);
    assert.equal(bcrypt.getRounds(await bcrypt.hash('x', 10)), 10);
  });
  test('the 11 API error codes exist and unknown codes are refused', () => {
    assert.equal(Object.keys(ERROR_CODES).length, 11);
    assert.throws(() => new AppError('NOPE', 'x'), /Unknown error code/);
  });
});

describe('database pool', () => {
  test('connects as the app account with UTC and utf8mb4', async () => {
    const [[r]] = await srv.pool.query('SELECT 1 AS ok, @@session.time_zone AS tz, @@character_set_connection AS cs');
    assert.deepEqual({ ...r }, { ok: 1, tz: '+00:00', cs: 'utf8mb4' });
  });
  test('reads the summary view (4 sample destinations)', async () => {
    const [rows] = await srv.pool.execute('SELECT destination_id, average_rating FROM v_destination_summary');
    assert.equal(rows.length, 4);
  });
  test('withTransaction rolls back on error', async () => {
    const res = await fetch(`${srv.base}/api/__test/errors/rollback`);
    assert.deepEqual(await res.json(), { leftBehind: 0 });
  });
});

describe('sessions (MySQL store)', () => {
  test('guest request creates no session row and no cookie', async () => {
    const [[before]] = await srv.pool.query('SELECT COUNT(*) AS n FROM sessions');
    const res = await fetch(`${srv.base}/api/__test/session`);
    assert.equal(res.headers.get('set-cookie'), null);
    const [[after]] = await srv.pool.query('SELECT COUNT(*) AS n FROM sessions');
    assert.equal(after.n, before.n);
  });

  test('login stores userId/role in MySQL; cookie flags; logout destroys it', async () => {
    const login = await fetch(`${srv.base}/api/__test/session/login`, { method: 'POST' });
    assert.equal(login.status, 200);
    const setCookie = login.headers.get('set-cookie');
    assert.match(setCookie, /^spotlight\.sid=/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.doesNotMatch(setCookie, /Secure/, 'secure is off outside production (G-2)');
    const maxAge = Number(/Max-Age=(\d+)/.exec(setCookie)?.[1]
      ?? (Date.parse(/Expires=([^;]+)/.exec(setCookie)[1]) - Date.now()) / 1000);
    assert.ok(maxAge > 7100 && maxAge <= 7200, `cookie lifetime ~2h, got ${maxAge}s`);
    const { sessionId } = await login.json();
    const cookie = cookieFrom(login);

    const [rows] = await srv.pool.execute('SELECT expires, data FROM sessions WHERE session_id = ?', [sessionId]);
    assert.equal(rows.length, 1, 'session row written to MySQL');
    const data = JSON.parse(rows[0].data);
    assert.equal(data.userId, 2);
    assert.equal(data.role, 'user');
    const ttl = rows[0].expires - Math.floor(Date.now() / 1000);
    assert.ok(ttl > 7100 && ttl <= 7201, `store expiry ~2h, got ${ttl}s`);

    const me = await fetch(`${srv.base}/api/__test/session`, { headers: { cookie } });
    assert.deepEqual(await me.json(), { sessionId, userId: 2, role: 'user' });
    assert.match(me.headers.get('set-cookie') || '', /spotlight\.sid=/, 'rolling: cookie refreshed on each request (G-3)');

    const out = await fetch(`${srv.base}/api/__test/session/logout`, { method: 'POST', headers: { cookie } });
    assert.equal(out.status, 204);
    const [gone] = await srv.pool.execute('SELECT 1 FROM sessions WHERE session_id = ?', [sessionId]);
    assert.equal(gone.length, 0, 'session row deleted at logout');
    const after = await fetch(`${srv.base}/api/__test/session`, { headers: { cookie } });
    assert.equal((await after.json()).userId, null);
  });

  test('login regenerates the session id', async () => {
    const first = await fetch(`${srv.base}/api/__test/session/login`, { method: 'POST' });
    const id1 = (await first.json()).sessionId;
    const second = await fetch(`${srv.base}/api/__test/session/login`, { method: 'POST', headers: { cookie: cookieFrom(first) } });
    const id2 = (await second.json()).sessionId;
    assert.notEqual(id1, id2);
    const [old] = await srv.pool.execute('SELECT 1 FROM sessions WHERE session_id = ?', [id1]);
    assert.equal(old.length, 0, 'old session row removed');
    await fetch(`${srv.base}/api/__test/session/logout`, { method: 'POST', headers: { cookie: cookieFrom(second) } });
  });
});

describe('error handler', () => {
  const get = async (p, init) => {
    const res = await fetch(`${srv.base}${p}`, init);
    return { status: res.status, body: await res.json() };
  };
  test('unknown /api route -> 404 NOT_FOUND', async () => {
    const r = await get('/api/does-not-exist');
    assert.equal(r.status, 404);
    assert.equal(r.body.error.code, 'NOT_FOUND');
  });
  test('AppError (sync and async) -> its status and code', async () => {
    assert.deepEqual(await get('/api/__test/errors/app'),
      { status: 403, body: { error: { code: 'FORBIDDEN', message: 'You do not have permission to do this' } } });
    const r = await get('/api/__test/errors/async');
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'NOT_PENDING');
  });
  test('unexpected error -> 500 SERVER_ERROR without internal detail', async () => {
    const r = await get('/api/__test/errors/crash');
    assert.equal(r.status, 500);
    assert.equal(r.body.error.code, 'SERVER_ERROR');
    assert.doesNotMatch(JSON.stringify(r.body), /secret internal detail|at /);
  });
  test('MySQL duplicate key (1062) -> 409 DUPLICATE', async () => {
    const r = await get('/api/__test/errors/duplicate');
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'DUPLICATE');
  });
  test('MySQL CHECK violation (3819) -> 400 VALIDATION_ERROR', async () => {
    const r = await get('/api/__test/errors/check');
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
  });
  test('malformed JSON -> 400 VALIDATION_ERROR', async () => {
    const r = await get('/api/__test/echo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
  });
  test('multer file over the limit -> 413 FILE_TOO_LARGE', async () => {
    const fd = new FormData();
    fd.append('image', new Blob([Buffer.alloc(100)], { type: 'image/jpeg' }), 'big.jpg');
    const r = await get('/api/__test/errors/upload', { method: 'POST', body: fd });
    assert.equal(r.status, 413);
    assert.equal(r.body.error.code, 'FILE_TOO_LARGE');
  });
});

describe('validate middleware', () => {
  const post = async (body) => {
    const res = await fetch(`${srv.base}/api/__test/validate`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  test('valid input is trimmed, coerced and stripped of unknown fields', async () => {
    const r = await post({
      username: '  sara_k ', email: ' Sara@Example.COM ', rating: '4',
      password: 'abcd1234', confirmPassword: 'abcd1234', role: 'admin',
    });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, {
      username: 'sara_k', email: 'sara@example.com', rating: 4, password: 'abcd1234', confirmPassword: 'abcd1234',
    });
  });
  test('invalid input -> 400 VALIDATION_ERROR with a fields map', async () => {
    const r = await post({ username: 'a!', email: 'nope', rating: 9, password: 'abcd1234', confirmPassword: 'x' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(Object.keys(r.body.error.fields).sort(), ['confirmPassword', 'email', 'rating', 'username']);
    assert.equal(r.body.error.fields.confirmPassword, 'Passwords do not match');
  });
  test('missing required fields are reported', async () => {
    const r = await post({});
    assert.equal(r.status, 400);
    assert.equal(r.body.error.fields.email, 'email is required');
  });
  test('query defaults and enums', async () => {
    const ok = await fetch(`${srv.base}/api/__test/validate/query?page=2`);
    assert.deepEqual(await ok.json(), { page: 2, sort: 'newest' });
    const bad = await fetch(`${srv.base}/api/__test/validate/query?sort=oldest`);
    assert.equal(bad.status, 400);
  });
});

describe('routing and static files', () => {
  // Phase 0 checked that /api/auth/me etc. were 404 before any endpoint existed. Now that the
  // 29 endpoints exist (tests/<module>.test.js), unknown paths next to them must still be 404.
  test('unknown paths next to the module routes -> 404 in API shape', async () => {
    for (const p of ['/api/auth/nope', '/api/categories/x/y', '/api/favorites/1/2', '/api/admin/nope']) {
      const res = await fetch(`${srv.base}${p}`);
      assert.equal(res.status, 404, p);
      assert.equal((await res.json()).error.code, 'NOT_FOUND');
    }
  });
  test('uploaded images are served from /uploads', async () => {
    const res = await fetch(`${srv.base}/uploads/sample-cafe.jpg`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/jpeg');
  });
  test('x-powered-by header is off', async () => {
    const res = await fetch(`${srv.base}/api/x`);
    assert.equal(res.headers.get('x-powered-by'), null);
  });
});

describe('production cookie flags (G-2)', () => {
  test('secure cookie behind an HTTPS proxy when NODE_ENV=production', () => {
    const r = spawnSync(process.execPath, [path.join(__dirname, 'helpers', 'prodCookie.js')], {
      cwd: ROOT, env: { ...process.env, NODE_ENV: 'production' }, encoding: 'utf8', timeout: 20000,
    });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout.trim().split('\n').pop());
    assert.match(out.setCookie, /Secure/);
    assert.match(out.setCookie, /HttpOnly/);
    assert.match(out.setCookie, /SameSite=Lax/);
  });
});
