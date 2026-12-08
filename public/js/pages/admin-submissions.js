// W12 Admin Submissions (FR-17, FR-18): GET /admin/submissions?status=, GET /submissions/{id}, PATCH .../status.
import { api } from '../api.js';
import { initPage } from '../layout.js';
import { el, icon, qs, params, clear, formatDate, statusBadge, emptyState, errorState, pagination } from '../ui.js';
import { decide } from '../admin.js';

await initPage({ access: 'admin', active: 'submissions' });
const list = qs('#list');
const detail = qs('#detail');
const pager = qs('#pager');
const tabs = qs('#status-tabs');

let status = 'pending';
let page = 1;
let selectedId = Number.parseInt(params().get('id'), 10) || null;

function placeholderDetail() {
  clear(detail).append(el('div', { class: 'state-box' }, icon('hand-index', 'state-icon'), el('p', { class: 'mb-0' }, 'Select a submission to see its details.')));
}

function info(label, value) {
  return [el('dt', { class: 'col-sm-4 text-body-secondary fw-normal' }, label), el('dd', { class: 'col-sm-8' }, value)];
}

function link(url) {
  return url && url.startsWith('https://') ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'text-break' }, url) : '—';
}

function showDetail(s) {
  selectedId = s.submissionId;
  list.querySelectorAll('[data-id]').forEach((n) => n.classList.toggle('active', Number(n.dataset.id) === s.submissionId));
  const actions = el('div', { class: 'd-flex flex-wrap gap-2 mt-3' });
  if (s.status === 'pending') {
    const approveBtn = el('button', { type: 'button', class: 'btn btn-success' }, icon('check-lg', 'me-1'),
      s.destinationId ? 'Approve changes' : 'Approve and publish');
    const rejectBtn = el('button', { type: 'button', class: 'btn btn-outline-danger' }, icon('x-lg', 'me-1'), 'Reject');
    const act = async (st, btn) => {
      const result = await decide(s, st, btn);
      if (!result) return;
      if (result.stale) { loadList(); return; }
      showDetail(result);
      loadList(false);
    };
    approveBtn.addEventListener('click', () => act('approved', approveBtn));
    rejectBtn.addEventListener('click', () => act('rejected', rejectBtn));
    actions.append(approveBtn, rejectBtn);
  }
  if (s.destinationId) {
    actions.append(el('a', { class: 'btn btn-outline-secondary', href: `/destination.html?id=${s.destinationId}` }, icon('box-arrow-up-right', 'me-1'), 'View live page'));
  }

  clear(detail).append(el('div', {},
    el('div', { class: 'd-flex justify-content-between align-items-start gap-2 mb-3' },
      el('h2', { class: 'h4 mb-0' }, s.destinationName), statusBadge(s.status)),
    s.destinationId && s.status === 'pending'
      ? el('div', { class: 'alert alert-info py-2 small' }, icon('info-circle', 'me-1'), 'This is an edit of a published gem. Approving updates the live page.')
      : null,
    el('img', { src: s.imageUrl, alt: s.destinationName, class: 'mb-3' }),
    el('p', { class: 'description' }, s.description),
    el('dl', { class: 'row small mb-0' },
      ...info('City', s.city),
      ...info('Category', s.categoryName),
      ...info('Coordinates', el('a', { href: `https://www.google.com/maps/search/?api=1&query=${s.latitude},${s.longitude}`, target: '_blank', rel: 'noopener noreferrer' },
        `${s.latitude}, ${s.longitude}`)),
      ...info('Google Maps link', link(s.googleMapsLink)),
      ...info('Booking.com link', link(s.bookingLink)),
      ...info('Submitted by', s.submitterUsername),
      ...info('Submitted', formatDate(s.submissionDate)),
      ...(s.reviewedAt ? info('Decided', formatDate(s.reviewedAt)) : [])),
    actions));
}

async function loadList(resetDetail = true) {
  tabs.querySelectorAll('[data-status]').forEach((b) => b.classList.toggle('active', b.dataset.status === status));
  clear(list).append(...[1, 2, 3].map(() => el('div', { class: 'list-group-item placeholder-glow', 'aria-hidden': 'true' },
    el('span', { class: 'placeholder col-7' }), el('br'), el('span', { class: 'placeholder col-4' }))));
  pager.replaceChildren();
  try {
    const res = await api.adminSubmissions({ status, page, pageSize: 10 });
    if (!res.items.length) {
      if (page > 1) { page -= 1; loadList(resetDetail); return; }
      emptyState(list, { iconName: status === 'pending' ? 'check2-circle' : 'inbox',
        message: status === 'pending' ? 'No pending submissions. All caught up!' : `No ${status} submissions.` });
      if (resetDetail) placeholderDetail();
      return;
    }
    clear(list).append(...res.items.map((s) => el('button', {
      type: 'button', class: `list-group-item list-group-item-action ${s.submissionId === selectedId ? 'active' : ''}`,
      'data-id': s.submissionId, onclick: () => showDetail(s),
    },
    el('div', { class: 'd-flex gap-2 align-items-center' },
      el('img', { src: s.imageUrl, alt: '', class: 'thumb' }),
      el('div', { class: 'min-w-0 flex-grow-1' },
        el('div', { class: 'fw-semibold text-truncate' }, s.destinationName),
        el('div', { class: 'small text-body-secondary text-truncate' }, `${s.city} · ${s.submitterUsername} · ${formatDate(s.submissionDate)}`)),
      s.destinationId && s.status === 'pending' ? el('span', { class: 'badge text-bg-info' }, 'Edit') : null))));
    pagination(pager, res, (p) => { page = p; loadList(); });
    if (resetDetail) {
      const selected = res.items.find((s) => s.submissionId === selectedId);
      if (selected) showDetail(selected);
      else placeholderDetail();
    }
  } catch (err) {
    errorState(list, err.message, () => loadList(resetDetail));
  }
}

tabs.addEventListener('click', (e) => {
  const b = e.target.closest('[data-status]');
  if (!b) return;
  status = b.dataset.status;
  page = 1;
  selectedId = null;
  loadList();
});

// Deep link from the dashboard: ?id=<submissionId>
if (selectedId) {
  try {
    const s = await api.submission(selectedId);
    status = s.status;
    showDetail(s);
    loadList(false);
  } catch {
    selectedId = null;
    loadList();
  }
} else {
  loadList();
}
