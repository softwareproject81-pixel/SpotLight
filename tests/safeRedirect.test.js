'use strict';
/**
 * Regression tests for the login / sign-up ?next= redirect check (public/js/safeRedirect.js).
 * Open redirect: /login.html?next=/%09/evil.com used to send the user to evil.com after login,
 * because browsers strip the tab and read "//evil.com" as another site.
 * Each rejected value is also resolved the way the browser would, to prove it would leave the site.
 */
const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SITE = 'http://localhost:3000';
let safeNext;

before(async () => {
  // The browser module is ESM in a CommonJS package; load its source as an ES module
  // (it has no imports) so Node doesn't print a "reparsing as ES module" warning.
  const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'safeRedirect.js'), 'utf8');
  ({ safeNext } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`));
});

/** Where the browser would actually go for this ?next= value. */
const landsOn = (value) => new URL(value, SITE).origin;

describe('safeNext: login redirect target', () => {
  test('rejects external and protocol-relative URLs', () => {
    for (const bad of [
      'https://evil.com', 'http://evil.com/login', 'HTTPS://EVIL.COM', '//evil.com', '//evil.com/path',
      '///evil.com', 'evil.com', 'www.evil.com/x', 'javascript:alert(1)', 'JavaScript:alert(1)',
      'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', 'mailto:a@evil.com',
    ]) {
      assert.equal(safeNext(bad), '/', `should reject ${JSON.stringify(bad)}`);
    }
  });

  test('rejects paths that browsers turn into another site (tab, newline, backslash)', () => {
    const tricks = [
      '/\t/evil.com', '/\n/evil.com', '/\r/evil.com', '/\r\n/evil.com', '\t//evil.com',
      '/\\evil.com', '\\\\evil.com', '/\\/evil.com', '/ \t/evil.com',
      ' /evil', '/\u0000/evil.com', '/\u007f/evil.com',
    ];
    for (const bad of tricks) {
      assert.equal(safeNext(bad), '/', `should reject ${JSON.stringify(bad)}`);
    }
    // The reported attack really does leave the site when not blocked.
    assert.equal(landsOn('/\t/evil.com'), 'http://evil.com');
    assert.equal(landsOn('/\\evil.com'), 'http://evil.com');
  });

  test('the decoded value of ?next=/%09/evil.com is rejected', () => {
    const next = new URLSearchParams('next=/%09/evil.com').get('next');
    assert.equal(safeNext(next), '/');
  });

  test('rejects empty, missing, non-string and overly long values', () => {
    for (const bad of [undefined, null, '', 0, 42, {}, ['/explore.html'], `/${'a'.repeat(3000)}`]) {
      assert.equal(safeNext(bad), '/');
    }
  });

  test('uses the given fallback when the value is rejected', () => {
    assert.equal(safeNext('//evil.com', '/profile.html'), '/profile.html');
    assert.equal(safeNext(null, '/explore.html'), '/explore.html');
  });

  test('accepts internal paths with query and hash unchanged', () => {
    for (const good of [
      '/', '/explore.html', '/explore.html?q=cafe&city=Riyadh&page=2', '/destination.html?id=3#my-review',
      '/profile.html?tab=submissions', '/admin/submissions.html?id=5', '/submit.html?id=12',
      '/explore.html?q=%D9%85%D9%82%D9%87%D9%89',
    ]) {
      assert.equal(safeNext(good), good, `should keep ${JSON.stringify(good)}`);
      assert.equal(landsOn(safeNext(good)), SITE);
    }
  });

  test('accepted paths always stay on this site', () => {
    for (const odd of ['/%2F/evil.com', '/./evil.com', '/../evil.com', '/@evil.com', '/:evil.com']) {
      const out = safeNext(odd);
      assert.equal(landsOn(out), SITE, `${JSON.stringify(odd)} -> ${out}`);
      assert.ok(out.startsWith('/') && !out.startsWith('//'), `${JSON.stringify(odd)} -> ${out}`);
    }
  });
});
