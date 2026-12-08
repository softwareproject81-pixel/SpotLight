/**
 * Shared UI helpers (UI/UX doc §2 "Interaction states").
 * Security rule (SDD §7.2): user data is only ever put on the page with textContent / attributes,
 * never with innerHTML. el() below does that for you.
 */

/** el('a', { href: '/x', class: 'btn' }, 'text', childNode) -> element. Strings become text nodes. */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const c of children.flat()) {
    if (c === undefined || c === null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Bootstrap icon: icon('heart-fill') */
export function icon(name, extra = '') {
  return el('i', { class: `bi bi-${name} ${extra}`.trim(), 'aria-hidden': 'true' });
}

export function clear(node) {
  node.replaceChildren();
  return node;
}

export const qs = (sel, root = document) => root.querySelector(sel);
export const params = () => new URLSearchParams(window.location.search);

export function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

// ---------- Flash messages across a redirect ----------
export function setFlash(message, type = 'info') {
  sessionStorage.setItem('spotlight.flash', JSON.stringify({ message, type }));
}
export function consumeFlash() {
  const raw = sessionStorage.getItem('spotlight.flash');
  if (!raw) return;
  sessionStorage.removeItem('spotlight.flash');
  try {
    const { message, type } = JSON.parse(raw);
    toast(message, type);
  } catch { /* ignore */ }
}

/** Only same-site paths are accepted as ?next= targets (no open redirects). */
export function safeNext(value, fallback = '/') {
  if (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\')) return value;
  return fallback;
}

export function currentPath() {
  return window.location.pathname + window.location.search;
}

export function goToLogin(message = 'Please log in to continue') {
  setFlash(message, 'warning');
  window.location.href = `/login.html?next=${encodeURIComponent(currentPath())}`;
}

// ---------- Toasts (top-right, 4 s) ----------
export function toast(message, type = 'success', action) {
  let box = document.getElementById('toast-box');
  if (!box) {
    box = el('div', { id: 'toast-box', class: 'toast-container position-fixed top-0 end-0 p-3', 'aria-live': 'polite' });
    document.body.append(box);
  }
  const colors = { success: 'text-bg-success', danger: 'text-bg-danger', warning: 'text-bg-warning', info: 'text-bg-dark' };
  const t = el('div', { class: `toast align-items-center border-0 ${colors[type] || colors.info}`, role: 'status' },
    el('div', { class: 'd-flex' },
      el('div', { class: 'toast-body' }, message),
      action ? el('button', { type: 'button', class: 'btn btn-sm btn-light my-auto fw-semibold', 'data-bs-dismiss': 'toast',
        onclick: action.onClick }, action.label) : null,
      el('button', { type: 'button', class: `btn-close ${type === 'warning' ? '' : 'btn-close-white'} me-2 m-auto`, 'data-bs-dismiss': 'toast', 'aria-label': 'Close' })));
  box.append(t);
  const bsToast = new window.bootstrap.Toast(t, { delay: 4000 });
  t.addEventListener('hidden.bs.toast', () => t.remove());
  bsToast.show();
}

// ---------- Busy buttons ----------
export function setBusy(button, busy, busyText) {
  if (!button) return;
  if (busy) {
    button.dataset.label = button.dataset.label || button.innerHTML;
    button.disabled = true;
    button.replaceChildren(el('span', { class: 'spinner-border spinner-border-sm me-2', 'aria-hidden': 'true' }), busyText || 'Please wait…');
  } else {
    button.disabled = false;
    if (button.dataset.label !== undefined) button.innerHTML = button.dataset.label; // our own markup, not user data
    delete button.dataset.label;
  }
}

// ---------- Form errors: red border + message under each field ----------
export function clearFieldErrors(form) {
  form.querySelectorAll('.is-invalid').forEach((n) => n.classList.remove('is-invalid'));
  form.querySelectorAll('.invalid-feedback[data-auto]').forEach((n) => n.remove());
  const alert = form.querySelector('[data-form-alert]');
  if (alert) { alert.classList.add('d-none'); alert.textContent = ''; }
}

export function showFieldErrors(form, fields = {}) {
  let first = null;
  for (const [name, message] of Object.entries(fields)) {
    const input = form.querySelector(`[name="${CSS.escape(name)}"]`);
    if (!input) continue;
    input.classList.add('is-invalid');
    const fb = el('div', { class: 'invalid-feedback', 'data-auto': true }, message);
    const holder = input.closest('[data-field]') || input.parentElement;
    holder.append(fb);
    first = first || input;
  }
  if (first) first.focus();
  return first !== null;
}

export function showFormAlert(form, message) {
  const alert = form.querySelector('[data-form-alert]');
  if (alert) {
    alert.textContent = message;
    alert.classList.remove('d-none');
  } else {
    toast(message, 'danger');
  }
}

/** Standard handling of a failed form submit. Returns true when handled. */
export function handleFormError(form, err) {
  if (err.status === 401 && err.code === 'UNAUTHORIZED') {
    goToLogin('Please log in again');
    return true;
  }
  const hasFields = err.fields && showFieldErrors(form, err.fields);
  if (!hasFields) showFormAlert(form, err.message);
  return true;
}

/** Turns a form into a plain object of trimmed strings. */
export function formValues(form) {
  const out = {};
  for (const [k, v] of new FormData(form).entries()) {
    if (typeof v === 'string') out[k] = v.trim();
  }
  return out;
}

// ---------- Loading / empty / error states ----------
export function skeletonCards(container, count = 8) {
  clear(container);
  for (let i = 0; i < count; i += 1) {
    container.append(el('div', { class: 'col' },
      el('div', { class: 'card h-100 placeholder-glow', 'aria-hidden': 'true' },
        el('div', { class: 'card-img-top placeholder ratio ratio-4x3' }),
        el('div', { class: 'card-body' },
          el('span', { class: 'placeholder col-8 mb-2' }), el('br'),
          el('span', { class: 'placeholder col-5' })))));
  }
}

export function skeletonRows(tbody, cols, count = 5) {
  clear(tbody);
  for (let i = 0; i < count; i += 1) {
    tbody.append(el('tr', { class: 'placeholder-glow', 'aria-hidden': 'true' },
      Array.from({ length: cols }, () => el('td', {}, el('span', { class: 'placeholder col-10' })))));
  }
}

export function emptyState(container, { iconName = 'inbox', message, actionText, actionHref, onAction }) {
  clear(container);
  const action = actionText
    ? el(actionHref ? 'a' : 'button', { class: 'btn btn-primary mt-2', href: actionHref, type: actionHref ? undefined : 'button', onclick: onAction }, actionText)
    : null;
  container.append(el('div', { class: 'state-box col-12' }, icon(iconName, 'state-icon'), el('p', { class: 'mb-1' }, message), action));
}

export function errorState(container, message, onRetry) {
  clear(container);
  container.append(el('div', { class: 'state-box col-12', role: 'alert' },
    icon('exclamation-triangle', 'state-icon text-danger'),
    el('p', { class: 'mb-1' }, message || 'Something went wrong while loading.'),
    onRetry ? el('button', { class: 'btn btn-outline-primary mt-2', type: 'button', onclick: onRetry }, icon('arrow-clockwise', 'me-1'), 'Retry') : null));
}

// ---------- Ratings ----------
export function stars(rating, { size = '' } = {}) {
  const r = Math.round(Number(rating) * 2) / 2;
  const wrap = el('span', { class: `stars ${size}`, role: 'img', 'aria-label': `${Number(rating).toFixed(1)} out of 5 stars` });
  for (let i = 1; i <= 5; i += 1) {
    wrap.append(icon(r >= i ? 'star-fill' : r >= i - 0.5 ? 'star-half' : 'star'));
  }
  return wrap;
}

export function ratingLine(averageRating, reviewCount) {
  return el('span', { class: 'rating-line' },
    stars(averageRating),
    el('span', { class: 'ms-1 fw-semibold' }, reviewCount ? Number(averageRating).toFixed(1) : '–'),
    el('span', { class: 'text-body-secondary ms-1' }, `(${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'})`));
}

// ---------- Destination card ----------
/**
 * @param d DestinationCard from the API
 * @param opts.favoriteButton  show the heart (users only)
 * @param opts.onFavorite(d, button)  heart click handler
 */
export function destinationCard(d, { favoriteButton = false, onFavorite } = {}) {
  const href = `/destination.html?id=${encodeURIComponent(d.destinationId)}`;
  const heart = favoriteButton
    ? el('button', {
      type: 'button',
      class: `btn btn-light btn-favorite ${d.isFavorite ? 'is-saved' : ''}`,
      'aria-pressed': d.isFavorite ? 'true' : 'false',
      'aria-label': d.isFavorite ? `Remove ${d.destinationName} from favorites` : `Save ${d.destinationName} to favorites`,
      title: d.isFavorite ? 'Remove from favorites' : 'Save to favorites',
      onclick: (e) => { e.preventDefault(); onFavorite && onFavorite(d, e.currentTarget); },
    }, icon(d.isFavorite ? 'heart-fill' : 'heart'))
    : null;
  return el('div', { class: 'col' },
    el('article', { class: 'card gem-card h-100' },
      el('div', { class: 'gem-img-wrap' },
        el('img', { src: d.imageUrl, alt: d.destinationName, class: 'card-img-top', loading: 'lazy' }),
        el('span', { class: 'badge category-badge' }, d.categoryName),
        heart),
      el('div', { class: 'card-body' },
        el('h3', { class: 'h6 card-title mb-1' }, el('a', { href, class: 'stretched-link text-reset text-decoration-none' }, d.destinationName)),
        el('p', { class: 'small text-body-secondary mb-2' }, icon('geo-alt', 'me-1'), d.city),
        ratingLine(d.averageRating, d.reviewCount))));
}

// ---------- Pagination ----------
export function pagination(container, { page, pageSize, total }, onPage) {
  clear(container);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return;
  const item = (label, target, { disabled = false, active = false, aria } = {}) =>
    el('li', { class: `page-item ${disabled ? 'disabled' : ''} ${active ? 'active' : ''}` },
      el('button', { type: 'button', class: 'page-link', 'aria-label': aria, 'aria-current': active ? 'page' : undefined,
        disabled, onclick: () => onPage(target) }, label));
  const ul = el('ul', { class: 'pagination justify-content-center flex-wrap' });
  ul.append(item('‹', page - 1, { disabled: page <= 1, aria: 'Previous page' }));
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  const end = Math.min(pages, start + 4);
  for (let p = start; p <= end; p += 1) ul.append(item(String(p), p, { active: p === page }));
  ul.append(item('›', page + 1, { disabled: page >= pages, aria: 'Next page' }));
  container.append(el('nav', { 'aria-label': 'Pages' }, ul));
}

// ---------- Confirmation dialog ----------
export function confirmDialog(message, { title = 'Are you sure?', confirmText = 'Confirm', danger = true } = {}) {
  return new Promise((resolve) => {
    const okBtn = el('button', { type: 'button', class: `btn ${danger ? 'btn-danger' : 'btn-primary'}` }, confirmText);
    const modal = el('div', { class: 'modal fade', tabindex: '-1', 'aria-hidden': 'true' },
      el('div', { class: 'modal-dialog modal-dialog-centered' },
        el('div', { class: 'modal-content' },
          el('div', { class: 'modal-header' }, el('h2', { class: 'modal-title h5' }, title),
            el('button', { type: 'button', class: 'btn-close', 'data-bs-dismiss': 'modal', 'aria-label': 'Close' })),
          el('div', { class: 'modal-body' }, el('p', { class: 'mb-0' }, message)),
          el('div', { class: 'modal-footer' },
            el('button', { type: 'button', class: 'btn btn-outline-secondary', 'data-bs-dismiss': 'modal' }, 'Cancel'), okBtn))));
    document.body.append(modal);
    const bs = new window.bootstrap.Modal(modal);
    let result = false;
    okBtn.addEventListener('click', () => { result = true; bs.hide(); });
    modal.addEventListener('hidden.bs.modal', () => { modal.remove(); resolve(result); });
    bs.show();
  });
}

// ---------- Star picker (review form) ----------
export function starPicker(input) {
  const wrap = el('div', { class: 'star-picker', role: 'radiogroup', 'aria-label': 'Rating' });
  const buttons = [];
  // Only the icon's class changes (never replace the node under the pointer, or the click is lost).
  const paint = (value) => buttons.forEach((b, i) => {
    b.firstChild.className = `bi bi-${i < value ? 'star-fill' : 'star'}`;
    b.setAttribute('aria-checked', String(i + 1 === Number(input.value)));
  });
  for (let i = 1; i <= 5; i += 1) {
    const b = el('button', { type: 'button', class: 'btn btn-link p-0 me-1', role: 'radio', 'aria-label': `${i} star${i > 1 ? 's' : ''}`,
      onclick: () => {
        input.value = String(i);
        input.classList.remove('is-invalid');
        wrap.parentElement?.querySelectorAll('.invalid-feedback[data-auto]').forEach((n) => n.remove());
        paint(i);
      },
      onmouseenter: () => paint(i), onmouseleave: () => paint(Number(input.value) || 0) }, icon('star'));
    buttons.push(b);
    wrap.append(b);
  }
  paint(Number(input.value) || 0);
  wrap.setValue = (v) => { input.value = v ? String(v) : ''; paint(Number(v) || 0); };
  return wrap;
}

// ---------- Status badges (green / amber / red) and category icons ----------
export function statusBadge(status) {
  const cls = { pending: 'text-bg-warning', approved: 'text-bg-success', rejected: 'text-bg-danger' }[status] || 'text-bg-secondary';
  return el('span', { class: `badge status-badge ${cls}` }, status);
}

const CATEGORY_ICONS = { Nature: 'tree', Cafes: 'cup-hot', Parks: 'flower1', 'Cultural/Historical': 'bank' };
export function categoryIcon(name) {
  return CATEGORY_ICONS[name] || 'geo-alt';
}
