'use strict';
/**
 * Express application (SDD §4.1, §4.2; plan Step 3 "Order of setup in app.js").
 * Builds the app without listening, so tests can use it directly.
 * Only the integration lead edits this file; modules plug in through their router.
 */
const path = require('node:path');
const express = require('express');
const config = require('./config');
const { createSessionMiddleware } = require('./config/session');
const { apiNotFound, errorHandler } = require('./middleware/errorHandler');
const { originCheck } = require('./middleware/originCheck');

const accountsRoutes = require('./modules/accounts/accounts.routes');
const catalogRoutes = require('./modules/catalog/catalog.routes');
const reviewsRoutes = require('./modules/reviews/reviews.routes');
const submissionsRoutes = require('./modules/submissions/submissions.routes');

/**
 * @param {object}   [options]
 * @param {object}   [options.sessionStore]  express-session store (server.js passes the MySQL store)
 * @param {Function} [options.testRouter]    tests only: extra router mounted at /api/__test
 */
function createApp({ sessionStore, testRouter } = {}) {
  const app = express();
  app.disable('x-powered-by');

  // 1. Behind an HTTPS proxy in production, so secure cookies work (SDD §4.5)
  if (config.isProduction) app.set('trust proxy', 1);

  // 2. JSON bodies, small limit (images use multipart through multer instead)
  app.use(express.json({ limit: '100kb' }));

  // 3. Sessions stored in MySQL (config/session.js)
  app.use(createSessionMiddleware(sessionStore));

  // 5. API: each module exposes one router with its full paths under /api
  const api = express.Router();
  api.use(originCheck);        // 4. same-origin check on POST/PUT/PATCH/DELETE (SDD §8, G-5)
  api.use(accountsRoutes);     // /auth/*, /users/me, /users/me/password
  api.use(catalogRoutes);      // /categories, /cities, /destinations, /admin/destinations/*
  api.use(reviewsRoutes);      // /destinations/:id/reviews, /reviews/*, /favorites, /users/me/reviews
  api.use(submissionsRoutes);  // /submissions, /users/me/submissions, /admin/stats|submissions|users
  if (testRouter) api.use('/__test', testRouter);
  api.use(apiNotFound);        // 6. unknown /api route -> 404 NOT_FOUND in the standard shape
  app.use('/api', api);

  // 7. Static pages and uploaded images
  app.use('/uploads', express.static(config.uploadDir, { index: false, dotfiles: 'deny' }));
  app.use(express.static(path.join(config.rootDir, 'public'), { extensions: ['html'] }));

  // 8. Error handler last
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
