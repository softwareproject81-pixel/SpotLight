/**
 * SpotLight API client. Every page talks to the server only through these functions.
 * Same origin, session cookie sent automatically. Errors are thrown as ApiError with
 * the server's { code, message, fields } (docs/spotlight_openapi.yaml, Error schema).
 */

export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields || {};
  }
}

const NETWORK_MESSAGE = 'Could not reach SpotLight. Check your connection and try again.';

/**
 * request('GET', '/destinations', { query: { q } })
 * request('POST', '/favorites', { body: { destinationId } })
 * request('POST', '/submissions', { form: formDataWithImage })
 */
export async function request(method, path, { query, body, form } = {}) {
  let url = `/api${path}`;
  if (query) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') params.set(k, v);
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }
  const init = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } };
  if (form) init.body = form;
  else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE);
  }
  if (res.status === 204) return null;
  let data = null;
  try {
    data = await res.json();
  } catch {
    if (!res.ok) throw new ApiError(res.status, 'SERVER_ERROR', 'Something went wrong. Please try again.');
  }
  if (!res.ok) {
    const e = (data && data.error) || {};
    throw new ApiError(res.status, e.code || 'SERVER_ERROR', e.message || 'Something went wrong. Please try again.', e.fields);
  }
  return data;
}

export const api = {
  // Accounts (#1-#7)
  register: (body) => request('POST', '/auth/register', { body }),
  login: (body) => request('POST', '/auth/login', { body }),
  logout: () => request('POST', '/auth/logout'),
  me: () => request('GET', '/auth/me'),
  profile: () => request('GET', '/users/me'),
  updateProfile: (body) => request('PUT', '/users/me', { body }),
  changePassword: (body) => request('PUT', '/users/me/password', { body }),
  myReviews: (query) => request('GET', '/users/me/reviews', { query }),
  mySubmissions: (query) => request('GET', '/users/me/submissions', { query }),

  // Catalog (#10-#13)
  categories: () => request('GET', '/categories'),
  cities: () => request('GET', '/cities'),
  destinations: (query) => request('GET', '/destinations', { query }),
  destination: (id) => request('GET', `/destinations/${encodeURIComponent(id)}`),

  // Reviews (#14-#17)
  reviews: (id, query) => request('GET', `/destinations/${encodeURIComponent(id)}/reviews`, { query }),
  addReview: (id, body) => request('POST', `/destinations/${encodeURIComponent(id)}/reviews`, { body }),
  updateReview: (reviewId, body) => request('PUT', `/reviews/${encodeURIComponent(reviewId)}`, { body }),
  deleteReview: (reviewId) => request('DELETE', `/reviews/${encodeURIComponent(reviewId)}`),

  // Favorites (#18-#20)
  favorites: (query) => request('GET', '/favorites', { query }),
  addFavorite: (destinationId) => request('POST', '/favorites', { body: { destinationId } }),
  removeFavorite: (destinationId) => request('DELETE', `/favorites/${encodeURIComponent(destinationId)}`),

  // Submissions (#21-#23)
  createSubmission: (form) => request('POST', '/submissions', { form }),
  submission: (id) => request('GET', `/submissions/${encodeURIComponent(id)}`),
  updateSubmission: (id, form) => request('PUT', `/submissions/${encodeURIComponent(id)}`, { form }),

  // Admin (#24-#29)
  stats: () => request('GET', '/admin/stats'),
  adminSubmissions: (query) => request('GET', '/admin/submissions', { query }),
  decideSubmission: (id, status) => request('PATCH', `/admin/submissions/${encodeURIComponent(id)}/status`, { body: { status } }),
  adminUpdateDestination: (id, form) => request('PUT', `/admin/destinations/${encodeURIComponent(id)}`, { form }),
  adminDeleteDestination: (id) => request('DELETE', `/admin/destinations/${encodeURIComponent(id)}`),
  adminUsers: (query) => request('GET', '/admin/users', { query }),
};
