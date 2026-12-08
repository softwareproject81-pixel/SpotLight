'use strict';
/**
 * Accounts and Access endpoints #1-#7 (owner: Yumna) + auth middleware + origin check.
 * Run alone: node --test tests/accounts.test.js
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./helpers/api');

let ctx;
before(async () => { ctx = await createContext(); });
after(async () => { if (ctx) await ctx.cleanup(); });

describe('#1 POST /auth/register', () => {
  test('creates a user, logs in, never returns the password', async () => {
    const username = `${ctx.tag}_reg`;
    const r = await ctx.call('POST', '/api/auth/register', {
      body: { username, email: `  ${username.toUpperCase()}@Example.TEST `, password: 'abcdefg1', confirmPassword: 'abcdefg1' },
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.username, username);
    assert.equal(r.body.email, `${username}@example.test`, 'email trimmed and lower-cased');
    assert.equal(r.body.role, 'user');
    assert.ok(r.body.userId && r.body.createdAt);
    assert.equal(JSON.stringify(r.body).includes('password'), false);
    const me = await ctx.call('GET', '/api/auth/me', { cookie: r.cookie });
    assert.equal(me.status, 200);
    assert.equal(me.body.userId, r.body.userId);
    const [[row]] = await ctx.srv.pool.execute('SELECT password_hash FROM users WHERE user_id = ?', [r.body.userId]);
    assert.match(row.password_hash, /^\$2b\$10\$/, 'bcrypt cost 10');
  });

  test('validation: username pattern, email, weak password, confirm mismatch', async () => {
    const r = await ctx.call('POST', '/api/auth/register', {
      body: { username: 'a b', email: 'nope', password: 'letters', confirmPassword: 'other' },
    });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(Object.keys(r.body.error.fields).sort(), ['email', 'password', 'username']);
    const mismatch = await ctx.call('POST', '/api/auth/register', {
      body: { username: `${ctx.tag}_mm`, email: `${ctx.tag}_mm@example.test`, password: 'abcdefg1', confirmPassword: 'abcdefg2' },
    });
    assert.equal(mismatch.status, 400);
    assert.deepEqual(mismatch.body.error.fields, { confirmPassword: 'Passwords do not match' });
  });

  test('duplicate username or email -> 409 DUPLICATE with fields', async () => {
    const { user } = await ctx.newUser();
    const r = await ctx.call('POST', '/api/auth/register', {
      body: { username: user.username.toUpperCase(), email: user.email, password: 'abcdefg1', confirmPassword: 'abcdefg1' },
    });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'DUPLICATE');
    assert.ok(r.body.error.fields.username && r.body.error.fields.email);
  });
});

describe('#2 POST /auth/login and #3 POST /auth/logout', () => {
  test('right password logs in and regenerates the session; wrong one is generic 401', async () => {
    const { user, password } = await ctx.newUser();
    const wrong = await ctx.call('POST', '/api/auth/login', { body: { email: user.email, password: 'Wrong1234' } });
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.body, { error: { code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password' } });
    const unknown = await ctx.call('POST', '/api/auth/login', { body: { email: 'nobody@example.test', password: 'Wrong1234' } });
    assert.deepEqual(unknown.body, wrong.body, 'same error for unknown email');

    const first = await ctx.call('POST', '/api/auth/login', { body: { email: user.email, password } });
    assert.equal(first.status, 200);
    assert.equal(first.body.userId, user.userId);
    const second = await ctx.call('POST', '/api/auth/login', { body: { email: user.email, password }, cookie: first.cookie });
    assert.notEqual(second.cookie, first.cookie, 'new session id at login');
    assert.equal((await ctx.call('GET', '/api/auth/me', { cookie: first.cookie })).status, 401, 'old session is gone');

    const out = await ctx.call('POST', '/api/auth/logout', { cookie: second.cookie });
    assert.equal(out.status, 204);
    assert.equal((await ctx.call('GET', '/api/auth/me', { cookie: second.cookie })).status, 401);
    assert.equal((await ctx.call('POST', '/api/auth/logout')).status, 401, 'logout needs a session');
  });

  test('seeded admin logs in with role admin', async () => {
    const r = await ctx.call('POST', '/api/auth/login', { body: ctx.ADMIN });
    assert.equal(r.status, 200);
    assert.equal(r.body.role, 'admin');
  });

  test('missing fields -> 400', async () => {
    const r = await ctx.call('POST', '/api/auth/login', { body: {} });
    assert.equal(r.status, 400);
    assert.ok(r.body.error.fields.email && r.body.error.fields.password);
  });
});

describe('#4 GET /auth/me', () => {
  test('guest -> 401 UNAUTHORIZED', async () => {
    const r = await ctx.call('GET', '/api/auth/me');
    assert.equal(r.status, 401);
    assert.equal(r.body.error.code, 'UNAUTHORIZED');
  });
});

describe('#5-#7 profile', () => {
  test('GET /users/me needs a session and returns the profile', async () => {
    assert.equal((await ctx.call('GET', '/api/users/me')).status, 401);
    const { user, cookie } = await ctx.newUser();
    const r = await ctx.call('GET', '/api/users/me', { cookie });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, user);
  });

  test('PUT /users/me updates username and email; duplicates -> 409', async () => {
    const a = await ctx.newUser();
    const b = await ctx.newUser();
    const newName = `${ctx.tag}_renamed`;
    const r = await ctx.call('PUT', '/api/users/me', { cookie: a.cookie, body: { username: newName, email: `${newName}@example.test` } });
    assert.equal(r.status, 200);
    assert.equal(r.body.username, newName);
    const same = await ctx.call('PUT', '/api/users/me', { cookie: a.cookie, body: { username: newName, email: `${newName}@example.test` } });
    assert.equal(same.status, 200, 'keeping your own values is not a duplicate');
    const dup = await ctx.call('PUT', '/api/users/me', { cookie: a.cookie, body: { username: newName, email: b.user.email } });
    assert.equal(dup.status, 409);
    assert.ok(dup.body.error.fields.email);
    const bad = await ctx.call('PUT', '/api/users/me', { cookie: a.cookie, body: { username: 'x', email: 'bad' } });
    assert.equal(bad.status, 400);
  });

  test('PUT /users/me/password checks the current password and the policy', async () => {
    const { user, cookie, password } = await ctx.newUser();
    const wrong = await ctx.call('PUT', '/api/users/me/password', {
      cookie, body: { currentPassword: 'nope1234', newPassword: 'NewPass99', confirmPassword: 'NewPass99' },
    });
    assert.equal(wrong.status, 400);
    assert.ok(wrong.body.error.fields.currentPassword);
    const weak = await ctx.call('PUT', '/api/users/me/password', {
      cookie, body: { currentPassword: password, newPassword: 'short', confirmPassword: 'short' },
    });
    assert.equal(weak.status, 400);
    const ok = await ctx.call('PUT', '/api/users/me/password', {
      cookie, body: { currentPassword: password, newPassword: 'NewPass99', confirmPassword: 'NewPass99' },
    });
    assert.equal(ok.status, 204);
    await ctx.login({ email: user.email, password: 'NewPass99' });
  });
});

describe('security middleware', () => {
  test('state-changing request from another origin -> 403; same origin allowed', async () => {
    const { cookie } = await ctx.newUser();
    const foreign = await ctx.call('POST', '/api/auth/logout', { cookie, headers: { origin: 'https://evil.example' } });
    assert.equal(foreign.status, 403);
    assert.equal(foreign.body.error.code, 'FORBIDDEN');
    const own = await ctx.call('POST', '/api/auth/logout', { cookie, headers: { origin: ctx.srv.base } });
    assert.equal(own.status, 204);
  });

  test('user on an admin endpoint -> 403, guest -> 401', async () => {
    const { cookie } = await ctx.newUser();
    assert.equal((await ctx.call('GET', '/api/admin/stats', { cookie })).status, 403);
    assert.equal((await ctx.call('GET', '/api/admin/stats')).status, 401);
  });
});
