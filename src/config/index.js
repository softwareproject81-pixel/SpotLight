'use strict';
/**
 * Configuration (SDD §4.5). Loads .env once and fails fast at start-up
 * if any of the 9 required variables is missing or invalid.
 * Every other file reads settings from here, never from process.env.
 */
const path = require('node:path');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

const REQUIRED = [
  'PORT', 'DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD',
  'DB_NAME', 'SESSION_SECRET', 'UPLOAD_DIR', 'NODE_ENV',
];

function loadConfig(env = process.env) {
  const problems = [];
  for (const name of REQUIRED) {
    if (env[name] === undefined || env[name] === '') problems.push(`${name} is missing`);
  }
  if (env.SESSION_SECRET && env.SESSION_SECRET.length < 32) {
    problems.push('SESSION_SECRET must be at least 32 characters');
  }
  for (const name of ['PORT', 'DB_PORT']) {
    if (env[name] && !/^\d+$/.test(env[name])) problems.push(`${name} must be a number`);
  }
  if (env.NODE_ENV && !['development', 'production', 'test'].includes(env.NODE_ENV)) {
    problems.push('NODE_ENV must be development, production or test');
  }
  if (problems.length > 0) {
    const err = new Error(`Invalid configuration (check your .env file):\n  - ${problems.join('\n  - ')}`);
    err.code = 'CONFIG_ERROR';
    throw err;
  }

  const rootDir = path.join(__dirname, '..', '..');
  return Object.freeze({
    rootDir,
    port: Number(env.PORT),
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    db: Object.freeze({
      host: env.DB_HOST,
      port: Number(env.DB_PORT),
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
    }),
    sessionSecret: env.SESSION_SECRET,
    uploadDir: path.resolve(rootDir, env.UPLOAD_DIR),
  });
}

// loadConfig is exported so tests can check the fail-fast rules with a fake env.
module.exports = Object.freeze({ ...loadConfig(), loadConfig });
