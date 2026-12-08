'use strict';
/**
 * Shared error handling (SDD §9, plan Step 5 "Shared pieces").
 *  - notFound: unknown /api route -> 404 NOT_FOUND
 *  - errorHandler: every error -> { error: { code, message, fields? } }
 * Unknown errors become 500 SERVER_ERROR; the stack goes to the server log only.
 * Express 5 forwards errors thrown in async handlers here automatically.
 */
const { AppError, errors } = require('../utils/errors');

function apiNotFound(req, res, next) {
  next(errors.notFound(`No API route for ${req.method} ${req.baseUrl}${req.path}`));
}

/** Convert known library / MySQL errors into AppErrors. Returns null if unknown. */
function translate(err) {
  if (err instanceof AppError) return err;

  // multer: file over the size limit
  if (err.name === 'MulterError' && err.code === 'LIMIT_FILE_SIZE') return errors.fileTooLarge();
  if (err.name === 'MulterError') return errors.validation({ [err.field || 'image']: err.message });

  // express.json(): malformed JSON or body over the limit
  if (err.type === 'entity.parse.failed') return errors.validation(undefined, 'Request body is not valid JSON');
  if (err.type === 'entity.too.large') return errors.validation(undefined, 'Request body is too large');

  // MySQL constraint errors that slipped past the service layer (plan Step 2)
  if (err.errno === 1062 || err.code === 'ER_DUP_ENTRY') {
    return errors.duplicate('This record already exists');
  }
  if (err.errno === 3819 || err.code === 'ER_CHECK_CONSTRAINT_VIOLATED') {
    return errors.validation(undefined, 'One or more values are out of range');
  }
  if (err.errno === 1452 || err.code === 'ER_NO_REFERENCED_ROW_2') {
    return errors.validation(undefined, 'A referenced record does not exist');
  }
  return null;
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let appErr = translate(err);
  if (!appErr) {
    // Unexpected: log full detail on the server, send a generic message.
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}\n`, err);
    appErr = errors.server();
  } else if (appErr.status >= 500) {
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}\n`, err);
  }

  if (res.headersSent) return next(err);

  const body = { error: { code: appErr.code, message: appErr.message } };
  if (appErr.fields) body.error.fields = appErr.fields;
  res.status(appErr.status).json(body);
}

module.exports = { apiNotFound, errorHandler, translate };
