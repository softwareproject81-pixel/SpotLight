'use strict';
/**
 * Submissions and Moderation module: routes (SDD §4.3). Owner(s): Shaden.
 * Rule: a route line names only the path, the middleware chain and ONE controller function.
 * Paths are relative to /api (app.js mounts this router there).
 *
 *   #9  GET   /users/me/submissions                    auth, user
 *   #21 POST  /submissions                             auth, user, img, v
 *   #22 GET   /submissions/:submissionId               auth, owner or admin (service)
 *   #23 PUT   /submissions/:submissionId               auth, user, img, v, owner (service)
 *   #24 GET   /admin/stats                             auth, admin
 *   #25 GET   /admin/submissions                       auth, admin, v
 *   #26 PATCH /admin/submissions/:submissionId/status  auth, admin, v
 *   #29 GET   /admin/users                             auth, admin, v
 */
const express = require('express');
const { validate } = require('../../middleware/validate');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { uploadImage } = require('../../middleware/upload');
const { gemBody } = require('../../utils/gemForm');
const { MAX_PAGE_SIZE } = require('../../utils/paginate');
const controller = require('./submissions.controller');

const router = express.Router();

const user = [requireAuth, requireRole('user')];
const admin = [requireAuth, requireRole('admin')];
const STATUSES = ['pending', 'approved', 'rejected'];
const pageQuery = {
  page: { type: 'int', min: 1, default: 1 },
  pageSize: { type: 'int', min: 1, max: MAX_PAGE_SIZE, default: 12 },
};
const submissionParam = { submissionId: { type: 'int', required: true, min: 1, label: 'submissionId' } };

router.get('/users/me/submissions', ...user,
  validate({ query: { status: { type: 'enum', values: STATUSES }, ...pageQuery } }), controller.listMySubmissions);

router.post('/submissions', ...user, uploadImage, validate({ body: gemBody }), controller.createSubmission);
router.get('/submissions/:submissionId', requireAuth, validate({ params: submissionParam }), controller.getSubmission);
router.put('/submissions/:submissionId', ...user, uploadImage,
  validate({ params: submissionParam, body: gemBody }), controller.updateSubmission);

router.get('/admin/stats', ...admin, controller.stats);
router.get('/admin/submissions', ...admin,
  validate({ query: { status: { type: 'enum', values: STATUSES, default: 'pending' }, ...pageQuery } }),
  controller.listForModeration);
router.patch('/admin/submissions/:submissionId/status', ...admin,
  validate({ params: submissionParam, body: { status: { type: 'enum', required: true, values: ['approved', 'rejected'] } } }),
  controller.decide);
router.get('/admin/users', ...admin, validate({ query: pageQuery }), controller.listUsers);

module.exports = router;
