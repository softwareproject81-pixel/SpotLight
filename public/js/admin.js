/**
 * Shared admin actions: approve / reject a submission (PATCH /admin/submissions/{id}/status).
 */
import { api } from './api.js';
import { toast, confirmDialog, setBusy, goToLogin } from './ui.js';

/** Returns the updated submission, or null if cancelled / failed (a toast explains why). */
export async function decide(submission, status, button) {
  const approve = status === 'approved';
  const ok = await confirmDialog(
    approve
      ? (submission.destinationId
        ? `Approve the changes to "${submission.destinationName}"? The live page will be updated.`
        : `Approve and publish "${submission.destinationName}"? It will appear on the site right away.`)
      : `Reject "${submission.destinationName}"? The submitter can edit and resubmit it.`,
    { title: approve ? 'Approve submission' : 'Reject submission', confirmText: approve ? 'Approve and publish' : 'Reject', danger: !approve }
  );
  if (!ok) return null;
  setBusy(button, true, '');
  try {
    const updated = await api.decideSubmission(submission.submissionId, status);
    toast(approve ? `"${updated.destinationName}" is published` : `"${updated.destinationName}" was rejected`, approve ? 'success' : 'info');
    return updated;
  } catch (err) {
    setBusy(button, false);
    if (err.status === 401) goToLogin('Please log in again');
    else toast(err.code === 'NOT_PENDING' ? 'Someone already decided on this submission.' : err.message, err.code === 'NOT_PENDING' ? 'warning' : 'danger');
    return err.code === 'NOT_PENDING' ? { stale: true } : null;
  }
}
