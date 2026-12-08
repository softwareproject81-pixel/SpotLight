// W01 Login (FR-2): POST /auth/login. Admin -> Admin Dashboard; user -> ?next= page or Home.
import { api } from '../api.js';
import { initPage, homeFor } from '../layout.js';
import { qs, params, safeNext, setBusy, clearFieldErrors, showFieldErrors, showFormAlert, formValues, setFlash } from '../ui.js';
import { wirePasswordToggles } from '../forms.js';

await initPage({ access: 'guest', active: 'login' });
const form = qs('#login-form');
const next = params().get('next');
if (next) qs('#signup-link').href = `/register.html?next=${encodeURIComponent(safeNext(next))}`;
wirePasswordToggles(form);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFieldErrors(form);
  const values = formValues(form);
  const fields = {};
  if (!values.email) fields.email = 'Email is required';
  if (!form.password.value) fields.password = 'Password is required';
  if (showFieldErrors(form, fields)) return;

  const button = form.querySelector('[type=submit]');
  setBusy(button, true, 'Logging in…');
  try {
    const user = await api.login({ email: values.email, password: form.password.value });
    setFlash(`Welcome, ${user.username}!`, 'success');
    window.location.href = user.role === 'admin' ? homeFor(user) : safeNext(next, '/');
  } catch (err) {
    setBusy(button, false);
    if (err.code === 'VALIDATION_ERROR' && err.fields) showFieldErrors(form, err.fields);
    else showFormAlert(form, err.message);
    form.password.value = '';
  }
});
