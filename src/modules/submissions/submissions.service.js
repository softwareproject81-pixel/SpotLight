'use strict';
/**
 * Submissions and Moderation module: services (SDD §4.2, §5.2, §6.2 workflow).
 * Business rules only, no req/res. Throws AppError codes from utils/errors.js.
 *  - Add a Gem: image required; category must exist; name + city must not be a duplicate (D19)
 *  - Owner edit (any status): status back to pending; a published destination stays live
 *    and unchanged until an admin approves the edit
 *  - Approval: one transaction with the submission row locked; first approval publishes a new
 *    destination, later approvals update the linked destination; not pending -> 409 NOT_PENDING
 *  - Image files are written only after every check passes, and old files are removed only
 *    when no destination or submission uses them any more
 */
const repo = require('./submissions.repository');
const catalog = require('../catalog/catalog.service');
const catalogRepo = require('../catalog/catalog.repository');
const { withTransaction } = require('../../db/pool');
const { errors } = require('../../utils/errors');
const { buildMapsLink } = require('../../utils/mapsLink');
const { saveImage, deleteImage } = require('../../middleware/upload');
const { pageResult } = require('../../utils/paginate');

async function createSubmission(userId, values, file) {
  if (!file) throw errors.validation({ image: 'A photo is required' });
  await catalog.assertCategoryExists(values.categoryId);
  await catalog.assertNotDuplicate(values);
  const imageUrl = await saveImage(file);
  try {
    const submissionId = await repo.createSubmission(userId, { ...values, imageUrl });
    return repo.findSubmission(submissionId);
  } catch (err) {
    await deleteImage(imageUrl);
    throw err;
  }
}

async function getSubmission(submissionId, user) {
  const submission = await repo.findSubmission(submissionId);
  if (!submission) throw errors.notFound('Submission not found');
  if (submission.userId !== user.userId && user.role !== 'admin') {
    throw errors.forbidden('You can only view your own submissions');
  }
  return submission;
}

async function updateSubmission(submissionId, user, values, file) {
  const current = await repo.findSubmission(submissionId);
  if (!current) throw errors.notFound('Submission not found');
  if (current.userId !== user.userId) throw errors.forbidden('You can only edit your own submissions');
  await catalog.assertCategoryExists(values.categoryId);
  await catalog.assertNotDuplicate(values, {
    excludeSubmissionId: submissionId, excludeDestinationId: current.destinationId || 0,
  });

  const imageUrl = file ? await saveImage(file) : current.imageUrl;
  try {
    await repo.updateSubmission(submissionId, { ...values, imageUrl });
  } catch (err) {
    if (file) await deleteImage(imageUrl);
    throw err;
  }
  if (file) await catalog.releaseImage(current.imageUrl);
  return repo.findSubmission(submissionId);
}

async function listMySubmissions(userId, { status, page, pageSize, limit, offset }) {
  const { items, total } = await repo.listSubmissions({ userId, status, limit, offset });
  return pageResult(items, total, page, pageSize);
}

async function listForModeration({ status, page, pageSize, limit, offset }) {
  const { items, total } = await repo.listSubmissions({ status, limit, offset });
  return pageResult(items, total, page, pageSize);
}

/** Approve (publish or update the destination) or reject a pending submission (FR-17, FR-18). */
async function decide(submissionId, adminId, status) {
  let replacedImage = null;
  await withTransaction(async (conn) => {
    const s = await repo.lockSubmission(conn, submissionId);
    if (!s) throw errors.notFound('Submission not found');
    if (s.status !== 'pending') throw errors.notPending();

    if (status === 'rejected') {
      await repo.setDecision(conn, submissionId, { status, reviewedBy: adminId, destinationId: s.destinationId });
      return;
    }

    await catalog.assertNotDuplicate(s, { excludeSubmissionId: submissionId, excludeDestinationId: s.destinationId || 0 });
    const values = {
      ...s,
      googleMapsLink: buildMapsLink(s.googleMapsLink, s.latitude, s.longitude),
      submittedBy: s.userId,
    };
    let destinationId = s.destinationId;
    if (destinationId) {
      const [rows] = await conn.execute('SELECT image_url FROM destinations WHERE destination_id = ? FOR UPDATE', [destinationId]);
      if (rows[0] && rows[0].image_url !== s.imageUrl) replacedImage = rows[0].image_url;
      await catalogRepo.updateDestination(conn, destinationId, values);
    } else {
      destinationId = await catalogRepo.insertDestination(conn, values);
    }
    await repo.setDecision(conn, submissionId, { status, reviewedBy: adminId, destinationId });
  });
  if (replacedImage) await catalog.releaseImage(replacedImage);
  return repo.findSubmission(submissionId);
}

function stats() {
  return repo.stats();
}

async function listUsers({ page, pageSize, limit, offset }) {
  const { items, total } = await repo.listUsers({ limit, offset });
  return pageResult(items, total, page, pageSize);
}

module.exports = {
  createSubmission, getSubmission, updateSubmission, listMySubmissions, listForModeration, decide, stats, listUsers,
};
