'use strict';
/**
 * Destination Catalog endpoints #10-#13 (owners: Shahad, Gaida) and admin #27-#28 (Shaden).
 * Run alone: node --test tests/catalog.test.js
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createContext } = require('./helpers/api');
const { isGoogleMapsLink, isBookingLink, buildMapsLink } = require('../src/utils/mapsLink');

let ctx;
let adminCookie;

/** Publishes a fresh destination through the real submit + approve flow. */
async function publish(overrides = {}) {
  const { cookie } = await ctx.newUser();
  const { fd } = ctx.gemForm(overrides);
  const sub = await ctx.call('POST', '/api/submissions', { cookie, form: fd });
  assert.equal(sub.status, 201, JSON.stringify(sub.body));
  const ok = await ctx.call('PATCH', `/api/admin/submissions/${sub.body.submissionId}/status`, {
    cookie: adminCookie, body: { status: 'approved' },
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  return ok.body.destinationId;
}

before(async () => {
  ctx = await createContext();
  adminCookie = await ctx.login(ctx.ADMIN);
});
after(async () => { if (ctx) await ctx.cleanup(); });

describe('mapsLink utility', () => {
  test('allowed hosts only, https only', () => {
    assert.equal(isGoogleMapsLink('https://www.google.com/maps/place/X'), true);
    assert.equal(isGoogleMapsLink('https://maps.app.goo.gl/abc'), true);
    assert.equal(isGoogleMapsLink('https://goo.gl/maps/abc'), true);
    assert.equal(isGoogleMapsLink('http://maps.google.com/'), false);
    assert.equal(isGoogleMapsLink('https://www.google.com/search?q=x'), false);
    assert.equal(isGoogleMapsLink('https://evil.com/maps'), false);
    assert.equal(isBookingLink('https://www.booking.com/hotel/sa/x.html'), true);
    assert.equal(isBookingLink('https://booking.com.evil.com/'), false);
    assert.equal(buildMapsLink(null, 24.5, 46.25), 'https://www.google.com/maps/search/?api=1&query=24.5,46.25');
  });
});

describe('#10 GET /categories and #11 GET /cities', () => {
  test('4 fixed categories', async () => {
    const r = await ctx.call('GET', '/api/categories');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.map((c) => c.categoryName), ['Nature', 'Cafes', 'Parks', 'Cultural/Historical']);
  });
  test('sorted distinct cities', async () => {
    const r = await ctx.call('GET', '/api/cities');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, [...r.body].sort((a, b) => a.localeCompare(b)));
    assert.ok(r.body.includes('Riyadh'));
  });
});

describe('#12 GET /destinations', () => {
  test('page shape, defaults and card fields', async () => {
    const r = await ctx.call('GET', '/api/destinations');
    assert.equal(r.status, 200);
    assert.equal(r.body.page, 1);
    assert.equal(r.body.pageSize, 12);
    assert.ok(r.body.total >= 4);
    const card = r.body.items[0];
    for (const k of ['destinationId', 'destinationName', 'city', 'categoryId', 'categoryName', 'imageUrl', 'averageRating', 'reviewCount', 'isFavorite']) {
      assert.ok(k in card, k);
    }
  });

  test('keyword (full-text and short LIKE), city, category, sort and paging', async () => {
    const name = `${ctx.tag} Lantern Courtyard`;
    const id = await publish({ destinationName: name, city: `${ctx.tag}ville`, categoryId: 4,
      description: 'An old courtyard lit by brass lanterns every evening.' });

    const kw = await ctx.call('GET', `/api/destinations?q=${encodeURIComponent('lanterns courtyard')}`);
    assert.ok(kw.body.items.some((d) => d.destinationId === id), 'full-text match on name + description');
    const prefix = await ctx.call('GET', '/api/destinations?q=lantern');
    assert.ok(prefix.body.items.some((d) => d.destinationId === id), 'prefix match');
    const shortQ = await ctx.call('GET', `/api/destinations?q=${encodeURIComponent(ctx.tag.slice(0, 2))}`);
    assert.equal(shortQ.status, 200);
    const city = await ctx.call('GET', `/api/destinations?city=${ctx.tag}ville`);
    assert.deepEqual(city.body.items.map((d) => d.destinationId), [id]);
    const cat = await ctx.call('GET', `/api/destinations?city=${ctx.tag}ville&categoryId=1`);
    assert.equal(cat.body.total, 0);
    assert.deepEqual(cat.body.items, []);
    const cities = await ctx.call('GET', '/api/cities');
    assert.ok(cities.body.includes(`${ctx.tag}ville`));

    const newest = await ctx.call('GET', '/api/destinations?pageSize=50');
    const ids = newest.body.items.map((d) => d.destinationId);
    const created = await Promise.all(ids.map(async (x) => Date.parse((await ctx.call('GET', `/api/destinations/${x}`)).body.createdAt)));
    assert.deepEqual(created, [...created].sort((a, b) => b - a), 'newest first by default');
    assert.ok(ids.includes(id));
    const rating = await ctx.call('GET', '/api/destinations?sort=rating&pageSize=50');
    const ratings = rating.body.items.map((d) => d.averageRating);
    assert.deepEqual(ratings, [...ratings].sort((a, b) => b - a));
    const page2 = await ctx.call('GET', '/api/destinations?pageSize=1&page=2');
    assert.equal(page2.body.page, 2);
    assert.equal(page2.body.items.length, 1);
  });

  test('invalid query -> 400', async () => {
    const r = await ctx.call('GET', `/api/destinations?sort=bad&pageSize=500&q=${'x'.repeat(101)}`);
    assert.equal(r.status, 400);
    assert.ok(r.body.error.fields.sort && r.body.error.fields.pageSize && r.body.error.fields.q);
  });

  test('SQL-looking keywords are harmless', async () => {
    const r = await ctx.call('GET', `/api/destinations?q=${encodeURIComponent("') OR 1=1; -- +*\"")}`);
    assert.equal(r.status, 200);
  });
});

describe('#13 GET /destinations/:id', () => {
  test('details for a guest; 404 for unknown; 400 for a bad id', async () => {
    const r = await ctx.call('GET', '/api/destinations/2');
    assert.equal(r.status, 200);
    assert.equal(r.body.isFavorite, false);
    assert.equal(r.body.myReview, null);
    for (const k of ['description', 'latitude', 'longitude', 'googleMapsLink', 'bookingLink', 'createdAt']) assert.ok(k in r.body, k);
    assert.equal((await ctx.call('GET', '/api/destinations/99999999')).status, 404);
    assert.equal((await ctx.call('GET', '/api/destinations/abc')).status, 400);
  });

  test('isFavorite and myReview for a logged-in user', async () => {
    const { cookie } = await ctx.newUser();
    await ctx.call('POST', '/api/favorites', { cookie, body: { destinationId: 3 } });
    await ctx.call('POST', '/api/destinations/3/reviews', { cookie, body: { rating: 5 } });
    const r = await ctx.call('GET', '/api/destinations/3', { cookie });
    assert.equal(r.body.isFavorite, true);
    assert.equal(r.body.myReview.rating, 5);
  });
});

describe('#27 PUT and #28 DELETE /admin/destinations/:id', () => {
  test('admin edits fields and image; maps link is built when empty', async () => {
    const id = await publish();
    const { fd, values } = ctx.gemForm({ destinationName: `${ctx.tag} Renamed Spot`, bookingLink: 'https://www.booking.com/x' },
      { data: ctx.PNG, type: 'image/png', name: 'new.png' });
    const r = await ctx.call('PUT', `/api/admin/destinations/${id}`, { cookie: adminCookie, form: fd });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.destinationName, values.destinationName);
    assert.equal(r.body.bookingLink, 'https://www.booking.com/x');
    assert.match(r.body.imageUrl, /^\/uploads\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/);
    assert.equal(r.body.googleMapsLink, 'https://www.google.com/maps/search/?api=1&query=24.7,46.7');
    const img = await fetch(`${ctx.srv.base}${r.body.imageUrl}`);
    assert.equal(img.status, 200);

    const noImage = ctx.gemForm({ destinationName: `${ctx.tag} Renamed Again` }, null);
    const r2 = await ctx.call('PUT', `/api/admin/destinations/${id}`, { cookie: adminCookie, form: noImage.fd });
    assert.equal(r2.status, 200);
    assert.equal(r2.body.imageUrl, r.body.imageUrl, 'image kept when none is sent');
  });

  test('validation, bad links, unknown category, 404, and access rules', async () => {
    const id = await publish();
    const bad = ctx.gemForm({ description: 'short', googleMapsLink: 'https://evil.com/maps', latitude: 200 }, null);
    const r = await ctx.call('PUT', `/api/admin/destinations/${id}`, { cookie: adminCookie, form: bad.fd });
    assert.equal(r.status, 400);
    assert.ok(r.body.error.fields.description && r.body.error.fields.googleMapsLink && r.body.error.fields.latitude);
    const cat = ctx.gemForm({ categoryId: 99 }, null);
    assert.equal((await ctx.call('PUT', `/api/admin/destinations/${id}`, { cookie: adminCookie, form: cat.fd })).status, 400);
    const missing = ctx.gemForm({}, null);
    assert.equal((await ctx.call('PUT', '/api/admin/destinations/99999999', { cookie: adminCookie, form: missing.fd })).status, 404);
    const { cookie } = await ctx.newUser();
    assert.equal((await ctx.call('PUT', `/api/admin/destinations/${id}`, { cookie, form: ctx.gemForm({}, null).fd })).status, 403);
    assert.equal((await ctx.call('DELETE', `/api/admin/destinations/${id}`, { cookie })).status, 403);
    assert.equal((await ctx.call('DELETE', `/api/admin/destinations/${id}`)).status, 401);
  });

  test('duplicate name + city -> 409', async () => {
    const a = await publish();
    const b = await publish();
    const [[row]] = await ctx.srv.pool.execute('SELECT destination_name, city FROM destinations WHERE destination_id = ?', [a]);
    const dup = ctx.gemForm({ destinationName: ` ${row.destination_name.toUpperCase()} `, city: row.city }, null);
    const r = await ctx.call('PUT', `/api/admin/destinations/${b}`, { cookie: adminCookie, form: dup.fd });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'DUPLICATE');
  });

  test('delete cascades reviews and favorites; then 404', async () => {
    const id = await publish();
    const { cookie } = await ctx.newUser();
    await ctx.call('POST', `/api/destinations/${id}/reviews`, { cookie, body: { rating: 4 } });
    await ctx.call('POST', '/api/favorites', { cookie, body: { destinationId: id } });
    const r = await ctx.call('DELETE', `/api/admin/destinations/${id}`, { cookie: adminCookie });
    assert.equal(r.status, 204);
    const [[c]] = await ctx.srv.pool.execute(
      'SELECT (SELECT COUNT(*) FROM reviews WHERE destination_id = ?) AS r, (SELECT COUNT(*) FROM bookmarks WHERE destination_id = ?) AS b',
      [id, id]
    );
    assert.deepEqual([Number(c.r), Number(c.b)], [0, 0]);
    assert.equal((await ctx.call('GET', `/api/destinations/${id}`)).status, 404);
    assert.equal((await ctx.call('DELETE', `/api/admin/destinations/${id}`, { cookie: adminCookie })).status, 404);
  });
});
