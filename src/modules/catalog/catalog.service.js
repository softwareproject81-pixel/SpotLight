'use strict';
/**
 * Destination Catalog module: services (SDD §4.2, §5.2).
 * Business rules only, no req/res. Throws AppError codes from utils/errors.js.
 * Also offers the shared gem rules (category exists, duplicate check, image clean-up)
 * that the Submissions module uses.
 */
const repo = require('./catalog.repository');
const { errors } = require('../../utils/errors');
const { buildMapsLink } = require('../../utils/mapsLink');
const { saveImage, deleteImage } = require('../../middleware/upload');
const { pageResult } = require('../../utils/paginate');

const DUPLICATE_MESSAGE = 'A gem with this name already exists or is pending in this city';

function listCategories() {
  return repo.listCategories();
}

function listCities() {
  return repo.listCities();
}

async function searchDestinations({ q, city, categoryId, sort, page, pageSize, limit, offset }, userId) {
  const { items, total } = await repo.searchDestinations({ q, city, categoryId, sort, limit, offset, userId: userId || 0 });
  return pageResult(items, total, page, pageSize);
}

/** Details with isFavorite and myReview for the current user (both empty for guests). */
async function getDestination(destinationId, userId) {
  const detail = await repo.findDestination(destinationId, userId || 0);
  if (!detail) throw errors.notFound('This place is not available');
  detail.myReview = userId ? await repo.findReviewBy(destinationId, userId) : null;
  return detail;
}

async function assertDestinationExists(destinationId) {
  if (!(await repo.destinationExists(destinationId))) throw errors.notFound('This place is not available');
}

async function assertCategoryExists(categoryId) {
  if (!(await repo.categoryExists(categoryId))) throw errors.validation({ categoryId: 'Choose one of the listed categories' });
}

async function assertNotDuplicate(values, exclude) {
  if (await repo.isDuplicateGem(values, exclude)) {
    throw errors.duplicate(DUPLICATE_MESSAGE, { destinationName: DUPLICATE_MESSAGE });
  }
}

/** Delete an image file once nothing references it any more. */
async function releaseImage(imageUrl) {
  if (imageUrl && !(await repo.imageInUse(imageUrl))) await deleteImage(imageUrl);
}

/** Admin edit (FR-19). Image optional; the old file is removed after a successful replace. */
async function adminUpdateDestination(destinationId, values, file) {
  const oldImage = await repo.findImageUrl(destinationId);
  if (!oldImage) throw errors.notFound('This place is not available');
  await assertCategoryExists(values.categoryId);
  await assertNotDuplicate(values, { excludeDestinationId: destinationId });

  const imageUrl = file ? await saveImage(file) : oldImage;
  try {
    await repo.updateDestination(null, destinationId, {
      ...values,
      googleMapsLink: buildMapsLink(values.googleMapsLink, values.latitude, values.longitude),
      imageUrl,
    });
  } catch (err) {
    if (file) await deleteImage(imageUrl);
    throw err;
  }
  if (file) await releaseImage(oldImage);
  return getDestination(destinationId, null);
}

/** Admin delete (FR-19). Reviews and bookmarks cascade in the database. */
async function adminDeleteDestination(destinationId) {
  const imageUrl = await repo.findImageUrl(destinationId);
  if (!imageUrl) throw errors.notFound('This place is not available');
  await repo.deleteDestination(destinationId);
  await releaseImage(imageUrl);
}

module.exports = {
  listCategories, listCities, searchDestinations, getDestination, assertDestinationExists,
  assertCategoryExists, assertNotDuplicate, releaseImage, adminUpdateDestination, adminDeleteDestination,
};
