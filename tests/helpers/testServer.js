'use strict';
/**
 * Starts the real app (real MySQL session store, real pool) on a random port,
 * with a small test-only router at /api/__test that exercises the shared
 * infrastructure. Used by tests/foundation.test.js. Needs a working .env and database.
 */
const express = require('express');
const multer = require('multer');
const { createApp } = require('../../src/app');
const { createSessionStore } = require('../../src/config/session');
const { pool, withTransaction } = require('../../src/db/pool');
const { validate } = require('../../src/middleware/validate');
const { errors } = require('../../src/utils/errors');

function buildTestRouter() {
  const r = express.Router();

  // Sessions
  r.post('/session/login', (req, res, next) => {
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = 2;
      req.session.role = 'user';
      res.json({ sessionId: req.sessionID });
    });
  });
  r.get('/session', (req, res) => {
    res.json({ sessionId: req.sessionID, userId: req.session.userId ?? null, role: req.session.role ?? null });
  });
  r.post('/session/logout', (req, res, next) => {
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie('spotlight.sid');
      res.status(204).end();
    });
  });

  // Error handler
  r.get('/errors/app', () => { throw errors.forbidden(); });
  r.get('/errors/async', async () => { await Promise.resolve(); throw errors.notPending(); });
  r.get('/errors/crash', () => { throw new Error('secret internal detail'); });
  r.get('/errors/duplicate', async () => {
    await pool.execute('INSERT INTO categories (category_name) VALUES (?)', ['Nature']); // UNIQUE -> 1062
  });
  r.get('/errors/check', async () => {
    await pool.execute('INSERT INTO reviews (user_id, destination_id, rating) VALUES (?, ?, ?)', [2, 1, 0]); // CHECK -> 3819
  });
  r.get('/errors/rollback', async (req, res) => {
    const name = `rollback-test-${Date.now()}`;
    await withTransaction(async (conn) => {
      await conn.execute('INSERT INTO categories (category_name) VALUES (?)', [name]);
      throw errors.duplicate('forced failure after insert');
    }).catch(() => {});
    const [rows] = await pool.execute('SELECT COUNT(*) AS n FROM categories WHERE category_name = ?', [name]);
    res.json({ leftBehind: rows[0].n });
  });
  const tinyUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 } });
  r.post('/errors/upload', tinyUpload.single('image'), (req, res) => res.json({ ok: true }));
  r.post('/echo', (req, res) => res.json(req.body));

  // Validation
  r.post('/validate', validate({
    params: {},
    body: {
      username: { type: 'string', required: true, minLength: 3, maxLength: 30, pattern: /^[A-Za-z0-9_]+$/ },
      email: { type: 'email', required: true },
      rating: { type: 'int', required: true, min: 1, max: 5 },
      password: { type: 'string', required: true, minLength: 8 },
      confirmPassword: {
        type: 'string', required: true, label: 'Confirm password',
        check: (v, all) => (v !== all.password ? 'Passwords do not match' : undefined),
      },
    },
  }), (req, res) => res.json(req.body));
  r.get('/validate/query', validate({ query: {
    page: { type: 'int', min: 1, default: 1 },
    sort: { type: 'enum', values: ['newest', 'rating'], default: 'newest' },
  } }), (req, res) => res.json(req.validated.query));
  return r;
}

async function startTestServer() {
  const sessionStore = createSessionStore();
  await sessionStore.onReady();
  const app = createApp({ sessionStore, testRouter: buildTestRouter() });
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function stop() {
    await new Promise((resolve) => server.close(resolve));
    await Promise.allSettled([sessionStore.close(), pool.end()]);
  }
  return { base, stop, pool };
}

module.exports = { startTestServer };
