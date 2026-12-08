'use strict';
/**
 * Destination Catalog module: repository, the only place with SQL (SDD §4.2).
 * pool.execute(sql, [params]) with ? placeholders only; rows mapped to camelCase.
 *
 * Keyword search (plan G-1): MATCH ... AGAINST runs on destinations d, joined to
 * v_destination_summary on destination_id (MATCH on the view fails with MySQL error 1214).
 * LIMIT/OFFSET values are passed as strings: MySQL 8.0.22+ rejects numeric LIMIT
 * parameters in prepared statements sent by mysql2.
 */
const { pool } = require('../../db/pool');

function toCard(row) {
  return {
    destinationId: row.destination_id,
    destinationName: row.destination_name,
    city: row.city,
    categoryId: row.category_id,
    categoryName: row.category_name,
    imageUrl: row.image_url,
    averageRating: Number(row.average_rating),
    reviewCount: Number(row.review_count),
    isFavorite: Boolean(row.is_favorite),
  };
}

function toDetail(row) {
  return {
    ...toCard(row),
    description: row.description,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    googleMapsLink: row.google_maps_link,
    bookingLink: row.booking_link,
    createdAt: row.created_at,
  };
}

function toReview(row) {
  return {
    reviewId: row.review_id,
    destinationId: row.destination_id,
    userId: row.user_id,
    username: row.username,
    rating: row.rating,
    comment: row.comment,
    reviewDate: row.review_date,
    updatedAt: row.updated_at,
  };
}

// For guests userId is 0, which matches no bookmark.
const IS_FAVORITE = `EXISTS (SELECT 1 FROM bookmarks b
                              WHERE b.destination_id = v.destination_id AND b.user_id = ?) AS is_favorite`;

async function listCategories() {
  const [rows] = await pool.execute('SELECT category_id, category_name FROM categories ORDER BY category_id');
  return rows.map((r) => ({ categoryId: r.category_id, categoryName: r.category_name }));
}

async function categoryExists(categoryId) {
  const [rows] = await pool.execute('SELECT 1 FROM categories WHERE category_id = ?', [categoryId]);
  return rows.length > 0;
}

async function listCities() {
  const [rows] = await pool.execute('SELECT DISTINCT city FROM destinations ORDER BY city');
  return rows.map((r) => r.city);
}

// InnoDB's default full-text stopwords (INFORMATION_SCHEMA.INNODB_FT_DEFAULT_STOPWORD). A required
// (+) stopword would make every search fail, so they are left out of the query.
const STOPWORDS = new Set(('a about an are as at be by com de en for from how i in is it la of on or that the '
  + 'this to was what when where who will with und www').split(' '));

/** Turn free text into a safe boolean-mode query: +word* for every word of 3+ characters. */
function booleanQuery(q) {
  const words = q.split(/[^\p{L}\p{N}_]+/u)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w.toLowerCase()));
  return words.length ? words.map((w) => `+${w}*`).join(' ') : null;
}

function escapeLike(s) {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

async function searchDestinations({ q, city, categoryId, sort, limit, offset, userId }) {
  const where = [];
  const params = [];
  let from = 'v_destination_summary v';
  if (q) {
    const ft = booleanQuery(q);
    if (ft) {
      from = 'destinations d JOIN v_destination_summary v ON v.destination_id = d.destination_id';
      where.push('MATCH (d.destination_name, d.description) AGAINST (? IN BOOLEAN MODE)');
      params.push(ft);
    } else {
      // Keywords shorter than 3 characters: LIKE on the name (SDD §5.2)
      where.push('v.destination_name LIKE ?');
      params.push(`%${escapeLike(q)}%`);
    }
  }
  if (city) { where.push('v.city = ?'); params.push(city); }
  if (categoryId) { where.push('v.category_id = ?'); params.push(categoryId); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const orderSql = sort === 'rating'
    ? 'ORDER BY v.average_rating DESC, v.review_count DESC, v.created_at DESC, v.destination_id DESC'
    : 'ORDER BY v.created_at DESC, v.destination_id DESC';

  const [[{ total }]] = await pool.execute(`SELECT COUNT(*) AS total FROM ${from} ${whereSql}`, params);
  const [rows] = await pool.execute(
    `SELECT v.*, ${IS_FAVORITE} FROM ${from} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`,
    [userId, ...params, String(limit), String(offset)]
  );
  return { items: rows.map(toCard), total };
}

async function findDestination(destinationId, userId = 0) {
  const [rows] = await pool.execute(
    `SELECT v.*, ${IS_FAVORITE} FROM v_destination_summary v WHERE v.destination_id = ?`,
    [userId, destinationId]
  );
  return rows[0] ? toDetail(rows[0]) : null;
}

async function findReviewBy(destinationId, userId) {
  const [rows] = await pool.execute(
    `SELECT r.*, u.username FROM reviews r JOIN users u ON u.user_id = r.user_id
      WHERE r.destination_id = ? AND r.user_id = ?`,
    [destinationId, userId]
  );
  return rows[0] ? toReview(rows[0]) : null;
}

async function destinationExists(destinationId) {
  const [rows] = await pool.execute('SELECT 1 FROM destinations WHERE destination_id = ?', [destinationId]);
  return rows.length > 0;
}

async function findImageUrl(destinationId) {
  const [rows] = await pool.execute('SELECT image_url FROM destinations WHERE destination_id = ?', [destinationId]);
  return rows[0] ? rows[0].image_url : null;
}

/**
 * Duplicate rule (SDD §5.2, D19): LOWER(TRIM(name)) + LOWER(TRIM(city)) against published
 * destinations and pending submissions. The gem being edited is excluded on both sides.
 */
async function isDuplicateGem({ destinationName, city }, { excludeDestinationId = 0, excludeSubmissionId = 0 } = {}) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM destinations
      WHERE LOWER(TRIM(destination_name)) = LOWER(TRIM(?)) AND LOWER(TRIM(city)) = LOWER(TRIM(?))
        AND destination_id <> ?
     UNION ALL
     SELECT 1 FROM location_submissions
      WHERE status = 'pending'
        AND LOWER(TRIM(destination_name)) = LOWER(TRIM(?)) AND LOWER(TRIM(city)) = LOWER(TRIM(?))
        AND submission_id <> ? AND (destination_id IS NULL OR destination_id <> ?)
     LIMIT 1`,
    [destinationName, city, excludeDestinationId, destinationName, city, excludeSubmissionId, excludeDestinationId]
  );
  return rows.length > 0;
}

/** Runs on a transaction connection when called from the approval flow. */
async function insertDestination(conn, v) {
  const [result] = await conn.execute(
    `INSERT INTO destinations
       (destination_name, description, city, category_id, latitude, longitude,
        google_maps_link, booking_link, image_url, submitted_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [v.destinationName, v.description, v.city, v.categoryId, v.latitude, v.longitude,
      v.googleMapsLink, v.bookingLink, v.imageUrl, v.submittedBy ?? null]
  );
  return result.insertId;
}

async function updateDestination(conn, destinationId, v) {
  const [result] = await (conn || pool).execute(
    `UPDATE destinations
        SET destination_name = ?, description = ?, city = ?, category_id = ?, latitude = ?, longitude = ?,
            google_maps_link = ?, booking_link = ?, image_url = ?
      WHERE destination_id = ?`,
    [v.destinationName, v.description, v.city, v.categoryId, v.latitude, v.longitude,
      v.googleMapsLink, v.bookingLink, v.imageUrl, destinationId]
  );
  return result.affectedRows > 0;
}

/** Reviews and bookmarks cascade; a linked submission keeps its row (destination_id -> NULL). */
async function deleteDestination(destinationId) {
  const [result] = await pool.execute('DELETE FROM destinations WHERE destination_id = ?', [destinationId]);
  return result.affectedRows > 0;
}

/** True if any destination or submission still points at this image file. */
async function imageInUse(imageUrl) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM destinations WHERE image_url = ?
     UNION ALL SELECT 1 FROM location_submissions WHERE image_url = ? LIMIT 1`,
    [imageUrl, imageUrl]
  );
  return rows.length > 0;
}

module.exports = {
  toCard, toReview, listCategories, categoryExists, listCities, searchDestinations, findDestination,
  findReviewBy, destinationExists, findImageUrl, isDuplicateGem, insertDestination, updateDestination,
  deleteDestination, imageInUse,
};
