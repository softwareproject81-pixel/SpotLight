'use strict';
/**
 * Application errors (SDD §9, API spec "Error codes").
 * Throw one of these anywhere; middleware/errorHandler.js turns it into
 *   { "error": { "code", "message", "fields"? } }
 * The 11 codes below are the only codes the API may return.
 */

const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 400,
  INVALID_CREDENTIALS: 401,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  DUPLICATE: 409,
  ALREADY_REVIEWED: 409,
  ALREADY_SAVED: 409,
  NOT_PENDING: 409,
  FILE_TOO_LARGE: 413,
  SERVER_ERROR: 500,
});

class AppError extends Error {
  /**
   * @param {keyof ERROR_CODES} code
   * @param {string} message  safe to show to the user
   * @param {Record<string,string>} [fields]  per-field messages (validation, duplicates)
   */
  constructor(code, message, fields) {
    if (!(code in ERROR_CODES)) throw new Error(`Unknown error code: ${code}`);
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = ERROR_CODES[code];
    if (fields && Object.keys(fields).length > 0) this.fields = fields;
  }
}

const errors = {
  validation: (fields, message = 'One or more fields are invalid') =>
    new AppError('VALIDATION_ERROR', message, fields),
  invalidCredentials: () => new AppError('INVALID_CREDENTIALS', 'Incorrect email or password'),
  unauthorized: (message = 'Please log in to continue') => new AppError('UNAUTHORIZED', message),
  forbidden: (message = 'You do not have permission to do this') => new AppError('FORBIDDEN', message),
  notFound: (message = 'Not found') => new AppError('NOT_FOUND', message),
  duplicate: (message, fields) => new AppError('DUPLICATE', message, fields),
  alreadyReviewed: (message = 'You have already reviewed this destination') =>
    new AppError('ALREADY_REVIEWED', message),
  alreadySaved: (message = 'This destination is already in your favorites') =>
    new AppError('ALREADY_SAVED', message),
  notPending: (message = 'This submission has already been reviewed') => new AppError('NOT_PENDING', message),
  fileTooLarge: (message = 'Image must be 5 MB or smaller') => new AppError('FILE_TOO_LARGE', message),
  server: (message = 'Something went wrong. Please try again.') => new AppError('SERVER_ERROR', message),
};

module.exports = { AppError, ERROR_CODES, errors };
