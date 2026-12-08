'use strict';
/**
 * Reviews and Favorites module: routes (SDD §4.3). Owner(s): Basmalh (reviews), Dina (favorites).
 * Rule: a route line names only the path, the middleware chain and ONE controller function.
 * Paths are relative to /api (app.js mounts this router there).
 *
 * Endpoints this router will own (plan Step 5; contract: docs/spotlight_openapi.yaml):
 *   #8  GET    /users/me/reviews            auth, user
 *   #14 GET    /destinations/:id/reviews    v
 *   #15 POST   /destinations/:id/reviews    auth, user, v
 *   #16 PUT    /reviews/:reviewId           auth, user, v, owner
 *   #17 DELETE /reviews/:reviewId           auth, owner or admin
 *   #18 GET    /favorites                   auth, user
 *   #19 POST   /favorites                   auth, user, v
 *   #20 DELETE /favorites/:destinationId    auth, user
 *
 * Middleware: auth = requireAuth, user = requireRole('user'), admin = requireRole('admin')
 * (middleware/auth.js), v = validate(schema) (middleware/validate.js), img = upload (middleware/upload.js).
 * Phase 0: no endpoints yet. Unknown paths fall through to the /api 404 handler.
 */
const express = require('express');
// const { validate } = require('../../middleware/validate');
// const controller = require('./reviews.controller');

const router = express.Router();

module.exports = router;
