'use strict';
/**
 * validate(schema): hand-written request validation (decision D-5 / G-12, no extra dependency).
 *
 * Usage in a routes file:
 *   const { validate } = require('../../middleware/validate');
 *   router.get('/destinations', validate({ query: {
 *     q:          { type: 'string', maxLength: 100 },
 *     categoryId: { type: 'int', min: 1 },
 *     page:       { type: 'int', min: 1, default: 1 },
 *   } }), controller.list);
 *
 * Each of body / query / params is a map of field name -> rule. Rule options:
 *   type       'string' | 'int' | 'number' | 'boolean' | 'email' | 'enum'   (required)
 *   required   true -> missing or empty value is an error
 *   default    value used when the field is missing
 *   minLength, maxLength   (string, email)    min, max   (int, number)
 *   pattern    RegExp the string must match; patternMessage overrides the message
 *   values     allowed values for 'enum'
 *   lowercase  true -> string is lower-cased after trimming (emails always are)
 *   label      field name used in messages (defaults to the key)
 *   check      (value, allValues) => error message | undefined   (cross-field rules)
 *
 * All strings are trimmed. Fields not in the schema are dropped.
 * On failure it throws VALIDATION_ERROR (400) with a fields map, e.g.
 *   { "error": { "code": "VALIDATION_ERROR", "message": "...", "fields": { "email": "..." } } }
 * On success the clean values are in req.validated.body / .query / .params,
 * and req.body is replaced by the clean body. (Express 5 makes req.query read-only,
 * so controllers must read query values from req.validated.query.)
 */
const { errors } = require('../utils/errors');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isMissing(v) {
  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
}

/** Returns [value, errorMessage]. */
function checkField(raw, rule, label) {
  const type = rule.type;
  if (type === 'string' || type === 'email' || type === 'enum') {
    if (typeof raw !== 'string' && typeof raw !== 'number') return [undefined, `${label} must be text`];
    let v = String(raw).trim();
    if (type === 'email' || rule.lowercase) v = v.toLowerCase();
    if (rule.minLength !== undefined && v.length < rule.minLength) {
      return [undefined, `${label} must be at least ${rule.minLength} characters`];
    }
    if (rule.maxLength !== undefined && v.length > rule.maxLength) {
      return [undefined, `${label} must be at most ${rule.maxLength} characters`];
    }
    if (type === 'email' && !EMAIL_RE.test(v)) return [undefined, `${label} must be a valid email address`];
    if (type === 'enum' && !rule.values.includes(v)) {
      return [undefined, `${label} must be one of: ${rule.values.join(', ')}`];
    }
    if (rule.pattern && !rule.pattern.test(v)) {
      return [undefined, rule.patternMessage || `${label} has an invalid format`];
    }
    return [v];
  }
  if (type === 'int' || type === 'number') {
    const s = typeof raw === 'string' ? raw.trim() : raw;
    const n = typeof s === 'number' ? s : (s === '' ? NaN : Number(s));
    if (!Number.isFinite(n) || (type === 'int' && !Number.isInteger(n))) {
      return [undefined, `${label} must be ${type === 'int' ? 'a whole number' : 'a number'}`];
    }
    if (rule.min !== undefined && n < rule.min) return [undefined, `${label} must be at least ${rule.min}`];
    if (rule.max !== undefined && n > rule.max) return [undefined, `${label} must be at most ${rule.max}`];
    return [n];
  }
  if (type === 'boolean') {
    if (raw === true || raw === 'true') return [true];
    if (raw === false || raw === 'false') return [false];
    return [undefined, `${label} must be true or false`];
  }
  throw new Error(`validate: unknown rule type "${type}"`);
}

function checkSource(input, rules, fieldErrors) {
  const out = {};
  const src = input && typeof input === 'object' ? input : {};
  for (const [key, rule] of Object.entries(rules)) {
    const label = rule.label || key;
    const raw = src[key];
    if (isMissing(raw)) {
      if (rule.required) fieldErrors[key] = `${label} is required`;
      else if (rule.default !== undefined) out[key] = rule.default;
      continue;
    }
    if (Array.isArray(raw)) { fieldErrors[key] = `${label} must be a single value`; continue; }
    const [value, message] = checkField(raw, rule, label);
    if (message) fieldErrors[key] = message;
    else out[key] = value;
  }
  // Cross-field checks run after every field has its clean value.
  for (const [key, rule] of Object.entries(rules)) {
    if (rule.check && !(key in fieldErrors)) {
      const message = rule.check(out[key], out);
      if (message) fieldErrors[key] = message;
    }
  }
  return out;
}

function validate(schema) {
  for (const part of Object.keys(schema)) {
    if (!['body', 'query', 'params'].includes(part)) throw new Error(`validate: unknown part "${part}"`);
  }
  return function validateMiddleware(req, res, next) {
    const fieldErrors = {};
    const validated = { ...(req.validated || {}) };
    for (const part of ['params', 'query', 'body']) {
      if (schema[part]) validated[part] = checkSource(req[part], schema[part], fieldErrors);
    }
    if (Object.keys(fieldErrors).length > 0) return next(errors.validation(fieldErrors));
    req.validated = validated;
    if (validated.body) req.body = validated.body;
    next();
  };
}

module.exports = { validate };
