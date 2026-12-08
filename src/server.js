'use strict';
/**
 * Entry point: checks the database, starts HTTP, and shuts down cleanly
 * on SIGINT / SIGTERM (so `node --watch` restarts without leaking connections).
 */
let config;
try {
  config = require('./config');
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
const fs = require('node:fs');
const { pool, ping } = require('./db/pool');
const { createSessionStore } = require('./config/session');
const { createApp } = require('./app');

async function main() {
  try {
    await ping();
  } catch (err) {
    console.error(
      `Cannot connect to MySQL at ${config.db.host}:${config.db.port} as ${config.db.user} ` +
      `(database "${config.db.database}"): ${err.code || ''} ${err.message}\n` +
      'Check that MySQL is running and the DB_* values in .env are correct.'
    );
    await pool.end().catch(() => {});
    process.exit(1);
  }

  fs.mkdirSync(config.uploadDir, { recursive: true });

  const sessionStore = createSessionStore();
  await sessionStore.onReady();
  const app = createApp({ sessionStore });

  const server = app.listen(config.port, () => {
    console.log(`SpotLight running at http://localhost:${config.port} (${config.nodeEnv})`);
  });

  let closing = false;
  async function shutdown(signal) {
    if (closing) return;
    closing = true;
    console.log(`${signal} received, shutting down...`);
    server.close();
    await Promise.allSettled([sessionStore.close(), pool.end()]);
    process.exit(0);
  }
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
