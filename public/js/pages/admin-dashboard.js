// W11 Admin Dashboard (FR-17, FR-21): GET /admin/stats, GET /admin/submissions (oldest pending), approve / reject.
import { api } from '../api.js';
import { initPage } from '../layout.js';
import { el, icon, qs, formatDate, skeletonRows, errorState, clear } from '../ui.js';
import { decide } from '../admin.js';

await initPage({ access: 'admin', active: 'dashboard' });
const statsBox = qs('#stats');
const queue = qs('#queue');

function stat(label, value, iconName, href, tone) {
  return el('div', { class: 'col-12 col-md-4' },
    el('a', { href, class: 'card card-elevated stat-card text-decoration-none text-reset h-100' },
      el('div', { class: 'card-body d-flex justify-content-between align-items-center' },
        el('div', {}, el('div', { class: 'text-body-secondary small mb-2' }, label), el('div', { class: 'stat-value' }, String(value))),
        icon(iconName, tone))));
}

async function loadStats() {
  statsBox.replaceChildren(...[1, 2, 3].map(() => el('div', { class: 'col-12 col-md-4' },
    el('div', { class: 'card card-elevated placeholder-glow' }, el('div', { class: 'card-body' }, el('span', { class: 'placeholder col-6', style: 'height:3rem' }))))));
  try {
    const s = await api.stats();
    statsBox.replaceChildren(
      stat('Published destinations', s.destinations, 'geo-alt', '/admin/destinations.html', 'text-brand'),
      stat('Pending submissions', s.pendingSubmissions, 'hourglass-split', '/admin/submissions.html', 'text-warning'),
      stat('Registered users', s.users, 'people', '/admin/users.html', 'text-secondary'));
  } catch (err) {
    errorState(statsBox, err.message, loadStats);
  }
}

async function loadQueue() {
  skeletonRows(queue, 4, 3);
  try {
    const res = await api.adminSubmissions({ status: 'pending', pageSize: 5 });
    if (!res.items.length) {
      clear(queue).append(el('tr', {}, el('td', { colspan: '4', class: 'text-center text-body-secondary py-4' },
        icon('check2-circle', 'me-1'), 'All caught up: no pending submissions.')));
      return;
    }
    clear(queue).append(...res.items.map((s) => {
      const approveBtn = el('button', { type: 'button', class: 'btn btn-sm btn-success' }, icon('check-lg', 'me-1'), 'Approve');
      const rejectBtn = el('button', { type: 'button', class: 'btn btn-sm btn-outline-danger' }, icon('x-lg', 'me-1'), 'Reject');
      const act = async (status, btn) => { if (await decide(s, status, btn)) { loadQueue(); loadStats(); } };
      approveBtn.addEventListener('click', () => act('approved', approveBtn));
      rejectBtn.addEventListener('click', () => act('rejected', rejectBtn));
      return el('tr', {},
        el('td', {}, el('div', { class: 'd-flex align-items-center gap-2' },
          el('img', { src: s.imageUrl, alt: '', class: 'thumb' }),
          el('div', {}, el('a', { href: `/admin/submissions.html?id=${s.submissionId}`, class: 'fw-semibold' }, s.destinationName),
            el('div', { class: 'small text-body-secondary' }, `${s.city} · ${s.categoryName}`, s.destinationId ? ' · edit of a live gem' : '')))),
        el('td', {}, s.submitterUsername),
        el('td', { class: 'text-nowrap' }, formatDate(s.submissionDate)),
        el('td', { class: 'text-end text-nowrap' }, el('div', { class: 'd-inline-flex gap-2' }, approveBtn, rejectBtn)));
    }));
  } catch (err) {
    clear(queue).append(el('tr', {}, el('td', { colspan: '4' }, el('div', { id: 'q-err' }))));
    errorState(qs('#q-err'), err.message, loadQueue);
  }
}

loadStats();
loadQueue();
