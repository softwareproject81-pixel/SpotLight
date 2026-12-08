'use strict';
/**
 * Submissions and Moderation endpoints #9, #21-#26, #29 (owner: Shaden) + image upload middleware.
 * Run alone: node --test tests/submissions.test.js
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const config = require('../src/config');
const { createContext } = require('./helpers/api');

let ctx;
let adminCookie;
const fileOf = (url) => path.join(config.uploadDir, url.slice('/uploads/'.length));

before(async () => {
  ctx = await createContext();
  adminCookie = await ctx.login(ctx.ADMIN);
});
after(async () => { if (ctx) await ctx.cleanup(); });

const approve = (id, status = 'approved') =>
  ctx.call('PATCH', `/api/admin/submissions/${id}/status`, { cookie: adminCookie, body: { status } });

describe('#21 POST /submissions', () => {
  test('creates a pending submission and stores the image under a random name', async () => {
    const { user, cookie } = await ctx.newUser();
    const { fd, values } = ctx.gemForm({ googleMapsLink: 'https://maps.app.goo.gl/abc', bookingLink: 'https://www.booking.com/h' });
    const r = await ctx.call('POST', '/api/submissions', { cookie, form: fd });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'pending');
    assert.equal(r.body.userId, user.userId);
    assert.equal(r.body.submitterUsername, user.username);
    assert.equal(r.body.categoryName, 'Parks');
    assert.equal(r.body.destinationName, values.destinationName);
    assert.equal(r.body.latitude, 24.7);
    assert.equal(r.body.destinationId, null);
    assert.match(r.body.imageUrl, /^\/uploads\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.jpg$/);
    assert.ok(fs.existsSync(fileOf(r.body.imageUrl)));
  });

  test('image required, type checked by MIME, extension and signature; 5 MB limit', async () => {
    const { cookie } = await ctx.newUser();
    const none = await ctx.call('POST', '/api/submissions', { cookie, form: ctx.gemForm({}, null).fd });
    assert.equal(none.status, 400);
    assert.ok(none.body.error.fields.image);
    const gif = ctx.gemForm({}, { data: Buffer.from('GIF89a'), type: 'image/gif', name: 'x.gif' });
    assert.equal((await ctx.call('POST', '/api/submissions', { cookie, form: gif.fd })).status, 400);
    const fake = ctx.gemForm({}, { data: Buffer.from('<script>alert(1)</script>'), type: 'image/jpeg', name: 'x.jpg' });
    const fr = await ctx.call('POST', '/api/submissions', { cookie, form: fake.fd });
    assert.equal(fr.status, 400, 'content is not really a JPEG');
    const wrongExt = ctx.gemForm({}, { data: ctx.JPEG, type: 'image/jpeg', name: 'x.html' });
    assert.equal((await ctx.call('POST', '/api/submissions', { cookie, form: wrongExt.fd })).status, 400);
    const big = ctx.gemForm({}, { data: Buffer.concat([ctx.JPEG, Buffer.alloc(5 * 1024 * 1024)]), type: 'image/jpeg', name: 'big.jpg' });
    const br = await ctx.call('POST', '/api/submissions', { cookie, form: big.fd });
    assert.equal(br.status, 413);
    assert.equal(br.body.error.code, 'FILE_TOO_LARGE');
  });

  test('field validation and unknown category', async () => {
    const { cookie } = await ctx.newUser();
    const bad = ctx.gemForm({ destinationName: 'ab', description: 'too short', city: 'R', latitude: 'north', longitude: 181,
      googleMapsLink: 'http://maps.google.com', bookingLink: 'https://evil.com' });
    const r = await ctx.call('POST', '/api/submissions', { cookie, form: bad.fd });
    assert.equal(r.status, 400);
    assert.deepEqual(Object.keys(r.body.error.fields).sort(),
      ['bookingLink', 'city', 'description', 'destinationName', 'googleMapsLink', 'latitude', 'longitude']);
    const cat = await ctx.call('POST', '/api/submissions', { cookie, form: ctx.gemForm({ categoryId: 42 }).fd });
    assert.equal(cat.status, 400);
    assert.ok(cat.body.error.fields.categoryId);
  });

  test('duplicate name + city (case and spaces ignored) against pending and published gems -> 409', async () => {
    const a = await ctx.newUser();
    const b = await ctx.newUser();
    const first = await ctx.call('POST', '/api/submissions', { cookie: a.cookie, form: ctx.gemForm({ city: 'Jeddah' }).fd });
    const name = first.body.destinationName;
    const dupPending = ctx.gemForm({ destinationName: `  ${name.toLowerCase()} `, city: 'JEDDAH' });
    const r = await ctx.call('POST', '/api/submissions', { cookie: b.cookie, form: dupPending.fd });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'DUPLICATE');
    await approve(first.body.submissionId);
    const r2 = await ctx.call('POST', '/api/submissions', { cookie: b.cookie, form: ctx.gemForm({ destinationName: name, city: 'Jeddah' }).fd });
    assert.equal(r2.status, 409, 'published gem');
  });

  test('guest 401, admin 403', async () => {
    assert.equal((await ctx.call('POST', '/api/submissions', { form: ctx.gemForm().fd })).status, 401);
    assert.equal((await ctx.call('POST', '/api/submissions', { cookie: adminCookie, form: ctx.gemForm().fd })).status, 403);
  });
});

describe('#22 GET, #23 PUT /submissions/:id and #9 GET /users/me/submissions', () => {
  test('owner and admin can read; others 403; unknown 404', async () => {
    const owner = await ctx.newUser();
    const other = await ctx.newUser();
    const s = await ctx.call('POST', '/api/submissions', { cookie: owner.cookie, form: ctx.gemForm().fd });
    const id = s.body.submissionId;
    assert.equal((await ctx.call('GET', `/api/submissions/${id}`, { cookie: owner.cookie })).status, 200);
    assert.equal((await ctx.call('GET', `/api/submissions/${id}`, { cookie: adminCookie })).status, 200);
    assert.equal((await ctx.call('GET', `/api/submissions/${id}`, { cookie: other.cookie })).status, 403);
    assert.equal((await ctx.call('GET', `/api/submissions/${id}`)).status, 401);
    assert.equal((await ctx.call('GET', '/api/submissions/99999999', { cookie: owner.cookie })).status, 404);
  });

  test('edit a rejected submission: back to pending; new image replaces the old file', async () => {
    const owner = await ctx.newUser();
    const s = await ctx.call('POST', '/api/submissions', { cookie: owner.cookie, form: ctx.gemForm().fd });
    const id = s.body.submissionId;
    const rej = await approve(id, 'rejected');
    assert.equal(rej.body.status, 'rejected');
    assert.ok(rej.body.reviewedBy && rej.body.reviewedAt);

    const edit = ctx.gemForm({ description: 'Updated description that is long enough.' },
      { data: ctx.PNG, type: 'image/png', name: 'n.png' });
    const r = await ctx.call('PUT', `/api/submissions/${id}`, { cookie: owner.cookie, form: edit.fd });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.status, 'pending');
    assert.equal(r.body.reviewedBy, null);
    assert.equal(r.body.description, 'Updated description that is long enough.');
    assert.notEqual(r.body.imageUrl, s.body.imageUrl);
    assert.equal(fs.existsSync(fileOf(s.body.imageUrl)), false, 'old image deleted');

    const other = await ctx.newUser();
    assert.equal((await ctx.call('PUT', `/api/submissions/${id}`, { cookie: other.cookie, form: ctx.gemForm({}, null).fd })).status, 403);
    assert.equal((await ctx.call('PUT', `/api/submissions/${id}`, { cookie: adminCookie, form: ctx.gemForm({}, null).fd })).status, 403);
    assert.equal((await ctx.call('PUT', '/api/submissions/99999999', { cookie: owner.cookie, form: ctx.gemForm({}, null).fd })).status, 404);
  });

  test('editing a published gem keeps the live destination unchanged until approval', async () => {
    const owner = await ctx.newUser();
    const s = await ctx.call('POST', '/api/submissions', { cookie: owner.cookie, form: ctx.gemForm().fd });
    const pub = await approve(s.body.submissionId);
    const destId = pub.body.destinationId;
    assert.ok(destId);
    const live = await ctx.call('GET', `/api/destinations/${destId}`);
    assert.equal(live.body.googleMapsLink, 'https://www.google.com/maps/search/?api=1&query=24.7,46.7', 'maps link built on publish');

    const newName = `${ctx.tag} Edited Gem`;
    const keepName = ctx.gemForm({ destinationName: s.body.destinationName }, null);
    const same = await ctx.call('PUT', `/api/submissions/${s.body.submissionId}`, { cookie: owner.cookie, form: keepName.fd });
    assert.equal(same.status, 200, 'its own published name is not a duplicate');
    const edit = ctx.gemForm({ destinationName: newName }, { data: ctx.PNG, type: 'image/png', name: 'e.png' });
    const r = await ctx.call('PUT', `/api/submissions/${s.body.submissionId}`, { cookie: owner.cookie, form: edit.fd });
    assert.equal(r.body.status, 'pending');
    assert.equal(fs.existsSync(fileOf(s.body.imageUrl)), true, 'old image still used by the live destination');
    assert.equal((await ctx.call('GET', `/api/destinations/${destId}`)).body.destinationName, s.body.destinationName, 'unchanged');

    const again = await approve(s.body.submissionId);
    assert.equal(again.body.destinationId, destId, 'same destination updated, not a new one');
    const after = await ctx.call('GET', `/api/destinations/${destId}`);
    assert.equal(after.body.destinationName, newName);
    assert.equal(after.body.imageUrl, r.body.imageUrl);
    assert.equal(fs.existsSync(fileOf(s.body.imageUrl)), false, 'replaced image removed after approval');
  });

  test('#9 own submissions with status filter', async () => {
    const owner = await ctx.newUser();
    const a = await ctx.call('POST', '/api/submissions', { cookie: owner.cookie, form: ctx.gemForm().fd });
    await ctx.call('POST', '/api/submissions', { cookie: owner.cookie, form: ctx.gemForm().fd });
    await approve(a.body.submissionId, 'rejected');
    const all = await ctx.call('GET', '/api/users/me/submissions', { cookie: owner.cookie });
    assert.equal(all.status, 200);
    assert.equal(all.body.total, 2);
    const rejected = await ctx.call('GET', '/api/users/me/submissions?status=rejected', { cookie: owner.cookie });
    assert.deepEqual(rejected.body.items.map((x) => x.submissionId), [a.body.submissionId]);
    assert.equal((await ctx.call('GET', '/api/users/me/submissions?status=bad', { cookie: owner.cookie })).status, 400);
    assert.equal((await ctx.call('GET', '/api/users/me/submissions', { cookie: adminCookie })).status, 403);
  });
});

describe('admin #24-#26, #29', () => {
  test('#24 stats', async () => {
    const r = await ctx.call('GET', '/api/admin/stats', { cookie: adminCookie });
    assert.equal(r.status, 200);
    for (const k of ['destinations', 'pendingSubmissions', 'users']) assert.equal(typeof r.body[k], 'number');
  });

  test('#25 queue: pending by default, oldest first; status filter', async () => {
    const r = await ctx.call('GET', '/api/admin/submissions?pageSize=50', { cookie: adminCookie });
    assert.equal(r.status, 200);
    assert.ok(r.body.items.every((s) => s.status === 'pending'));
    const dates = r.body.items.map((s) => Date.parse(s.submissionDate));
    assert.deepEqual(dates, [...dates].sort((a, b) => a - b));
    const approved = await ctx.call('GET', '/api/admin/submissions?status=approved', { cookie: adminCookie });
    assert.ok(approved.body.items.every((s) => s.status === 'approved'));
  });

  test('#26 decide only pending (409 NOT_PENDING), validates status, 404 unknown', async () => {
    const { cookie } = await ctx.newUser();
    const s = await ctx.call('POST', '/api/submissions', { cookie, form: ctx.gemForm().fd });
    assert.equal((await ctx.call('PATCH', `/api/admin/submissions/${s.body.submissionId}/status`,
      { cookie: adminCookie, body: { status: 'pending' } })).status, 400);
    const ok = await approve(s.body.submissionId);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.status, 'approved');
    const [[dest]] = await ctx.srv.pool.execute('SELECT submitted_by FROM destinations WHERE destination_id = ?', [ok.body.destinationId]);
    assert.equal(dest.submitted_by, s.body.userId);
    const twice = await approve(s.body.submissionId, 'rejected');
    assert.equal(twice.status, 409);
    assert.equal(twice.body.error.code, 'NOT_PENDING');
    assert.equal((await approve(99999999)).status, 404);
    assert.equal((await ctx.call('PATCH', `/api/admin/submissions/${s.body.submissionId}/status`,
      { cookie, body: { status: 'approved' } })).status, 403);
  });

  test('#26 two approvals at once publish exactly one destination', async () => {
    const { cookie } = await ctx.newUser();
    const s = await ctx.call('POST', '/api/submissions', { cookie, form: ctx.gemForm().fd });
    const results = await Promise.all([approve(s.body.submissionId), approve(s.body.submissionId)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const [[c]] = await ctx.srv.pool.execute('SELECT COUNT(*) AS n FROM destinations WHERE destination_name = ?', [s.body.destinationName]);
    assert.equal(Number(c.n), 1);
  });

  test('#29 read-only user list, paged, no password hashes', async () => {
    const r = await ctx.call('GET', '/api/admin/users?pageSize=2', { cookie: adminCookie });
    assert.equal(r.status, 200);
    assert.equal(r.body.items.length, 2);
    assert.ok(r.body.total >= 3);
    assert.equal(JSON.stringify(r.body).includes('password'), false);
    const { cookie } = await ctx.newUser();
    assert.equal((await ctx.call('GET', '/api/admin/users', { cookie })).status, 403);
  });
});
