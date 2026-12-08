'use strict';
/**
 * Reviews and Favorites module: repository, the only place with SQL (SDD §4.2).
 * pool.execute(sql, [params]) with ? placeholders only; rows mapped to camelCase.
 * LIMIT/OFFSET are passed as strings (see catalog.repository.js).
 */
const { pool } = require('../../db/pool');
const { toCard, toReview } = require('../catalog/catalog.repository');

const REVIEW_SELECT = 'SELECT r.*, u.username FROM reviews r JOIN users u ON u.user_id = r.user_id';

async function findReview(reviewId) {
  const [rows] = await pool.execute(`${REVIEW_SELECT} WHERE r.review_id = ?`, [reviewId]);
  return rows[0] ? toReview(rows[0]) : null;
}

async function listForDestination(destinationId, { limit, offset }) {
  const [[{ total }]] = await pool.execute('SELECT COUNT(*) AS total FROM reviews WHERE destination_id = ?', [destinationId]);
  const [rows] = await pool.execute(
    `${REVIEW_SELECT} WHERE r.destination_id = ? ORDER BY r.review_date DESC, r.review_id DESC LIMIT ? OFFSET ?`,
    [destinationId, String(limit), String(offset)]
  );
  return { items: rows.map(toReview), total };
}

async function listForUser(userId, { limit, offset }) {
  const [[{ total }]] = await pool.execute('SELECT COUNT(*) AS total FROM reviews WHERE user_id = ?', [userId]);
  const [rows] = await pool.execute(
    `SELECT r.*, u.username, d.destination_name, d.image_url
       FROM reviews r
       JOIN users u ON u.user_id = r.user_id
       JOIN destinations d ON d.destination_id = r.destination_id
      WHERE r.user_id = ?
      ORDER BY r.review_date DESC, r.review_id DESC LIMIT ? OFFSET ?`,
    [userId, String(limit), String(offset)]
  );
  return {
    items: rows.map((r) => ({ ...toReview(r), destinationName: r.destination_name, imageUrl: r.image_url })),
    total,
  };
}

async function hasReviewed(userId, destinationId) {
  const [rows] = await pool.execute('SELECT 1 FROM reviews WHERE user_id = ? AND destination_id = ?', [userId, destinationId]);
  return rows.length > 0;
}

async function createReview({ userId, destinationId, rating, comment }) {
  const [result] = await pool.execute(
    'INSERT INTO reviews (user_id, destination_id, rating, comment) VALUES (?, ?, ?, ?)',
    [userId, destinationId, rating, comment]
  );
  return result.insertId;
}

async function updateReview(reviewId, { rating, comment }) {
  await pool.execute(
    'UPDATE reviews SET rating = ?, comment = ?, updated_at = CURRENT_TIMESTAMP WHERE review_id = ?',
    [rating, comment, reviewId]
  );
}

async function deleteReview(reviewId) {
  await pool.execute('DELETE FROM reviews WHERE review_id = ?', [reviewId]);
}

/** Average is always computed, never stored (SDD §5.2). */
async function ratingSummary(destinationId) {
  const [[row]] = await pool.execute(
    'SELECT average_rating, review_count FROM v_destination_summary WHERE destination_id = ?',
    [destinationId]
  );
  return { averageRating: Number(row?.average_rating ?? 0), reviewCount: Number(row?.review_count ?? 0) };
}

// ---- Favorites (table bookmarks) ----

async function listFavorites(userId, { limit, offset }) {
  const [[{ total }]] = await pool.execute('SELECT COUNT(*) AS total FROM bookmarks WHERE user_id = ?', [userId]);
  const [rows] = await pool.execute(
    `SELECT v.*, 1 AS is_favorite
       FROM bookmarks b JOIN v_destination_summary v ON v.destination_id = b.destination_id
      WHERE b.user_id = ?
      ORDER BY b.saved_date DESC, b.bookmark_id DESC LIMIT ? OFFSET ?`,
    [userId, String(limit), String(offset)]
  );
  return { items: rows.map(toCard), total };
}

async function isSaved(userId, destinationId) {
  const [rows] = await pool.execute('SELECT 1 FROM bookmarks WHERE user_id = ? AND destination_id = ?', [userId, destinationId]);
  return rows.length > 0;
}

async function addFavorite(userId, destinationId) {
  await pool.execute('INSERT INTO bookmarks (user_id, destination_id) VALUES (?, ?)', [userId, destinationId]);
}

async function removeFavorite(userId, destinationId) {
  const [result] = await pool.execute('DELETE FROM bookmarks WHERE user_id = ? AND destination_id = ?', [userId, destinationId]);
  return result.affectedRows > 0;
}

module.exports = {
  findReview, listForDestination, listForUser, hasReviewed, createReview, updateReview, deleteReview,
  ratingSummary, listFavorites, isSaved, addFavorite, removeFavorite,
};
