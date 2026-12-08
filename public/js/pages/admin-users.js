// W14 Admin Users (FR-21): GET /admin/users, read-only and paged.
import { api } from '../api.js';
import { initPage } from '../layout.js';
import { el, qs, clear, formatDate, skeletonRows, errorState, pagination } from '../ui.js';

await initPage({ access: 'admin', active: 'users' });
const rows = qs('#rows');
const pager = qs('#pager');
const count = qs('#count');
let page = 1;

async function load() {
  skeletonRows(rows, 5, 6);
  pager.replaceChildren();
  try {
    const res = await api.adminUsers({ page, pageSize: 20 });
    count.textContent = `${res.total} ${res.total === 1 ? 'account' : 'accounts'}`;
    clear(rows).append(...res.items.map((u) => el('tr', {},
      el('td', { class: 'text-body-secondary' }, String(u.userId)),
      el('td', { class: 'fw-semibold' }, u.username),
      el('td', { class: 'text-break' }, u.email),
      el('td', {}, el('span', { class: `badge ${u.role === 'admin' ? 'text-bg-warning' : 'text-bg-light border'} text-capitalize` }, u.role)),
      el('td', { class: 'text-nowrap' }, formatDate(u.createdAt)))));
    pagination(pager, res, (p) => { page = p; load(); });
  } catch (err) {
    clear(rows).append(el('tr', {}, el('td', { colspan: '5' }, el('div', { id: 'load-err' }))));
    errorState(qs('#load-err'), err.message, load);
  }
}

load();
