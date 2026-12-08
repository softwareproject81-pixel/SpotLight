'use strict';
/**
 * Helpers for the endpoint tests (tests/<module>.test.js).
 * The tests run against the real development database, so every test file:
 *  - creates its own users with a unique prefix (never touches seeded rows except to read them),
 *  - records any destination / image it creates,
 *  - deletes exactly those rows and files in cleanup() (users cascade to their reviews,
 *    favorites and submissions). Nothing else in the database is changed.
 */
const crypto = require('node:crypto');
const { startTestServer } = require('./testServer');
const { deleteImage } = require('../../src/middleware/upload');

const ADMIN = { email: 'admin@spotlight.local', password: 'Admin@2026' };
const SAMPLE_USER = { email: 'user1@spotlight.local', password: 'User@2026' };

/** A tiny file with a real JPEG / PNG signature (the server checks signatures, not pixels). */
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]), Buffer.alloc(64)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

async function createContext() {
  const srv = await startTestServer();
  const tag = `t${crypto.randomBytes(3).toString('hex')}`;
  const created = { destinations: new Set(), images: new Set() };

  /** fetch wrapper: returns { status, body, cookie }. Pass `cookie` to act as a logged-in client. */
  async function call(method, path, { body, cookie, form, headers = {} } = {}) {
    const init = { method, headers: { ...headers } };
    if (cookie) init.headers.cookie = cookie;
    if (form) init.body = form;
    else if (body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(`${srv.base}${path}`, init);
    const text = await res.text();
    const setCookie = res.headers.get('set-cookie');
    const result = {
      status: res.status,
      body: text ? JSON.parse(text) : null,
      cookie: setCookie ? setCookie.split(';')[0] : cookie,
      headers: res.headers,
    };
    trackImages(result.body);
    return result;
  }

  function trackImages(body) {
    const url = body && body.imageUrl;
    if (typeof url === 'string' && /^\/uploads\/\d{4}\/\d{2}\//.test(url)) created.images.add(url);
  }

  let counter = 0;
  /** Registers a fresh user and returns { user, cookie, password }. */
  async function newUser() {
    counter += 1;
    const password = 'Passw0rd!';
    const username = `${tag}_u${counter}`;
    const r = await call('POST', '/api/auth/register', {
      body: { username, email: `${username}@example.test`, password, confirmPassword: password },
    });
    if (r.status !== 201) throw new Error(`register failed: ${r.status} ${JSON.stringify(r.body)}`);
    return { user: r.body, cookie: r.cookie, password };
  }

  async function login({ email, password }) {
    const r = await call('POST', '/api/auth/login', { body: { email, password } });
    if (r.status !== 200) throw new Error(`login failed: ${r.status} ${JSON.stringify(r.body)}`);
    return r.cookie;
  }

  /** multipart body for the gem form. Pass image: null to leave the image out. */
  function gemForm(overrides = {}, image = { data: JPEG, type: 'image/jpeg', name: 'photo.jpg' }) {
    const values = {
      destinationName: `${tag} Hidden Garden ${++counter}`,
      description: 'A quiet garden with shaded benches and a small fountain.',
      city: 'Riyadh',
      categoryId: 3,
      latitude: 24.7,
      longitude: 46.7,
      ...overrides,
    };
    const fd = new FormData();
    for (const [k, v] of Object.entries(values)) if (v !== undefined) fd.append(k, String(v));
    if (image) fd.append('image', new Blob([image.data], { type: image.type }), image.name);
    return { fd, values };
  }

  async function cleanup() {
    try {
      const { pool } = srv;
      const [users] = await pool.execute('SELECT user_id FROM users WHERE username LIKE ?', [`${tag}\\_%`]);
      const ids = users.map((u) => u.user_id);
      for (const id of created.destinations) {
        await pool.execute('DELETE FROM destinations WHERE destination_id = ?', [id]);
      }
      if (ids.length) {
        // Destinations published from these users' submissions
        const [pub] = await pool.query(
          `SELECT destination_id FROM location_submissions WHERE destination_id IS NOT NULL AND user_id IN (${ids.map(() => '?').join(',')})`, ids
        );
        for (const p of pub) await pool.execute('DELETE FROM destinations WHERE destination_id = ?', [p.destination_id]);
        await pool.query(`DELETE FROM users WHERE user_id IN (${ids.map(() => '?').join(',')})`, ids);
      }
      for (const url of created.images) await deleteImage(url);
    } finally {
      await srv.stop();
    }
  }

  return { srv, tag, call, newUser, login, gemForm, created, cleanup, ADMIN, SAMPLE_USER, JPEG, PNG };
}

module.exports = { createContext, ADMIN, SAMPLE_USER, JPEG, PNG };
