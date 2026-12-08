'use strict';
/**
 * The single mysql2 connection pool (SDD §4.2, plan Step 4).
 * Only *.repository.js files may import this module.
 *
 * Rules for repositories:
 *  - Always use pool.execute(sql, params) with ? placeholders. Never build SQL from user input.
 *  - Transactions: use withTransaction(async (conn) => { ... }) below; it commits, rolls back
 *    on any error, and always releases the connection.
 *  - Map snake_case rows to camelCase objects before returning to the service layer.
 */
const mysql = require('mysql2/promise');
const { baseConnectionOptions } = require('./connectionOptions');

const pool = mysql.createPool({
  ...baseConnectionOptions(),  // host, port, user, password, database, charset utf8mb4 (DB Doc §3)
  connectionLimit: 10,         // enough for 50 concurrent users (Guide §7 item 10)
  waitForConnections: true,
  queueLimit: 0,
  timezone: 'Z',               // DATETIME values are read and written as UTC
  dateStrings: false,
  namedPlaceholders: false,
  decimalNumbers: true,        // DECIMAL lat/lng come back as numbers, not strings
});

// Make every connection's session time zone UTC, so CURRENT_TIMESTAMP defaults
// are UTC too, whatever time zone the laptop's MySQL server uses.
pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+00:00'");
});

/** Run fn(conn) inside BEGIN ... COMMIT; roll back on error; always release. */
async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try { await conn.rollback(); } catch { /* connection may already be broken */ }
    throw err;
  } finally {
    conn.release();
  }
}

/** Start-up check: throws if MySQL is unreachable or the credentials are wrong. */
async function ping() {
  const [rows] = await pool.query('SELECT 1 AS ok');
  return rows[0].ok === 1;
}

module.exports = { pool, withTransaction, ping };
