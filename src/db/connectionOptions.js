'use strict';
/**
 * Connection settings shared by the app pool, the session store and the db scripts.
 *
 * MySQL 8.4 (and 8.0) accounts use caching_sha2_password. Its first login after a
 * server restart needs either TLS or the server's RSA public key, and mysql2 3.24+
 * refuses to fetch that key unless allowPublicKeyRetrieval is set, so connections to a
 * fresh local server fail with PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED.
 * Decision: allow key retrieval only when the database is on this machine (loopback,
 * no network path to tamper with). A remote database must use TLS: set that up when
 * the demo host is chosen (plan D-3).
 */
const config = require('../config');

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function isLoopback(host) {
  return LOOPBACK_HOSTS.has(String(host).toLowerCase());
}

function baseConnectionOptions(overrides = {}) {
  const opts = {
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    charset: 'utf8mb4',
    ...overrides,
  };
  if (isLoopback(opts.host)) opts.allowPublicKeyRetrieval = true;
  return opts;
}

module.exports = { baseConnectionOptions, isLoopback };
