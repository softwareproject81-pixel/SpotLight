'use strict';
/**
 * Pagination helpers (API conventions: page default 1, pageSize default 12, max 50).
 *   const { page, pageSize, limit, offset } = pageParams(req.validated.query);
 *   ... SELECT ... LIMIT ? OFFSET ?  (pass limit and offset as params) ...
 *   res.json(pageResult(items, total, page, pageSize));
 */
const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 50;

function toInt(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function pageParams({ page, pageSize } = {}) {
  const p = Math.max(1, toInt(page, 1));
  const size = Math.min(MAX_PAGE_SIZE, Math.max(1, toInt(pageSize, DEFAULT_PAGE_SIZE)));
  return { page: p, pageSize: size, limit: size, offset: (p - 1) * size };
}

function pageResult(items, total, page, pageSize) {
  return { items, page, pageSize, total: Number(total) };
}

module.exports = { pageParams, pageResult, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE };
