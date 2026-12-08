// W05 Destination Details (FR-7, FR-9, FR-13, FR-14) + W06 Reviews and Ratings (FR-10, FR-11, FR-12, FR-22)
import { api } from '../api.js';
import { initPage } from '../layout.js';
import {
  el, icon, qs, params, clear, formatDate, stars, ratingLine, toast, setBusy, confirmDialog, errorState,
  emptyState, pagination, starPicker, clearFieldErrors, handleFormError, goToLogin, currentPath, categoryIcon,
} from '../ui.js';
import { toggleFavorite } from '../favorites.js';

const REVIEW_PAGE_SIZE = 10;
const user = await initPage({ access: 'all', active: 'explore' });
const isUser = user && user.role === 'user';
const isAdmin = user && user.role === 'admin';
const id = Number.parseInt(params().get('id'), 10);

const detailBox = qs('#detail');
const section = qs('#reviews-section');
const myBox = qs('#my-review');
const items = qs('#review-items');
const pager = qs('#review-pager');

let destination = null;
let ratingHolder = null;
let reviewPage = 1;

const safeHttps = (url) => (typeof url === 'string' && url.startsWith('https://') ? url : null);

function notFound() {
  document.title = 'Not found · SpotLight';
  clear(detailBox).append(el('div', { class: 'state-box' },
    icon('geo', 'state-icon'),
    el('h1', { class: 'h4' }, 'This place is not available'),
    el('p', {}, 'It may have been removed, or the link is wrong.'),
    el('a', { class: 'btn btn-primary', href: '/explore.html' }, 'Back to Explore')));
  section.classList.add('d-none');
}

function renderDetail(d) {
  document.title = `${d.destinationName} · SpotLight`;
  ratingHolder = el('div', { class: 'mb-3' }, ratingLine(d.averageRating, d.reviewCount));

  const actions = el('div', { class: 'd-flex flex-wrap gap-2 mb-4' });
  const maps = safeHttps(d.googleMapsLink);
  if (maps) {
    actions.append(el('a', { class: 'btn btn-primary', href: maps, target: '_blank', rel: 'noopener noreferrer' },
      icon('map', 'me-1'), 'Open in Google Maps'));
  }
  const booking = safeHttps(d.bookingLink);
  if (booking) {
    actions.append(el('a', { class: 'btn btn-outline-primary', href: booking, target: '_blank', rel: 'noopener noreferrer' },
      icon('calendar-check', 'me-1'), 'Book on Booking.com'));
  }
  if (isUser) {
    const save = el('button', { type: 'button', class: `btn btn-outline-danger btn-save ${d.isFavorite ? 'is-saved' : ''}`,
      'data-with-text': '1', 'aria-pressed': String(d.isFavorite) },
    icon(d.isFavorite ? 'heart-fill' : 'heart'), d.isFavorite ? ' Saved' : ' Save');
    save.addEventListener('click', () => toggleFavorite(d, save));
    actions.append(save);
  } else if (!user) {
    actions.append(el('a', { class: 'btn btn-outline-secondary', href: `/login.html?next=${encodeURIComponent(currentPath())}` },
      icon('heart', 'me-1'), 'Log in to save'));
  }
  if (isAdmin) {
    actions.append(el('a', { class: 'btn btn-outline-secondary', href: `/admin/destinations.html?edit=${d.destinationId}` },
      icon('pencil', 'me-1'), 'Edit (admin)'));
  }

  clear(detailBox).append(el('div', { class: 'row g-4' },
    el('div', { class: 'col-lg-7' },
      el('div', { class: 'detail-hero' }, el('img', { src: d.imageUrl, alt: d.destinationName }))),
    el('div', { class: 'col-lg-5' },
      el('div', { class: 'd-flex flex-wrap gap-2 mb-2' },
        el('span', { class: 'badge rounded-pill text-bg-light border' }, icon(categoryIcon(d.categoryName), 'me-1'), d.categoryName),
        el('span', { class: 'badge rounded-pill text-bg-light border' }, icon('geo-alt', 'me-1'), d.city)),
      el('h1', { class: 'mb-2' }, d.destinationName),
      ratingHolder,
      actions,
      el('h2', { class: 'h6 text-uppercase text-body-secondary' }, 'About'),
      el('p', { class: 'description' }, d.description),
      el('p', { class: 'small text-body-secondary mb-0' }, icon('pin-map', 'me-1'),
        `${Number(d.latitude).toFixed(5)}, ${Number(d.longitude).toFixed(5)} · Added ${formatDate(d.createdAt)}`))));
}

function updateRating(averageRating, reviewCount) {
  destination.averageRating = averageRating;
  destination.reviewCount = reviewCount;
  if (ratingHolder) ratingHolder.replaceChildren(ratingLine(averageRating, reviewCount));
}

// ---------- My review panel ----------
function renderMyReview() {
  clear(myBox);
  const body = el('div', { class: 'card-body' });
  myBox.append(body);

  if (!user) {
    body.append(el('h2', { class: 'h5' }, 'Rate this place'),
      el('p', { class: 'text-body-secondary' }, 'Log in to leave a rating and review.'),
      el('a', { class: 'btn btn-primary', href: `/login.html?next=${encodeURIComponent(currentPath())}` }, 'Log In'));
    return;
  }
  if (isAdmin) {
    body.append(el('h2', { class: 'h5' }, 'Moderation'),
      el('p', { class: 'text-body-secondary mb-0' }, 'As an admin you can delete any review in the list.'));
    return;
  }
  const mine = destination.myReview;
  if (mine) {
    body.append(
      el('div', { class: 'd-flex justify-content-between align-items-start mb-2' },
        el('h2', { class: 'h5 mb-0' }, 'Your review'),
        el('div', { class: 'btn-group btn-group-sm' },
          el('button', { type: 'button', class: 'btn btn-outline-primary', onclick: () => renderForm(mine) }, icon('pencil', 'me-1'), 'Edit'),
          el('button', { type: 'button', class: 'btn btn-outline-danger', onclick: (e) => deleteReview(mine.reviewId, e.currentTarget) }, icon('trash', 'me-1'), 'Delete'))),
      stars(mine.rating, { size: 'fs-5' }),
      el('p', { class: 'small text-body-secondary mb-2' }, formatDate(mine.reviewDate), mine.updatedAt ? ' · edited' : ''),
      mine.comment ? el('p', { class: 'review-comment mb-0' }, mine.comment) : el('p', { class: 'text-body-secondary mb-0 fst-italic' }, 'No comment'));
    return;
  }
  renderForm(null);
}

function renderForm(existing) {
  clear(myBox);
  const ratingInput = el('input', { type: 'hidden', name: 'rating', value: existing ? existing.rating : '' });
  const picker = starPicker(ratingInput);
  const comment = el('textarea', { name: 'comment', id: 'comment', class: 'form-control', rows: '4', maxlength: '1000',
    placeholder: 'What did you like? Any tips for other visitors?' });
  comment.value = existing && existing.comment ? existing.comment : '';
  const counter = el('div', { class: 'form-text text-end' }, `${comment.value.length}/1000`);
  comment.addEventListener('input', () => { counter.textContent = `${comment.value.length}/1000`; });
  const submit = el('button', { type: 'submit', class: 'btn btn-primary' }, existing ? 'Save changes' : 'Post review');

  const form = el('form', { class: 'card-body', novalidate: true },
    el('h2', { class: 'h5' }, existing ? 'Edit your review' : 'Rate this place'),
    el('div', { 'data-form-alert': true, class: 'alert alert-danger d-none', role: 'alert' }),
    el('div', { class: 'mb-3', 'data-field': true },
      el('span', { class: 'form-label d-block fw-semibold' }, 'Your rating ', el('span', { class: 'text-danger' }, '*')),
      picker, ratingInput),
    el('div', { class: 'mb-3', 'data-field': true },
      el('label', { for: 'comment', class: 'form-label fw-semibold' }, 'Comment ', el('span', { class: 'text-body-secondary fw-normal' }, '(optional)')),
      comment, counter),
    el('div', { class: 'd-flex gap-2' }, submit,
      existing ? el('button', { type: 'button', class: 'btn btn-outline-secondary', onclick: renderMyReview }, 'Cancel') : null));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFieldErrors(form);
    const rating = Number(ratingInput.value);
    if (!rating) {
      ratingInput.classList.add('is-invalid');
      picker.after(el('div', { class: 'invalid-feedback d-block', 'data-auto': true }, 'Choose a rating from 1 to 5 stars'));
      return;
    }
    const body = { rating, comment: comment.value.trim() || undefined };
    setBusy(submit, true, 'Saving…');
    try {
      const result = existing ? await api.updateReview(existing.reviewId, body) : await api.addReview(id, body);
      destination.myReview = result.review;
      updateRating(result.averageRating, result.reviewCount);
      toast(existing ? 'Your review was updated' : 'Thanks! Your review is posted');
      renderMyReview();
      reviewPage = 1;
      loadReviews();
    } catch (err) {
      setBusy(submit, false);
      if (err.code === 'ALREADY_REVIEWED') {
        toast(err.message, 'warning');
        await loadDetail();
        return;
      }
      handleFormError(form, err);
    }
  });
  myBox.append(form);
}

async function deleteReview(reviewId, button) {
  const ok = await confirmDialog('This review will be removed permanently.', { title: 'Delete review?', confirmText: 'Delete' });
  if (!ok) return;
  setBusy(button, true, '');
  try {
    await api.deleteReview(reviewId);
    toast('Review deleted', 'info');
    await loadDetail();
  } catch (err) {
    setBusy(button, false);
    if (err.status === 401) goToLogin('Please log in again');
    else toast(err.message, 'danger');
  }
}

// ---------- Review list ----------
async function loadReviews() {
  clear(items).append(el('div', { class: 'placeholder-glow', 'aria-hidden': 'true' },
    el('span', { class: 'placeholder col-6 mb-2' }), el('br'), el('span', { class: 'placeholder col-10' })));
  pager.replaceChildren();
  try {
    const page = await api.reviews(id, { page: reviewPage, pageSize: REVIEW_PAGE_SIZE });
    qs('#reviews-title').textContent = `Reviews (${page.total})`;
    if (!page.items.length) {
      emptyState(items, { iconName: 'chat-square-text', message: 'No reviews yet. Be the first to share your experience.' });
      return;
    }
    clear(items);
    for (const r of page.items) {
      const own = user && r.userId === user.userId;
      items.append(el('div', { class: 'review-item py-3' },
        el('div', { class: 'd-flex justify-content-between align-items-start gap-2' },
          el('div', {},
            el('span', { class: 'fw-semibold' }, r.username),
            own ? el('span', { class: 'badge text-bg-light border ms-2' }, 'You') : null,
            el('div', {}, stars(r.rating), el('span', { class: 'small text-body-secondary ms-2' },
              formatDate(r.reviewDate), r.updatedAt ? ' · edited' : ''))),
          isAdmin ? el('button', { type: 'button', class: 'btn btn-sm btn-outline-danger', 'aria-label': `Delete review by ${r.username}`,
            onclick: (e) => deleteReview(r.reviewId, e.currentTarget) }, icon('trash')) : null),
        r.comment ? el('p', { class: 'review-comment mb-0 mt-2' }, r.comment) : null));
    }
    pagination(pager, page, (p) => { reviewPage = p; loadReviews(); });
  } catch (err) {
    errorState(items, err.message, loadReviews);
  }
}

async function loadDetail() {
  if (!Number.isInteger(id) || id < 1) { notFound(); return; }
  try {
    destination = await api.destination(id);
  } catch (err) {
    if (err.status === 404 || err.status === 400) { notFound(); return; }
    errorState(detailBox, err.message, loadDetail);
    return;
  }
  renderDetail(destination);
  section.classList.remove('d-none');
  renderMyReview();
  reviewPage = 1;
  loadReviews();
}

loadDetail();
