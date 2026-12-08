'use strict';
/**
 * Reviews endpoints #8, #14-#17 (owner: Basmalh) and Favorites #18-#20 (owner: Dina).
 * Run alone: node --test tests/reviews.test.js
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./helpers/api');

let ctx;
let adminCookie;
let destId;

before(async () => {
  ctx = await createContext();
  adminCookie = await ctx.login(ctx.ADMIN);
  // A destination of our own, so averages are predictable
  const { cookie } = await ctx.newUser();
  const sub = await ctx.call('POST', '/api/submissions', { cookie, form: ctx.gemForm().fd });
  const ok = await ctx.call('PATCH', `/api/admin/submissions/${sub.body.submissionId}/status`, {
    cookie: adminCookie, body: { status: 'approved' },
  });
  destId = ok.body.destinationId;
});
after(async () => { if (ctx) await ctx.cleanup(); });

describe('reviews', () => {
  test('#15 create returns the review and the new average; second review -> 409', async () => {
    const a = await ctx.newUser();
    const b = await ctx.newUser();
    const r1 = await ctx.call('POST', `/api/destinations/${destId}/reviews`, { cookie: a.cookie, body: { rating: 5, comment: '  Lovely  ' } });
    assert.equal(r1.status, 201);
    assert.equal(r1.body.review.rating, 5);
    assert.equal(r1.body.review.comment, 'Lovely');
    assert.equal(r1.body.review.username, a.user.username);
    assert.deepEqual([r1.body.averageRating, r1.body.reviewCount], [5, 1]);
    const r2 = await ctx.call('POST', `/api/destinations/${destId}/reviews`, { cookie: b.cookie, body: { rating: 2 } });
    assert.equal(r2.body.review.comment, null);
    assert.deepEqual([r2.body.averageRating, r2.body.reviewCount], [3.5, 2]);
    const again = await ctx.call('POST', `/api/destinations/${destId}/reviews`, { cookie: a.cookie, body: { rating: 1 } });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'ALREADY_REVIEWED');
  });

  test('#15 rules: rating 1-5 required, comment <= 1000, guest 401, admin 403, unknown destination 404', async () => {
    const { cookie } = await ctx.newUser();
    for (const body of [{}, { rating: 0 }, { rating: 6 }, { rating: 3.5 }, { rating: 3, comment: 'x'.repeat(1001) }]) {
      const r = await ctx.call('POST', `/api/destinations/${destId}/reviews`, { cookie, body });
      assert.equal(r.status, 400, JSON.stringify(body));
    }
    assert.equal((await ctx.call('POST', `/api/destinations/${destId}/reviews`, { body: { rating: 3 } })).status, 401);
    assert.equal((await ctx.call('POST', `/api/destinations/${destId}/reviews`, { cookie: adminCookie, body: { rating: 3 } })).status, 403);
    assert.equal((await ctx.call('POST', '/api/destinations/99999999/reviews', { cookie, body: { rating: 3 } })).status, 404);
  });

  test('#14 list newest first, public, paged; 404 for unknown destination', async () => {
    const r = await ctx.call('GET', `/api/destinations/${destId}/reviews`);
    assert.equal(r.status, 200);
    assert.ok(r.body.total >= 2);
    const dates = r.body.items.map((x) => Date.parse(x.reviewDate));
    assert.deepEqual(dates, [...dates].sort((a, b) => b - a));
    assert.equal((await ctx.call('GET', '/api/destinations/99999999/reviews')).status, 404);
  });

  test('#16 owner edits (updatedAt set); others 403; admin 403; unknown 404', async () => {
    const owner = await ctx.newUser();
    const other = await ctx.newUser();
    const c = await ctx.call('POST', `/api/destinations/${destId}/reviews`, { cookie: owner.cookie, body: { rating: 1 } });
    const id = c.body.review.reviewId;
    const r = await ctx.call('PUT', `/api/reviews/${id}`, { cookie: owner.cookie, body: { rating: 4, comment: 'Better now' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.review.rating, 4);
    assert.ok(r.body.review.updatedAt);
    assert.ok('averageRating' in r.body && 'reviewCount' in r.body);
    assert.equal((await ctx.call('PUT', `/api/reviews/${id}`, { cookie: other.cookie, body: { rating: 1 } })).status, 403);
    assert.equal((await ctx.call('PUT', `/api/reviews/${id}`, { cookie: adminCookie, body: { rating: 1 } })).status, 403);
    assert.equal((await ctx.call('PUT', '/api/reviews/99999999', { cookie: owner.cookie, body: { rating: 1 } })).status, 404);
  });

  test('#17 owner or admin deletes; others 403', async () => {
    const owner = await ctx.newUser();
    const other = await ctx.newUser();
    const mk = async () => (await ctx.call('POST', `/api/destinations/${destId}/reviews`, { cookie: owner.cookie, body: { rating: 3 } })).body.review.reviewId;
    const id1 = await mk();
    assert.equal((await ctx.call('DELETE', `/api/reviews/${id1}`, { cookie: other.cookie })).status, 403);
    assert.equal((await ctx.call('DELETE', `/api/reviews/${id1}`, { cookie: owner.cookie })).status, 204);
    assert.equal((await ctx.call('DELETE', `/api/reviews/${id1}`, { cookie: owner.cookie })).status, 404);
    const id2 = await mk();
    assert.equal((await ctx.call('DELETE', `/api/reviews/${id2}`, { cookie: adminCookie })).status, 204, 'admin moderation');
  });

  test('#8 GET /users/me/reviews lists own reviews with destination name and image', async () => {
    const u = await ctx.newUser();
    await ctx.call('POST', `/api/destinations/${destId}/reviews`, { cookie: u.cookie, body: { rating: 4 } });
    const r = await ctx.call('GET', '/api/users/me/reviews', { cookie: u.cookie });
    assert.equal(r.status, 200);
    assert.equal(r.body.total, 1);
    assert.equal(r.body.items[0].destinationId, destId);
    assert.ok(r.body.items[0].destinationName && r.body.items[0].imageUrl);
    assert.equal((await ctx.call('GET', '/api/users/me/reviews')).status, 401);
    assert.equal((await ctx.call('GET', '/api/users/me/reviews', { cookie: adminCookie })).status, 403);
  });
});

describe('favorites', () => {
  test('#19 save, duplicate 409, unknown 404; #18 list; #20 remove', async () => {
    const { cookie } = await ctx.newUser();
    const add = await ctx.call('POST', '/api/favorites', { cookie, body: { destinationId: destId } });
    assert.equal(add.status, 201);
    const dup = await ctx.call('POST', '/api/favorites', { cookie, body: { destinationId: destId } });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'ALREADY_SAVED');
    assert.equal((await ctx.call('POST', '/api/favorites', { cookie, body: { destinationId: 99999999 } })).status, 404);
    assert.equal((await ctx.call('POST', '/api/favorites', { cookie, body: {} })).status, 400);

    await ctx.call('POST', '/api/favorites', { cookie, body: { destinationId: 1 } });
    const list = await ctx.call('GET', '/api/favorites', { cookie });
    assert.equal(list.status, 200);
    assert.equal(list.body.total, 2);
    assert.equal(list.body.items[0].destinationId, 1, 'newest saved first');
    assert.ok(list.body.items.every((d) => d.isFavorite === true));

    assert.equal((await ctx.call('DELETE', `/api/favorites/${destId}`, { cookie })).status, 204);
    assert.equal((await ctx.call('DELETE', `/api/favorites/${destId}`, { cookie })).status, 404);
    assert.equal((await ctx.call('GET', '/api/favorites', { cookie })).body.total, 1);
  });

  test('guests 401, admins 403', async () => {
    assert.equal((await ctx.call('GET', '/api/favorites')).status, 401);
    assert.equal((await ctx.call('POST', '/api/favorites', { cookie: adminCookie, body: { destinationId: destId } })).status, 403);
    assert.equal((await ctx.call('DELETE', `/api/favorites/${destId}`, { cookie: adminCookie })).status, 403);
  });
});
