'use strict';
/**
 * Submissions and Moderation module: repository, the only place with SQL (SDD §4.2).
 * pool.execute(sql, [params]) with ? placeholders only; rows mapped to camelCase.
 * LIMIT/OFFSET are passed as strings (see catalog.repository.js).
 */
const { pool } = require('../../db/pool');
const { toUser } = require('../accounts/accounts.repository');

const SUBMISSION_SELECT = `
  SELECT s.*, u.username AS submitter_username, c.category_name
    FROM location_submissions s
    JOIN users u ON u.user_id = s.user_id
    JOIN categories c ON c.category_id = s.category_id`;

function toSubmission(row) {
  if (!row) return null;
  return {
    submissionId: row.submission_id,
    userId: row.user_id,
    submitterUsername: row.submitter_username,
    destinationName: row.destination_name,
    description: row.description,
    city: row.city,
    categoryId: row.category_id,
    categoryName: row.category_name,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    googleMapsLink: row.google_maps_link,
    bookingLink: row.booking_link,
    imageUrl: row.image_url,
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    destinationId: row.destination_id,
    submissionDate: row.submission_date,
    updatedAt: row.updated_at,
  };
}

async function findSubmission(submissionId, conn = pool) {
  const [rows] = await conn.execute(`${SUBMISSION_SELECT} WHERE s.submission_id = ?`, [submissionId]);
  return toSubmission(rows[0]);
}

/** Row lock inside the approval transaction (SDD §5.2). */
async function lockSubmission(conn, submissionId) {
  const [rows] = await conn.execute('SELECT * FROM location_submissions WHERE submission_id = ? FOR UPDATE', [submissionId]);
  return toSubmission(rows[0]);
}

async function listSubmissions({ userId, status, limit, offset }) {
  const where = [];
  const params = [];
  if (userId) { where.push('s.user_id = ?'); params.push(userId); }
  if (status) { where.push('s.status = ?'); params.push(status); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  // Pending queue: oldest first (FR-17). Owner lists and decided lists: most recent first.
  const orderSql = !userId && status === 'pending'
    ? 'ORDER BY s.submission_date ASC, s.submission_id ASC'
    : 'ORDER BY s.updated_at DESC, s.submission_id DESC';
  const [[{ total }]] = await pool.execute(`SELECT COUNT(*) AS total FROM location_submissions s ${whereSql}`, params);
  const [rows] = await pool.execute(`${SUBMISSION_SELECT} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`,
    [...params, String(limit), String(offset)]);
  return { items: rows.map(toSubmission), total };
}

async function createSubmission(userId, v) {
  const [result] = await pool.execute(
    `INSERT INTO location_submissions
       (user_id, destination_name, description, city, category_id, latitude, longitude,
        google_maps_link, booking_link, image_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, v.destinationName, v.description, v.city, v.categoryId, v.latitude, v.longitude,
      v.googleMapsLink, v.bookingLink, v.imageUrl]
  );
  return result.insertId;
}

/** Owner edit (FR-16): new values, back to pending, previous decision cleared. */
async function updateSubmission(submissionId, v) {
  await pool.execute(
    `UPDATE location_submissions
        SET destination_name = ?, description = ?, city = ?, category_id = ?, latitude = ?, longitude = ?,
            google_maps_link = ?, booking_link = ?, image_url = ?,
            status = 'pending', reviewed_by = NULL, reviewed_at = NULL
      WHERE submission_id = ?`,
    [v.destinationName, v.description, v.city, v.categoryId, v.latitude, v.longitude,
      v.googleMapsLink, v.bookingLink, v.imageUrl, submissionId]
  );
}

async function setDecision(conn, submissionId, { status, reviewedBy, destinationId }) {
  await conn.execute(
    `UPDATE location_submissions
        SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, destination_id = ?
      WHERE submission_id = ?`,
    [status, reviewedBy, destinationId, submissionId]
  );
}

async function stats() {
  const [[row]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM destinations) AS destinations,
            (SELECT COUNT(*) FROM location_submissions WHERE status = 'pending') AS pending_submissions,
            (SELECT COUNT(*) FROM users) AS users`
  );
  return {
    destinations: Number(row.destinations),
    pendingSubmissions: Number(row.pending_submissions),
    users: Number(row.users),
  };
}

async function listUsers({ limit, offset }) {
  const [[{ total }]] = await pool.execute('SELECT COUNT(*) AS total FROM users');
  const [rows] = await pool.execute(
    'SELECT user_id, username, email, role, created_at FROM users ORDER BY user_id ASC LIMIT ? OFFSET ?',
    [String(limit), String(offset)]
  );
  return { items: rows.map(toUser), total };
}

module.exports = {
  toSubmission, findSubmission, lockSubmission, listSubmissions, createSubmission, updateSubmission,
  setDecision, stats, listUsers,
};
