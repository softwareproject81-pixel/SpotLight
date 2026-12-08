'use strict';
/**
 * requireAuth and requireRole(role) (SDD §4.4; plan Step 6).
 * Owner: Accounts and Access module (Yumna). Not part of Phase 0.
 *   requireAuth:       no req.session.userId -> 401 UNAUTHORIZED
 *   requireRole(role): req.session.role !== role -> 403 FORBIDDEN
 */
module.exports = {};
