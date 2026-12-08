/**
 * Redirect-target check for ?next= (login / sign-up). Prevents open redirects (SDD §8).
 * No DOM access, so the tests can import it in Node (tests/safeRedirect.test.js).
 *
 * Accepted: a path on this site, such as "/explore.html?city=Riyadh#top".
 * Rejected (the fallback is returned instead):
 *  - anything that is not a string starting with exactly one "/"
 *    ("https://evil.com", "//evil.com", "evil.com", "javascript:...")
 *  - backslashes and control characters (tab, newline...), which browsers strip or
 *    read as "/" and so turn "/\t/evil.com" or "/\\evil.com" into "//evil.com"
 *  - anything that, once resolved like the browser does, leaves this site
 */
const BASE = 'https://spotlight.invalid';
const MAX_LENGTH = 2048;

export function safeNext(value, fallback = '/') {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_LENGTH) return fallback;
  if (/[\u0000-\u001F\u007F-\u009F\\]/.test(value)) return fallback;
  if (value[0] !== '/' || value[1] === '/') return fallback;
  let url;
  try {
    url = new URL(value, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;
  return url.pathname + url.search + url.hash;
}
