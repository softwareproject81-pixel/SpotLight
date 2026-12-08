'use strict';
/**
 * Submissions and Moderation module: routes (SDD §4.3). Owner(s): Shaden.
 * Rule: a route line names only the path, the middleware chain and ONE controller function.
 * Paths are relative to /api (app.js mounts this router there).
 *
 * Endpoints this router will own (plan Step 5; contract: docs/spotlight_openapi.yaml):
 *   #9  GET   /users/me/submissions                    auth, user
 *   #21 POST  /submissions                             auth, user, img, v
 *   #22 GET   /submissions/:submissionId               auth, owner or admin
 *   #23 PUT   /submissions/:submissionId               auth, user, img, v, owner
 *   #24 GET   /admin/stats                             auth, admin
 *   #25 GET   /admin/submissions                       auth, admin, v
 *   #26 PATCH /admin/submissions/:submissionId/status  auth, admin, v
 *   #29 GET   /admin/users                             auth, admin, v
 *
 * Middleware: auth = requireAuth, user = requireRole('user'), admin = requireRole('admin')
 * (middleware/auth.js), v = validate(schema) (middleware/validate.js), img = upload (middleware/upload.js).
 * Phase 0: no endpoints yet. Unknown paths fall through to the /api 404 handler.
 */
const express = require('express');
// const { validate } = require('../../middleware/validate');
// const controller = require('./submissions.controller');

const router = express.Router();

module.exports = router;
