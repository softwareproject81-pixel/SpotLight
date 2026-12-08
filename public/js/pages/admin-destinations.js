// W13 Admin Destinations (FR-19): GET /destinations (search), PUT /admin/destinations/{id} (multipart),
// DELETE /admin/destinations/{id} with confirmation.
import { api } from '../api.js';
import { initPage } from '../layout.js';
import {
  el, icon, qs, params, clear, formatDate, stars, toast, setBusy, confirmDialog, skeletonRows, errorState,
  pagination, handleFormError, goToLogin,
} from '../ui.js';
import { buildGemForm } from '../gemForm.js';

await initPage({ access: 'admin', active: 'destinations' });
const rows = qs('#rows');
const pager = qs('#pager');
const count = qs('#count');
const searchForm = qs('#search');
const modalEl = qs('#edit-modal');
document.body.append(modalEl); // outside the page shell, so the backdrop stacks below it
const modal = new window.bootstrap.Modal(modalEl);
const editBody = qs('#edit-body');

let q = '';
let page = 1;
let categories = null;

async function remove(d, button) {
  const ok = await confirmDialog(`Delete "${d.destinationName}"? Its reviews and favorites are deleted too. This cannot be undone.`,
    { title: 'Delete destination', confirmText: 'Delete' });
  if (!ok) return;
  setBusy(button, true, '');
  try {
    await api.adminDeleteDestination(d.destinationId);
    toast(`"${d.destinationName}" was deleted`, 'info');
    load();
  } catch (err) {
    setBusy(button, false);
    if (err.status === 401) goToLogin('Please log in again');
    else if (err.status === 404) { toast('That destination was already deleted.', 'warning'); load(); }
    else toast(err.message, 'danger');
  }
}

async function openEdit(destinationId) {
  clear(editBody).append(el('div', { class: 'text-center py-5' }, el('div', { class: 'spinner-border text-secondary', role: 'status' },
    el('span', { class: 'visually-hidden' }, 'Loading…'))));
  modal.show();
  let d;
  try {
    categories = categories || await api.categories();
    d = await api.destination(destinationId);
  } catch (err) {
    errorState(editBody, err.status === 404 ? 'This destination no longer exists.' : err.message,
      err.status === 404 ? null : () => openEdit(destinationId));
    return;
  }
  qs('#edit-title').textContent = `Edit "${d.destinationName}"`;
  const { form, submit, collect } = buildGemForm({ categories, values: d, imageRequired: false, submitLabel: 'Save changes', idPrefix: 'edit' });
  form.querySelector('[data-actions]').append(el('button', { type: 'button', class: 'btn btn-outline-secondary', 'data-bs-dismiss': 'modal' }, 'Cancel'));
  clear(editBody).append(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = collect();
    if (!fd) return;
    setBusy(submit, true, 'Saving…');
    try {
      const updated = await api.adminUpdateDestination(destinationId, fd);
      modal.hide();
      toast(`"${updated.destinationName}" was updated`);
      load();
    } catch (err) {
      setBusy(submit, false);
      handleFormError(form, err);
    }
  });
}

async function load() {
  skeletonRows(rows, 5, 5);
  pager.replaceChildren();
  try {
    const res = await api.destinations({ q, page, pageSize: 15 });
    if (!res.items.length && page > 1) { page -= 1; load(); return; }
    count.textContent = `${res.total} ${res.total === 1 ? 'destination' : 'destinations'}${q ? ` matching "${q}"` : ''}`;
    if (!res.items.length) {
      clear(rows).append(el('tr', {}, el('td', { colspan: '5', class: 'text-center text-body-secondary py-4' },
        q ? 'No destinations match your search.' : 'No destinations yet. Approve a submission to publish one.')));
      return;
    }
    clear(rows).append(...res.items.map((d) => {
      const del = el('button', { type: 'button', class: 'btn btn-sm btn-outline-danger', 'aria-label': `Delete ${d.destinationName}` }, icon('trash'));
      del.addEventListener('click', () => remove(d, del));
      return el('tr', {},
        el('td', {}, el('div', { class: 'd-flex align-items-center gap-2' },
          el('img', { src: d.imageUrl, alt: '', class: 'thumb' }),
          el('a', { href: `/destination.html?id=${d.destinationId}`, class: 'fw-semibold' }, d.destinationName))),
        el('td', {}, d.city),
        el('td', {}, d.categoryName),
        el('td', { class: 'text-nowrap' }, stars(d.averageRating), el('span', { class: 'small text-body-secondary ms-1' }, `(${d.reviewCount})`)),
        el('td', { class: 'text-end text-nowrap' }, el('div', { class: 'd-inline-flex gap-2' },
          el('button', { type: 'button', class: 'btn btn-sm btn-outline-primary', onclick: () => openEdit(d.destinationId) }, icon('pencil', 'me-1'), 'Edit'),
          del)));
    }));
    pagination(pager, res, (p) => { page = p; load(); });
  } catch (err) {
    clear(rows).append(el('tr', {}, el('td', { colspan: '5' }, el('div', { id: 'load-err' }))));
    errorState(qs('#load-err'), err.message, load);
  }
}

searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  q = searchForm.q.value.trim();
  page = 1;
  load();
});

load();
const editId = Number.parseInt(params().get('edit'), 10);
if (editId) openEdit(editId);
