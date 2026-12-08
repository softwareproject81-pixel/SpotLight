'use strict';
/**
 * Accounts and Access module: controllers (SDD §4.2).
 * Read the request, call ONE service function, send the OpenAPI status and body. No SQL here.
 */
const service = require('./accounts.service');
const { COOKIE_NAME } = require('../../config/session');
const { errors } = require('../../utils/errors');

/** New session id at login/registration (session fixation), then store userId and role only. */
function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = user.userId;
      req.session.role = user.role;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

function endSession(req, res) {
  return new Promise((resolve, reject) => {
    req.session.destroy((err) => {
      if (err) return reject(err);
      res.clearCookie(COOKIE_NAME);
      resolve();
    });
  });
}

async function register(req, res) {
  const { username, email, password } = req.validated.body;
  const user = await service.register({ username, email, password });
  await startSession(req, user);
  res.status(201).json(user);
}

async function login(req, res) {
  const user = await service.login(req.validated.body);
  await startSession(req, user);
  res.json(user);
}

async function logout(req, res) {
  await endSession(req, res);
  res.status(204).end();
}

async function me(req, res) {
  if (!req.session.userId) throw errors.unauthorized('Not logged in');
  try {
    res.json(await service.getUser(req.session.userId));
  } catch (err) {
    // The account behind this session no longer exists: drop the session.
    if (err.code === 'UNAUTHORIZED') await endSession(req, res);
    throw err;
  }
}

async function getProfile(req, res) {
  res.json(await service.getUser(req.session.userId));
}

async function updateProfile(req, res) {
  const { username, email } = req.validated.body;
  res.json(await service.updateProfile(req.session.userId, { username, email }));
}

async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.validated.body;
  await service.changePassword(req.session.userId, { currentPassword, newPassword });
  res.status(204).end();
}

module.exports = { register, login, logout, me, getProfile, updateProfile, changePassword };
