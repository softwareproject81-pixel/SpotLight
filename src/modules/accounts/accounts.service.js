'use strict';
/**
 * Accounts and Access module: services (SDD §4.2, §8).
 * Business rules only, no req/res. Throws AppError codes from utils/errors.js.
 *  - bcrypt cost 10; the plain password is never stored, logged or returned
 *  - login error is always the generic "Incorrect email or password"
 *  - registration always creates role 'user'
 */
const bcrypt = require('bcrypt');
const repo = require('./accounts.repository');
const { errors } = require('../../utils/errors');

const BCRYPT_COST = 10;
// Compared against when the email is unknown, so a wrong email and a wrong password take the same time.
const DUMMY_HASH = bcrypt.hashSync('spotlight-timing-equaliser', BCRYPT_COST);

async function assertAvailable(values, excludeUserId) {
  const taken = await repo.findTaken(values, excludeUserId);
  const fields = {};
  if (taken.username) fields.username = 'Username is already taken';
  if (taken.email) fields.email = 'Email is already registered';
  if (Object.keys(fields).length > 0) {
    throw errors.duplicate(fields.email || fields.username, fields);
  }
}

async function register({ username, email, password }) {
  await assertAvailable({ username, email });
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  return repo.create({ username, email, passwordHash });
}

async function login({ email, password }) {
  const user = await repo.findCredentialsByEmail(email);
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) throw errors.invalidCredentials();
  const { passwordHash, ...safe } = user; // eslint-disable-line no-unused-vars
  return safe;
}

async function getUser(userId) {
  const user = await repo.findById(userId);
  if (!user) throw errors.unauthorized();
  return user;
}

async function updateProfile(userId, { username, email }) {
  await getUser(userId);
  await assertAvailable({ username, email }, userId);
  return repo.updateProfile(userId, { username, email });
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const hash = await repo.findPasswordHash(userId);
  if (!hash) throw errors.unauthorized();
  if (!(await bcrypt.compare(currentPassword, hash))) {
    throw errors.validation({ currentPassword: 'Current password is incorrect' });
  }
  await repo.updatePassword(userId, await bcrypt.hash(newPassword, BCRYPT_COST));
}

module.exports = { register, login, getUser, updateProfile, changePassword, BCRYPT_COST };
