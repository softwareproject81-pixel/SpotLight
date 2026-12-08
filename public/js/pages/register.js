// W02 Sign Up (FR-1): POST /auth/register creates the account and logs in.
import { api } from '../api.js';
import { initPage } from '../layout.js';
import { qs, params, safeNext, setBusy, clearFieldErrors, showFieldErrors, handleFormError, formValues, setFlash } from '../ui.js';
import { checkUsername, checkEmail, checkNewPassword, compact, wirePasswordToggles } from '../forms.js';

await initPage({ access: 'guest', active: 'register' });
const form = qs('#register-form');
const next = params().get('next');
if (next) qs('#login-link').href = `/login.html?next=${encodeURIComponent(safeNext(next))}`;
wirePasswordToggles(form);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearFieldErrors(form);
  const v = formValues(form);
  const password = form.password.value;
  const confirmPassword = form.confirmPassword.value;
  const fields = compact({
    username: checkUsername(v.username),
    email: checkEmail(v.email),
    password: checkNewPassword(password),
    confirmPassword: !confirmPassword ? 'Please confirm your password'
      : confirmPassword !== password ? 'Passwords do not match' : undefined,
  });
  if (showFieldErrors(form, fields)) return;

  const button = form.querySelector('[type=submit]');
  setBusy(button, true, 'Creating account…');
  try {
    const user = await api.register({ username: v.username, email: v.email, password, confirmPassword });
    setFlash(`Welcome to SpotLight, ${user.username}!`, 'success');
    window.location.href = safeNext(next, '/');
  } catch (err) {
    setBusy(button, false);
    handleFormError(form, err);
  }
});
