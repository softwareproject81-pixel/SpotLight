'use strict';
/**
 * Accounts and Access module: routes (SDD §4.3). Owner(s): Yumna.
 * Rule: a route line names only the path, the middleware chain and ONE controller function.
 * Paths are relative to /api (app.js mounts this router there).
 *
 * Endpoints this router will own (plan Step 5; contract: docs/spotlight_openapi.yaml):
 *   #1 POST /auth/register          v
 *   #2 POST /auth/login             rate limit, v
 *   #3 POST /auth/logout            auth
 *   #4 GET  /auth/me                (401 when guest)
 *   #5 GET  /users/me               auth
 *   #6 PUT  /users/me               auth, v
 *   #7 PUT  /users/me/password      auth, v
 *
 * Middleware: auth = requireAuth, user = requireRole('user'), admin = requireRole('admin')
 * (middleware/auth.js), v = validate(schema) (middleware/validate.js), img = upload (middleware/upload.js).
 * Phase 0: no endpoints yet. Unknown paths fall through to the /api 404 handler.
 */
const express = require('express');
// const { validate } = require('../../middleware/validate');
// const controller = require('./accounts.controller');

const router = express.Router();

module.exports = router;
