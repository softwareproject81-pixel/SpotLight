'use strict';
/**
 * requireAuth and requireRole(role) (SDD §4.4, §8; plan Step 6).
 * Owner: Accounts and Access module (Yumna).
 *   requireAuth:       no req.session.userId -> 401 UNAUTHORIZED
 *   requireRole(role): req.session.role !== role -> 403 FORBIDDEN (use after requireAuth)
 * Ownership ("owner" in the routes files) is checked in the services, because it needs the row.
 */
const { errors } = require('../utils/errors');

function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) return next(errors.unauthorized());
  next();
}

function requireRole(...roles) {
  return function requireRoleMiddleware(req, res, next) {
    if (!req.session || !req.session.userId) return next(errors.unauthorized());
    if (!roles.includes(req.session.role)) return next(errors.forbidden());
    next();
  };
}

/** The logged-in user as { userId, role }, or null for a guest. */
function currentUser(req) {
  if (!req.session || !req.session.userId) return null;
  return { userId: req.session.userId, role: req.session.role };
}

module.exports = { requireAuth, requireRole, currentUser };
