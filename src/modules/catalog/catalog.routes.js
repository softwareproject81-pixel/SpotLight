'use strict';
/**
 * Destination Catalog module: routes (SDD §4.3). Owner(s): Shahad, Gaida; admin routes Shaden (review: Shahad).
 * Rule: a route line names only the path, the middleware chain and ONE controller function.
 * Paths are relative to /api (app.js mounts this router there).
 *
 * Endpoints this router will own (plan Step 5; contract: docs/spotlight_openapi.yaml):
 *   #10 GET    /categories                  (none)
 *   #11 GET    /cities                      (none)
 *   #12 GET    /destinations                v (q, city, categoryId, sort, page, pageSize)
 *   #13 GET    /destinations/:id            v
 *   #27 PUT    /admin/destinations/:id      auth, admin, img, v
 *   #28 DELETE /admin/destinations/:id      auth, admin
 * Keyword search: run MATCH ... AGAINST on destinations d, then join v_destination_summary
 * on destination_id (MATCH on the view fails with MySQL error 1214, plan G-1).
 *
 * Middleware: auth = requireAuth, user = requireRole('user'), admin = requireRole('admin')
 * (middleware/auth.js), v = validate(schema) (middleware/validate.js), img = upload (middleware/upload.js).
 * Phase 0: no endpoints yet. Unknown paths fall through to the /api 404 handler.
 */
const express = require('express');
// const { validate } = require('../../middleware/validate');
// const controller = require('./catalog.controller');

const router = express.Router();

module.exports = router;
