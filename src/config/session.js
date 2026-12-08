'use strict';
/**
 * Session infrastructure (SDD §4.4, §8; decision D12; plan Step 6 and gaps G-2, G-3, G-4).
 *  - Cookie spotlight.sid: httpOnly, sameSite=lax, secure only in production (G-2)
 *  - 2-hour idle expiry: rolling cookie + store expiration of 2 h (G-3)
 *  - Stored in MySQL table "sessions", which the schema already creates;
 *    the app account has no CREATE right, so createDatabaseTable is false (G-4)
 *  - No session row for guests (saveUninitialized: false)
 * Session contents are userId and role only. Login must call req.session.regenerate()
 * before setting them, and logout must call req.session.destroy().
 */
const session = require('express-session');
const MySQLStoreFactory = require('express-mysql-session');
const mysql = require('mysql2');
const config = require('./index');
const { baseConnectionOptions } = require('../db/connectionOptions');

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const COOKIE_NAME = 'spotlight.sid';

const MySQLStore = MySQLStoreFactory(session);

function createSessionStore() {
  // The store keeps its own small pool (plan Step 4). We build it here so it gets the
  // same connection settings as the app pool (the store would drop some of them).
  const storePool = mysql.createPool(baseConnectionOptions({ connectionLimit: 2 }));
  return new MySQLStore({
    endConnectionOnClose: true,
    createDatabaseTable: false,
    clearExpired: true,
    checkExpirationInterval: 15 * 60 * 1000, // remove expired rows every 15 minutes
    expiration: TWO_HOURS_MS,
    schema: {
      tableName: 'sessions',
      columnNames: { session_id: 'session_id', expires: 'expires', data: 'data' },
    },
  }, storePool);
}

function createSessionMiddleware(store) {
  return session({
    name: COOKIE_NAME,
    secret: config.sessionSecret,
    store,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProduction,
      maxAge: TWO_HOURS_MS,
    },
  });
}

module.exports = { createSessionStore, createSessionMiddleware, COOKIE_NAME, TWO_HOURS_MS };
