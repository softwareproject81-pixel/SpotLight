'use strict';
/**
 * Reviews and Favorites module: services (SDD §4.2, §5.2).
 * Business rules only, no req/res. Throws AppError codes from utils/errors.js.
 *  - one review per user per destination (409 ALREADY_REVIEWED)
 *  - only the owner edits a review; the owner or an admin deletes it (FR-12, FR-22)
 *  - one favorite per user per destination (409 ALREADY_SAVED)
 */
const repo = require('./reviews.repository');
const catalog = require('../catalog/catalog.service');
const { errors } = require('../../utils/errors');
const { pageResult } = require('../../utils/paginate');

const isDuplicateKey = (err) => err && (err.errno === 1062 || err.code === 'ER_DUP_ENTRY');

async function withSummary(reviewId) {
  const review = await repo.findReview(reviewId);
  return { review, ...(await repo.ratingSummary(review.destinationId)) };
}

async function listForDestination(destinationId, { page, pageSize, limit, offset }) {
  await catalog.assertDestinationExists(destinationId);
  const { items, total } = await repo.listForDestination(destinationId, { limit, offset });
  return pageResult(items, total, page, pageSize);
}

async function listForUser(userId, { page, pageSize, limit, offset }) {
  const { items, total } = await repo.listForUser(userId, { limit, offset });
  return pageResult(items, total, page, pageSize);
}

async function createReview(userId, destinationId, { rating, comment }) {
  await catalog.assertDestinationExists(destinationId);
  if (await repo.hasReviewed(userId, destinationId)) throw errors.alreadyReviewed();
  let reviewId;
  try {
    reviewId = await repo.createReview({ userId, destinationId, rating, comment: comment || null });
  } catch (err) {
    if (isDuplicateKey(err)) throw errors.alreadyReviewed(); // two requests at once
    throw err;
  }
  return withSummary(reviewId);
}

async function findOwnedReview(reviewId, user, { adminAllowed }) {
  const review = await repo.findReview(reviewId);
  if (!review) throw errors.notFound('Review not found');
  const isOwner = review.userId === user.userId;
  if (!isOwner && !(adminAllowed && user.role === 'admin')) throw errors.forbidden('You can only change your own review');
  return review;
}

async function updateReview(reviewId, user, { rating, comment }) {
  await findOwnedReview(reviewId, user, { adminAllowed: false });
  await repo.updateReview(reviewId, { rating, comment: comment || null });
  return withSummary(reviewId);
}

async function deleteReview(reviewId, user) {
  await findOwnedReview(reviewId, user, { adminAllowed: true });
  await repo.deleteReview(reviewId);
}

async function listFavorites(userId, { page, pageSize, limit, offset }) {
  const { items, total } = await repo.listFavorites(userId, { limit, offset });
  return pageResult(items, total, page, pageSize);
}

async function addFavorite(userId, destinationId) {
  await catalog.assertDestinationExists(destinationId);
  if (await repo.isSaved(userId, destinationId)) throw errors.alreadySaved();
  try {
    await repo.addFavorite(userId, destinationId);
  } catch (err) {
    if (isDuplicateKey(err)) throw errors.alreadySaved();
    throw err;
  }
  return { destinationId, isFavorite: true };
}

async function removeFavorite(userId, destinationId) {
  if (!(await repo.removeFavorite(userId, destinationId))) throw errors.notFound('This destination is not in your favorites');
}

module.exports = {
  listForDestination, listForUser, createReview, updateReview, deleteReview,
  listFavorites, addFavorite, removeFavorite,
};
