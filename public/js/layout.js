/**
 * Page shell: sidebar (desktop) / hamburger menu (< 992 px), built from GET /api/auth/me
 * on every page load (UI/UX doc §2 "Navigation"), plus the access guard:
 *   - guests on a user/admin page  -> Login with ?next= back
 *   - users on an admin page       -> Home with "You don't have access to that page"
 *   - admins on a user-only page   -> Admin Dashboard with the same message
 *   - logged-in users on Login / Sign Up -> where they would land after login
 *
 * Usage in a page script:
 *   const user = await initPage({ access: 'user', active: 'favorites' });
 */
import { api } from './api.js';
import { el, icon, setFlash, consumeFlash, goToLogin, toast } from './ui.js';

const NAV = {
  guest: [
    { key: 'home', href: '/', label: 'Home', icon: 'house' },
    { key: 'explore', href: '/explore.html', label: 'Explore', icon: 'compass' },
    { key: 'login', href: '/login.html', label: 'Log In', icon: 'box-arrow-in-right' },
    { key: 'register', href: '/register.html', label: 'Sign Up', icon: 'person-plus' },
  ],
  user: [
    { key: 'home', href: '/', label: 'Home', icon: 'house' },
    { key: 'explore', href: '/explore.html', label: 'Explore', icon: 'compass' },
    { key: 'submit', href: '/submit.html', label: 'Add a Gem', icon: 'plus-circle' },
    { key: 'favorites', href: '/favorites.html', label: 'Favorites', icon: 'heart' },
    { key: 'profile', href: '/profile.html', label: 'Profile', icon: 'person-circle' },
  ],
  admin: [
    { key: 'dashboard', href: '/admin/', label: 'Dashboard', icon: 'speedometer2' },
    { key: 'submissions', href: '/admin/submissions.html', label: 'Submissions', icon: 'inboxes' },
    { key: 'destinations', href: '/admin/destinations.html', label: 'Destinations', icon: 'geo-alt' },
    { key: 'users', href: '/admin/users.html', label: 'Users', icon: 'people' },
    { key: 'site', href: '/', label: 'View site', icon: 'globe2' },
  ],
};

export function homeFor(user) {
  return user && user.role === 'admin' ? '/admin/' : '/';
}

function brand() {
  return el('a', { href: '/', class: 'brand d-flex align-items-center text-decoration-none' },
    el('span', { class: 'brand-mark me-2' }, icon('stars')), el('span', {}, 'SpotLight'));
}

async function logout() {
  try {
    await api.logout();
  } catch { /* session may already be gone */ }
  setFlash('You have been logged out', 'info');
  window.location.href = '/';
}

function buildShell(user, active) {
  const role = user ? user.role : 'guest';
  const links = NAV[role].map((item) => el('li', { class: 'nav-item' },
    el('a', { class: `nav-link ${item.key === active ? 'active' : ''}`, href: item.href,
      'aria-current': item.key === active ? 'page' : undefined }, icon(item.icon, 'me-2'), item.label)));
  if (user) {
    links.push(el('li', { class: 'nav-item' },
      el('button', { type: 'button', class: 'nav-link w-100 text-start', onclick: logout }, icon('box-arrow-right', 'me-2'), 'Log Out')));
  }

  const account = user
    ? el('a', { href: '/profile.html', class: 'sidebar-account text-decoration-none', title: 'My account' },
      icon('person-circle', 'me-2'),
      el('span', { class: 'text-truncate' }, user.username),
      user.role === 'admin' ? el('span', { class: 'badge text-bg-warning ms-2' }, 'Admin') : null)
    : el('p', { class: 'small text-white-50 px-3 mb-0' }, 'Discover hidden gems near you.');

  const sidebar = el('aside', { id: 'sidebar', class: 'offcanvas-lg offcanvas-start sidebar', tabindex: '-1', 'aria-labelledby': 'sidebar-title' },
    el('div', { class: 'offcanvas-header' },
      el('h2', { class: 'offcanvas-title h5', id: 'sidebar-title' }, 'Menu'),
      el('button', { type: 'button', class: 'btn-close btn-close-white', 'data-bs-dismiss': 'offcanvas', 'data-bs-target': '#sidebar', 'aria-label': 'Close menu' })),
    el('div', { class: 'offcanvas-body d-flex flex-column p-0' },
      el('div', { class: 'sidebar-brand d-none d-lg-flex' }, brand()),
      el('nav', { 'aria-label': 'Main' }, el('ul', { class: 'nav flex-column sidebar-nav' }, links)),
      el('div', { class: 'mt-auto sidebar-footer' }, account)));

  const topbar = el('header', { class: 'topbar d-lg-none' },
    brand(),
    el('button', { class: 'btn btn-outline-light', type: 'button', 'data-bs-toggle': 'offcanvas', 'data-bs-target': '#sidebar',
      'aria-controls': 'sidebar', 'aria-label': 'Open menu' }, icon('list')));

  const main = document.querySelector('main');
  const shell = el('div', { class: 'app' }, sidebar, el('div', { class: 'app-main' }, topbar, main));
  document.body.prepend(shell);
  const skip = el('a', { href: '#main', class: 'visually-hidden-focusable skip-link' }, 'Skip to content');
  document.body.prepend(skip);
}

/**
 * @param {object} opts
 * @param {'all'|'guest'|'auth'|'user'|'admin'} opts.access  who may open the page
 * @param {string} opts.active  key of the menu item to highlight
 * @returns {Promise<object|null>} the logged-in user, or null for a guest
 */
export async function initPage({ access = 'all', active } = {}) {
  let user = null;
  try {
    user = await api.me();
  } catch (err) {
    if (err.status !== 401) {
      buildShell(null, active);
      toast(err.message, 'danger');
      if (access !== 'all' && access !== 'guest') throw err;
      return null;
    }
  }

  if (!user && ['auth', 'user', 'admin'].includes(access)) {
    goToLogin(access === 'admin' ? 'Please log in as an administrator' : 'Please log in to continue');
    return new Promise(() => {}); // stop the page while the browser navigates
  }
  if (user && access === 'guest') {
    window.location.replace(homeFor(user));
    return new Promise(() => {});
  }
  if (user && ((access === 'admin' && user.role !== 'admin') || (access === 'user' && user.role !== 'user'))) {
    setFlash("You don't have access to that page", 'warning');
    window.location.replace(homeFor(user));
    return new Promise(() => {});
  }

  buildShell(user, active);
  consumeFlash();
  return user;
}
