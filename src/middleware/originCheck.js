'use strict';
/**
 * Same-origin check for state-changing requests (SDD §8 CSRF; plan G-5).
 * POST/PUT/PATCH/DELETE under /api must not come from another site. Browsers send an
 * Origin header on these requests; if it is present it must match this server's origin.
 * Requests without Origin (curl, tests, server-to-server) are allowed: the sameSite=lax
 * cookie already keeps a foreign site's form posts from carrying the session.
 */
const { errors } = require('../utils/errors');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originCheck(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next();
  const expected = `${req.protocol}://${req.get('host')}`;
  if (origin !== expected) return next(errors.forbidden('Request blocked: it did not come from this site'));
  next();
}

module.exports = { originCheck };
