// W07 Add a Gem (FR-15): POST /submissions (multipart). W08 Edit Submission (FR-16): GET + PUT /submissions/{id}.
import { api } from '../api.js';
import { initPage } from '../layout.js';
import { el, icon, qs, params, clear, setBusy, handleFormError, errorState, setFlash, formatDate, statusBadge } from '../ui.js';
import { buildGemForm } from '../gemForm.js';

await initPage({ access: 'user', active: 'submit' });
const editId = params().get('id');
const box = qs('#form-box');
const banner = qs('#banner');

const BANNERS = {
  pending: ['alert-warning', 'hourglass-split', 'Waiting for review. You can still edit it.'],
  approved: ['alert-success', 'check-circle', 'Approved and live. Edits go back to review; the live page stays the same until an admin approves them.'],
  rejected: ['alert-danger', 'x-circle', 'This submission was not approved. Update it and resubmit for another review.'],
};

async function start() {
  let categories;
  let submission = null;
  try {
    categories = await api.categories();
    if (editId) submission = await api.submission(editId);
  } catch (err) {
    if (err.status === 404 || err.status === 403 || err.status === 400) {
      clear(box).append(el('div', { class: 'state-box' }, icon('file-earmark-x', 'state-icon'),
        el('p', {}, 'This submission is not available.'),
        el('a', { class: 'btn btn-primary', href: '/profile.html?tab=submissions' }, 'My submissions')));
      return;
    }
    errorState(box, err.message, start);
    return;
  }

  if (submission) {
    document.title = 'Edit Submission · SpotLight';
    qs('#title').textContent = 'Edit Submission';
    const [cls, ic, text] = BANNERS[submission.status];
    banner.replaceChildren(el('div', { class: `alert ${cls} d-flex gap-2 align-items-start`, role: 'status' },
      icon(ic, 'fs-5'),
      el('div', {}, el('div', { class: 'fw-semibold mb-1' }, 'Status: ', statusBadge(submission.status),
        el('span', { class: 'fw-normal small ms-2' }, `submitted ${formatDate(submission.submissionDate)}`)), text,
      submission.destinationId ? el('div', { class: 'mt-1' },
        el('a', { href: `/destination.html?id=${submission.destinationId}` }, 'View the live page')) : null)));
  } else {
    banner.replaceChildren(el('p', { class: 'text-body-secondary' },
      'Share a place worth visiting. An admin reviews every gem before it is published.'));
  }

  const { form, submit, collect } = buildGemForm({
    categories,
    values: submission || {},
    imageRequired: !submission,
    submitLabel: submission ? 'Save and resubmit' : 'Submit for review',
  });
  form.querySelector('[data-actions]').append(
    el('a', { class: 'btn btn-outline-secondary', href: submission ? '/profile.html?tab=submissions' : '/' }, 'Cancel'));
  clear(box).append(form);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = collect();
    if (!fd) return;
    setBusy(submit, true, 'Uploading…');
    try {
      if (submission) await api.updateSubmission(submission.submissionId, fd);
      else await api.createSubmission(fd);
      setFlash(submission ? 'Changes saved. Your gem is waiting for review.' : 'Thanks! Your gem was submitted for review.', 'success');
      window.location.href = '/profile.html?tab=submissions';
    } catch (err) {
      setBusy(submit, false);
      handleFormError(form, err);
    }
  });
}

start();
