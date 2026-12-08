'use strict';
/**
 * Destination Catalog module: routes (SDD §4.3). Owner(s): Shahad, Gaida; admin routes Shaden (review: Shahad).
 * Rule: a route line names only the path, the middleware chain and ONE controller function.
 * Paths are relative to /api (app.js mounts this router there).
 *
 *   #10 GET    /categories                  (none)
 *   #11 GET    /cities                      (none)
 *   #12 GET    /destinations                v (q, city, categoryId, sort, page, pageSize)
 *   #13 GET    /destinations/:id            v
 *   #27 PUT    /admin/destinations/:id      auth, admin, img, v
 *   #28 DELETE /admin/destinations/:id      auth, admin
 */
const express = require('express');
const { validate } = require('../../middleware/validate');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { uploadImage } = require('../../middleware/upload');
const { gemBody } = require('../../utils/gemForm');
const { MAX_PAGE_SIZE } = require('../../utils/paginate');
const controller = require('./catalog.controller');

const router = express.Router();

const idParam = { id: { type: 'int', required: true, min: 1, label: 'id' } };
const admin = [requireAuth, requireRole('admin')];

router.get('/categories', controller.listCategories);
router.get('/cities', controller.listCities);
router.get('/destinations', validate({ query: {
  q: { type: 'string', maxLength: 100, label: 'Keyword' },
  city: { type: 'string', maxLength: 100, label: 'City' },
  categoryId: { type: 'int', min: 1, label: 'Category' },
  sort: { type: 'enum', values: ['newest', 'rating'], default: 'newest' },
  page: { type: 'int', min: 1, default: 1 },
  pageSize: { type: 'int', min: 1, max: MAX_PAGE_SIZE, default: 12 },
} }), controller.listDestinations);
router.get('/destinations/:id', validate({ params: idParam }), controller.getDestination);

router.put('/admin/destinations/:id', ...admin, uploadImage,
  validate({ params: idParam, body: gemBody }), controller.adminUpdateDestination);
router.delete('/admin/destinations/:id', ...admin, validate({ params: idParam }), controller.adminDeleteDestination);

module.exports = router;
