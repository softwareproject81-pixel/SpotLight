'use strict';
/**
 * Reviews and Favorites module: controllers (SDD §4.2).
 * Read the request, call ONE service function, send the OpenAPI status and body. No SQL here.
 */
const service = require('./reviews.service');
const { pageParams } = require('../../utils/paginate');
const { currentUser } = require('../../middleware/auth');

async function listMyReviews(req, res) {
  res.json(await service.listForUser(req.session.userId, pageParams(req.validated.query)));
}

async function listForDestination(req, res) {
  res.json(await service.listForDestination(req.validated.params.id, pageParams(req.validated.query)));
}

async function createReview(req, res) {
  res.status(201).json(await service.createReview(req.session.userId, req.validated.params.id, req.validated.body));
}

async function updateReview(req, res) {
  res.json(await service.updateReview(req.validated.params.reviewId, currentUser(req), req.validated.body));
}

async function deleteReview(req, res) {
  await service.deleteReview(req.validated.params.reviewId, currentUser(req));
  res.status(204).end();
}

async function listFavorites(req, res) {
  res.json(await service.listFavorites(req.session.userId, pageParams(req.validated.query)));
}

async function addFavorite(req, res) {
  res.status(201).json(await service.addFavorite(req.session.userId, req.validated.body.destinationId));
}

async function removeFavorite(req, res) {
  await service.removeFavorite(req.session.userId, req.validated.params.destinationId);
  res.status(204).end();
}

module.exports = {
  listMyReviews, listForDestination, createReview, updateReview, deleteReview,
  listFavorites, addFavorite, removeFavorite,
};
