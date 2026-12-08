// W10 User Profile (FR-4, FR-12, FR-20): GET/PUT /users/me, PUT /users/me/password,
// tabs from GET /users/me/reviews, GET /favorites, GET /users/me/submissions.
import { api } from '../api.js';
import { initPage } from '../layout.js';
import {
  el, icon, qs, params, clear, formatDate, stars, toast, setBusy, clearFieldErrors, showFieldErrors, handleFormError,
  formValues, emptyState, errorState, pagination, confirmDialog, statusBadge, goToLogin,
} from '../ui.js';
import { checkUsername, checkEmail, checkNewPassword, compact } from '../forms.js';

const user = await initPage({ access: 'auth', active: 'profile' });
const isUser = user.role === 'user';

// ---------- Profile card + forms ----------
function renderCard(u) {
  qs('#profile-card').replaceChildren(
    el('div', { class: 'd-flex align-items-center gap-3' },
      el('span', { class: 'brand-mark', style: 'width:52px;height:52px;font-size:1.4rem' }, icon('person')),
      el('div', { class: 'min-w-0' },
        el('div', { class: 'fw-semibold fs-5 text-truncate' }, u.username),
        el('div', { class: 'text-body-secondary text-truncate' }, u.email))),
    el('hr'),
    el('div', { class: 'small text-body-secondary' },
      el('div', {}, icon('shield-check', 'me-1'), 'Role: ', el('span', { class: 'text-capitalize' }, u.role)),
      el('div', {}, icon('calendar', 'me-1'), `Member since ${formatDate(u.createdAt)}`)));
  const f = qs('#profile-form');
  f.username.value = u.username;
  f.email.value = u.email;
}

async function loadProfile() {
  try {
    renderCard(await api.profile());
  } catch (err) {
    if (err.status === 401) goToLogin('Please log in again');
    else errorState(qs('#profile-card'), err.message, loadProfile);
  }
}

const profileForm = qs('#profile-form');
profileForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFieldErrors(profileForm);
  const v = formValues(profileForm);
  if (showFieldErrors(profileForm, compact({ username: checkUsername(v.username), email: checkEmail(v.email) }))) return;
  const button = profileForm.querySelector('[type=submit]');
  setBusy(button, true, 'Saving…');
  try {
    const updated = await api.updateProfile({ username: v.username, email: v.email });
    renderCard(updated);
    document.querySelector('.sidebar-account .text-truncate')?.replaceChildren(updated.username);
    toast('Profile updated');
  } catch (err) {
    handleFormError(profileForm, err);
  } finally {
    setBusy(button, false);
  }
});

const pwForm = qs('#password-form');
pwForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFieldErrors(pwForm);
  const currentPassword = pwForm.currentPassword.value;
  const newPassword = pwForm.newPassword.value;
  const confirmPassword = pwForm.confirmPassword.value;
  const fields = compact({
    currentPassword: currentPassword ? undefined : 'Current password is required',
    newPassword: checkNewPassword(newPassword, 'New password'),
    confirmPassword: !confirmPassword ? 'Please confirm the new password'
      : confirmPassword !== newPassword ? 'Passwords do not match' : undefined,
  });
  if (showFieldErrors(pwForm, fields)) return;
  const button = pwForm.querySelector('[type=submit]');
  setBusy(button, true, 'Saving…');
  try {
    await api.changePassword({ currentPassword, newPassword, confirmPassword });
    pwForm.reset();
    toast('Password changed');
  } catch (err) {
    handleFormError(pwForm, err);
  } finally {
    setBusy(button, false);
  }
});

// ---------- Activity tabs (users only: these endpoints are for role "user") ----------
const tabs = qs('#activity');
const body = qs('#tab-body');
const tools = qs('#tab-tools');
const pager = qs('#tab-pager');
let current = 'reviews';
let page = 1;
let statusFilter = '';

function loading() {
  clear(body).append(el('div', { class: 'col-12 placeholder-glow', 'aria-hidden': 'true' },
    el('span', { class: 'placeholder col-12 mb-2', style: 'height:4rem' }),
    el('span', { class: 'placeholder col-12', style: 'height:4rem' })));
  pager.replaceChildren();
}

function rowCard(imageUrl, title, href, ...rest) {
  return el('div', { class: 'col-12' },
    el('div', { class: 'card card-elevated' },
      el('div', { class: 'card-body d-flex gap-3 align-items-start' },
        el('img', { src: imageUrl, alt: '', class: 'thumb flex-shrink-0', style: 'width:84px;height:64px' }),
        el('div', { class: 'flex-grow-1 min-w-0' },
          href ? el('a', { href, class: 'fw-semibold text-reset' }, title) : el('span', { class: 'fw-semibold' }, title),
          ...rest))));
}

async function deleteMyReview(r) {
  if (!(await confirmDialog('This review will be removed permanently.', { title: 'Delete review?', confirmText: 'Delete' }))) return;
  try {
    await api.deleteReview(r.reviewId);
    toast('Review deleted', 'info');
    show(current);
  } catch (err) {
    toast(err.message, 'danger');
  }
}

const LOADERS = {
  async reviews() {
    const res = await api.myReviews({ page, pageSize: 10 });
    if (!res.items.length) {
      emptyState(body, { iconName: 'chat-square-text', message: "You haven't reviewed any places yet.", actionText: 'Explore places', actionHref: '/explore.html' });
      return res;
    }
    body.replaceChildren(...res.items.map((r) => rowCard(r.imageUrl, r.destinationName, `/destination.html?id=${r.destinationId}`,
      el('div', {}, stars(r.rating), el('span', { class: 'small text-body-secondary ms-2' }, formatDate(r.reviewDate), r.updatedAt ? ' · edited' : '')),
      r.comment ? el('p', { class: 'review-comment small mb-2 mt-1' }, r.comment) : null,
      el('div', { class: 'd-flex gap-2 mt-1' },
        el('a', { class: 'btn btn-sm btn-outline-primary', href: `/destination.html?id=${r.destinationId}#my-review` }, icon('pencil', 'me-1'), 'Edit'),
        el('button', { type: 'button', class: 'btn btn-sm btn-outline-danger', onclick: () => deleteMyReview(r) }, icon('trash', 'me-1'), 'Delete')))));
    return res;
  },
  async favorites() {
    const res = await api.favorites({ page, pageSize: 10 });
    if (!res.items.length) {
      emptyState(body, { iconName: 'heart', message: 'No favorites yet.', actionText: 'Explore places', actionHref: '/explore.html' });
      return res;
    }
    body.replaceChildren(...res.items.map((d) => rowCard(d.imageUrl, d.destinationName, `/destination.html?id=${d.destinationId}`,
      el('div', { class: 'small text-body-secondary' }, icon('geo-alt', 'me-1'), `${d.city} · ${d.categoryName}`),
      el('div', { class: 'small' }, stars(d.averageRating), ` ${d.reviewCount ? d.averageRating.toFixed(1) : '–'} (${d.reviewCount})`))));
    return res;
  },
  async submissions() {
    const res = await api.mySubmissions({ page, pageSize: 10, status: statusFilter || undefined });
    if (!res.items.length) {
      emptyState(body, { iconName: 'gem', message: statusFilter ? `No ${statusFilter} submissions.` : "You haven't submitted any gems yet.",
        actionText: 'Add a Gem', actionHref: '/submit.html' });
      return res;
    }
    body.replaceChildren(...res.items.map((s) => rowCard(s.imageUrl, s.destinationName,
      s.destinationId ? `/destination.html?id=${s.destinationId}` : null,
      el('div', { class: 'small text-body-secondary mb-1' }, `${s.city} · ${s.categoryName} · submitted ${formatDate(s.submissionDate)}`),
      el('div', { class: 'd-flex flex-wrap gap-2 align-items-center' }, statusBadge(s.status),
        s.destinationId ? el('span', { class: 'small text-success' }, icon('broadcast', 'me-1'), 'Live') : null,
        el('a', { class: 'btn btn-sm btn-outline-primary ms-auto', href: `/submit.html?id=${s.submissionId}` }, icon('pencil', 'me-1'), 'Edit')))));
    return res;
  },
};

function renderTools() {
  clear(tools);
  if (current !== 'submissions') return;
  const group = el('div', { class: 'btn-group btn-group-sm', role: 'group', 'aria-label': 'Filter by status' });
  for (const [value, label] of [['', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']]) {
    group.append(el('button', { type: 'button', class: `btn btn-outline-secondary ${statusFilter === value ? 'active' : ''}`,
      'aria-pressed': String(statusFilter === value), onclick: () => { statusFilter = value; page = 1; show('submissions'); } }, label));
  }
  tools.append(el('div', { class: 'd-flex flex-wrap gap-2 justify-content-between' }, group,
    el('a', { class: 'btn btn-sm btn-primary', href: '/submit.html' }, icon('plus-circle', 'me-1'), 'Add a Gem')));
}

async function show(tab) {
  current = tab;
  tabs.querySelectorAll('[data-tab]').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  const url = new URL(window.location.href);
  url.searchParams.set('tab', tab);
  window.history.replaceState(null, '', url);
  renderTools();
  loading();
  try {
    const res = await LOADERS[tab]();
    pagination(pager, res, (p) => { page = p; show(tab); });
  } catch (err) {
    if (err.status === 401) goToLogin('Please log in again');
    else errorState(body, err.message, () => show(tab));
  }
}

loadProfile();
if (isUser) {
  tabs.querySelector('ul').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b && b.dataset.tab !== current) { page = 1; show(b.dataset.tab); }
  });
  const wanted = params().get('tab');
  show(LOADERS[wanted] ? wanted : 'reviews');
} else {
  // Admin accounts have a profile but no reviews, favorites or submissions of their own.
  clear(tabs).append(el('div', { class: 'card card-elevated' }, el('div', { class: 'card-body' },
    el('h2', {}, 'Administrator account'),
    el('p', { class: 'text-body-secondary' }, 'Manage the platform from the admin dashboard.'),
    el('a', { class: 'btn btn-primary', href: '/admin/' }, icon('speedometer2', 'me-1'), 'Go to Dashboard'))));
}
