'use strict';
/**
 * npm run db:reset  (developer laptops ONLY; refuses to run when NODE_ENV=production)
 *
 * DROPS and recreates the spotlight database, then runs, unchanged:
 *   database/spotlight_schema.sql, database/spotlight_seed.sql,
 *   database/spotlight_sample_data.sql (skip with: npm run db:reset -- --no-sample)
 * It also creates the app account from .env (DB_USER / DB_PASSWORD) if it does not
 * exist, grants it SELECT, INSERT, UPDATE, DELETE on the database only, and copies the
 * placeholder sample images into UPLOAD_DIR.
 *
 * Needs an admin MySQL account in .env:  DB_ADMIN_USER=root  DB_ADMIN_PASSWORD=...
 */
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const config = require('../src/config');
const { baseConnectionOptions } = require('../src/db/connectionOptions');

const ROOT = config.rootDir;
const withSample = !process.argv.includes('--no-sample');

async function main() {
  if (config.isProduction) throw new Error('db:reset refuses to run with NODE_ENV=production.');
  const adminUser = process.env.DB_ADMIN_USER;
  if (!adminUser) throw new Error('Set DB_ADMIN_USER (and DB_ADMIN_PASSWORD) in .env to run db:reset.');
  if (config.db.database !== 'spotlight') {
    throw new Error('The schema script always creates a database named "spotlight"; set DB_NAME=spotlight.');
  }

  const conn = await mysql.createConnection(baseConnectionOptions({
    user: adminUser,
    password: process.env.DB_ADMIN_PASSWORD || '',
    database: undefined,
    multipleStatements: true,
  }));
  try {
    const files = ['spotlight_schema.sql', 'spotlight_seed.sql'];
    if (withSample) files.push('spotlight_sample_data.sql');
    for (const file of files) {
      const sql = fs.readFileSync(path.join(ROOT, 'database', file), 'utf8');
      await conn.query(sql);
      console.log(`ran database/${file}`);
    }

    const appUser = config.db.user;
    const appHost = ['localhost', '127.0.0.1'].includes(config.db.host) ? 'localhost' : '%';
    if (appUser === adminUser || appUser === 'root') {
      console.warn(`WARNING: DB_USER is "${appUser}". The app must use its own account (e.g. spotlight_app), never root.`);
    } else {
      await conn.query('CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?', [appUser, appHost, config.db.password]);
      await conn.query('GRANT SELECT, INSERT, UPDATE, DELETE ON spotlight.* TO ?@?', [appUser, appHost]);
      console.log(`app account ${appUser}@${appHost} has SELECT, INSERT, UPDATE, DELETE on spotlight.*`);
    }
  } finally {
    await conn.end();
  }

  if (withSample) {
    const srcDir = path.join(ROOT, 'database', 'sample-uploads');
    fs.mkdirSync(config.uploadDir, { recursive: true });
    for (const f of fs.readdirSync(srcDir).filter((n) => n.endsWith('.jpg'))) {
      fs.copyFileSync(path.join(srcDir, f), path.join(config.uploadDir, f));
    }
    console.log(`copied sample images to ${config.uploadDir}`);
  }
  console.log('Database reset complete. Run "npm run db:check" next.');
}

main().catch((err) => {
  console.error(`db:reset failed: ${err.message}`);
  process.exit(1);
});
