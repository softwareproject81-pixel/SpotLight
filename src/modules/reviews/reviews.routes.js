'use strict';
/**
 * Reviews and Favorites module: routes (SDD §4.3). Owner(s): Basmalh (reviews), Dina (favorites).
 * Rule: a route line names only the path, the middleware chain and ONE controller function.
 * Paths are relative to /api (app.js mounts this router there).
 *
 *   #8  GET    /users/me/reviews            auth, user
 *   #14 GET    /destinations/:id/reviews    v
 *   #15 POST   /destinations/:id/reviews    auth, user, v
 *   #16 PUT    /reviews/:reviewId           auth, user, v, owner (service)
 *   #17 DELETE /reviews/:reviewId           auth, owner or admin (service)
 *   #18 GET    /favorites                   auth, user
 *   #19 POST   /favorites                   auth, user, v
 *   #20 DELETE /favorites/:destinationId    auth, user
 */
const express = require('express');
const { validate } = require('../../middleware/validate');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { MAX_PAGE_SIZE } = require('../../utils/paginate');
const controller = require('./reviews.controller');

const router = express.Router();

const user = [requireAuth, requireRole('user')];
const id = (label) => ({ type: 'int', required: true, min: 1, label });
const paging = { query: {
  page: { type: 'int', min: 1, default: 1 },
  pageSize: { type: 'int', min: 1, max: MAX_PAGE_SIZE, default: 12 },
} };
const reviewBody = {
  rating: { type: 'int', required: true, min: 1, max: 5, label: 'Rating' },
  comment: { type: 'string', maxLength: 1000, label: 'Comment' },
};

router.get('/users/me/reviews', ...user, validate(paging), controller.listMyReviews);

router.get('/destinations/:id/reviews', validate({ params: { id: id('id') }, ...paging }), controller.listForDestination);
router.post('/destinations/:id/reviews', ...user, validate({ params: { id: id('id') }, body: reviewBody }), controller.createReview);
router.put('/reviews/:reviewId', ...user, validate({ params: { reviewId: id('reviewId') }, body: reviewBody }), controller.updateReview);
router.delete('/reviews/:reviewId', requireAuth, validate({ params: { reviewId: id('reviewId') } }), controller.deleteReview);

router.get('/favorites', ...user, validate(paging), controller.listFavorites);
router.post('/favorites', ...user, validate({ body: { destinationId: id('destinationId') } }), controller.addFavorite);
router.delete('/favorites/:destinationId', ...user, validate({ params: { destinationId: id('destinationId') } }), controller.removeFavorite);

module.exports = router;
