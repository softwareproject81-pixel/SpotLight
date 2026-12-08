'use strict';
/**
 * Accounts and Access module: routes (SDD §4.3). Owner(s): Yumna.
 * Rule: a route line names only the path, the middleware chain and ONE controller function.
 * Paths are relative to /api (app.js mounts this router there).
 *
 *   #1 POST /auth/register          v
 *   #2 POST /auth/login             rate limit, v
 *   #3 POST /auth/logout            auth
 *   #4 GET  /auth/me                (401 when guest)
 *   #5 GET  /users/me               auth
 *   #6 PUT  /users/me               auth, v
 *   #7 PUT  /users/me/password      auth, v
 */
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const controller = require('./accounts.controller');

const router = express.Router();

const USERNAME = {
  type: 'string', required: true, label: 'Username', pattern: /^[A-Za-z0-9_]{3,30}$/,
  patternMessage: 'Username must be 3-30 letters, digits or underscores',
};
const EMAIL = { type: 'email', required: true, maxLength: 100, label: 'Email' };
const NEW_PASSWORD = {
  type: 'string', required: true, minLength: 8, maxLength: 72, label: 'Password',
  pattern: /^(?=.*[A-Za-z])(?=.*\d)/, patternMessage: 'Password must contain at least one letter and one digit',
};
const confirmOf = (field) => ({
  type: 'string', required: true, label: 'Confirm password',
  check: (v, all) => (all[field] !== undefined && v !== all[field] ? 'Passwords do not match' : undefined),
});

// Brute-force protection (SDD §8): 10 failed logins per 15 minutes per IP. Successful logins don't count.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({
    error: { code: 'TOO_MANY_REQUESTS', message: 'Too many login attempts. Please wait 15 minutes and try again.' },
  }),
});

router.post('/auth/register', validate({ body: {
  username: USERNAME, email: EMAIL, password: NEW_PASSWORD, confirmPassword: confirmOf('password'),
} }), controller.register);

router.post('/auth/login', loginLimiter, validate({ body: {
  email: { type: 'email', required: true, label: 'Email' },
  password: { type: 'string', required: true, maxLength: 200, label: 'Password' },
} }), controller.login);

router.post('/auth/logout', requireAuth, controller.logout);
router.get('/auth/me', controller.me);

router.get('/users/me', requireAuth, controller.getProfile);
router.put('/users/me', requireAuth, validate({ body: { username: USERNAME, email: EMAIL } }), controller.updateProfile);
router.put('/users/me/password', requireAuth, validate({ body: {
  currentPassword: { type: 'string', required: true, maxLength: 200, label: 'Current password' },
  newPassword: { ...NEW_PASSWORD, label: 'New password' },
  confirmPassword: confirmOf('newPassword'),
} }), controller.changePassword);

module.exports = router;
