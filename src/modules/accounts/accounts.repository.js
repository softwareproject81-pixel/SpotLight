'use strict';
/**
 * Accounts and Access module: repository, the only place with SQL (SDD §4.2).
 * pool.execute(sql, [params]) with ? placeholders only; rows mapped to camelCase.
 */
const { pool } = require('../../db/pool');

const USER_COLUMNS = 'user_id, username, email, role, created_at';

function toUser(row) {
  if (!row) return null;
  return {
    userId: row.user_id,
    username: row.username,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

async function findById(userId) {
  const [rows] = await pool.execute(`SELECT ${USER_COLUMNS} FROM users WHERE user_id = ?`, [userId]);
  return toUser(rows[0]);
}

/** Includes password_hash; used only by login and password change. */
async function findCredentialsByEmail(email) {
  const [rows] = await pool.execute(`SELECT ${USER_COLUMNS}, password_hash FROM users WHERE email = ?`, [email]);
  return rows[0] ? { ...toUser(rows[0]), passwordHash: rows[0].password_hash } : null;
}

async function findPasswordHash(userId) {
  const [rows] = await pool.execute('SELECT password_hash FROM users WHERE user_id = ?', [userId]);
  return rows[0] ? rows[0].password_hash : null;
}

/** Which of username / email are already used by another account. */
async function findTaken({ username, email }, excludeUserId = 0) {
  const [rows] = await pool.execute(
    `SELECT username, email FROM users
      WHERE (username = ? OR email = ?) AND user_id <> ?`,
    [username, email, excludeUserId]
  );
  const lower = (s) => String(s).toLowerCase();
  return {
    username: rows.some((r) => lower(r.username) === lower(username)),
    email: rows.some((r) => lower(r.email) === lower(email)),
  };
}

async function create({ username, email, passwordHash }) {
  const [result] = await pool.execute(
    "INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, 'user')",
    [username, email, passwordHash]
  );
  return findById(result.insertId);
}

async function updateProfile(userId, { username, email }) {
  await pool.execute('UPDATE users SET username = ?, email = ? WHERE user_id = ?', [username, email, userId]);
  return findById(userId);
}

async function updatePassword(userId, passwordHash) {
  await pool.execute('UPDATE users SET password_hash = ? WHERE user_id = ?', [passwordHash, userId]);
}

module.exports = {
  toUser, findById, findCredentialsByEmail, findPasswordHash, findTaken, create, updateProfile, updatePassword,
};
