/**
 * Client-side copies of the server validation rules (SDD §7.2 "the front end repeats them for
 * instant feedback"). The server stays the authority: its field errors are shown in the same places.
 */
import { icon } from './ui.js';

export const USERNAME_RE = /^[A-Za-z0-9_]{3,30}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkUsername(v) {
  if (!v) return 'Username is required';
  if (!USERNAME_RE.test(v)) return 'Username must be 3-30 letters, digits or underscores';
  return undefined;
}

export function checkEmail(v) {
  if (!v) return 'Email is required';
  if (v.length > 100 || !EMAIL_RE.test(v)) return 'Enter a valid email address';
  return undefined;
}

export function checkNewPassword(v, label = 'Password') {
  if (!v) return `${label} is required`;
  if (v.length < 8) return `${label} must be at least 8 characters`;
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return `${label} must contain at least one letter and one digit`;
  return undefined;
}

/** Drop undefined entries: { a: undefined, b: 'x' } -> { b: 'x' } */
export function compact(fields) {
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => v));
}

/** Show/hide buttons: <button data-toggle-password="inputId"> */
export function wirePasswordToggles(root = document) {
  root.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.togglePassword);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      btn.replaceChildren(icon(show ? 'eye-slash' : 'eye'));
    });
  });
}

// ---------- Gem form (Add a Gem, Edit Submission, admin Edit Destination) ----------
const MAPS_HOSTS = ['maps.google.com', 'maps.app.goo.gl'];
function isHttps(v) {
  try { return new URL(v).protocol === 'https:' ? new URL(v) : null; } catch { return null; }
}
export function checkMapsLink(v) {
  if (!v) return undefined;
  const u = isHttps(v);
  const host = u && u.hostname.toLowerCase();
  const ok = u && (MAPS_HOSTS.includes(host)
    || ((host === 'google.com' || host === 'www.google.com') && /^\/maps(\/|$)/.test(u.pathname))
    || (host === 'goo.gl' && /^\/maps(\/|$)/.test(u.pathname)));
  return ok ? undefined : 'Use an https link on google.com/maps, maps.google.com, maps.app.goo.gl or goo.gl/maps';
}
export function checkBookingLink(v) {
  if (!v) return undefined;
  const u = isHttps(v);
  const host = u && u.hostname.toLowerCase();
  return u && (host === 'booking.com' || host.endsWith('.booking.com')) ? undefined : 'Use an https link on booking.com';
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Validates the gem form values; `imageRequired` on create only. Returns a fields map. */
export function checkGemForm(values, file, { imageRequired }) {
  const lat = Number(values.latitude);
  const lng = Number(values.longitude);
  const len = (s) => (s || '').length;
  return compact({
    destinationName: !values.destinationName ? 'Destination name is required'
      : len(values.destinationName) < 3 || len(values.destinationName) > 100 ? 'Destination name must be 3-100 characters' : undefined,
    description: !values.description ? 'Description is required'
      : len(values.description) < 20 || len(values.description) > 2000 ? 'Description must be 20-2000 characters' : undefined,
    city: !values.city ? 'City is required' : len(values.city) < 2 || len(values.city) > 100 ? 'City must be 2-100 characters' : undefined,
    categoryId: !values.categoryId ? 'Choose a category' : undefined,
    latitude: values.latitude === '' || !Number.isFinite(lat) || lat < -90 || lat > 90 ? 'Latitude must be a number from -90 to 90' : undefined,
    longitude: values.longitude === '' || !Number.isFinite(lng) || lng < -180 || lng > 180 ? 'Longitude must be a number from -180 to 180' : undefined,
    googleMapsLink: checkMapsLink(values.googleMapsLink),
    bookingLink: checkBookingLink(values.bookingLink),
    image: file
      ? (!IMAGE_TYPES.includes(file.type) ? 'Image must be a JPEG, PNG or WebP file'
        : file.size > MAX_IMAGE_BYTES ? 'Image must be 5 MB or smaller' : undefined)
      : (imageRequired ? 'A photo is required' : undefined),
  });
}
