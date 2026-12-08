// W04 Explore and Search (FR-5, FR-6, FR-8, FR-9): GET /destinations with q, city, categoryId, sort, page.
// Filters live in the URL, so links from Home work and Back/Forward restore the results.
import { api } from '../api.js';
import { initPage } from '../layout.js';
import { el, icon, qs, params, destinationCard, skeletonCards, emptyState, errorState, pagination, categoryIcon } from '../ui.js';
import { toggleFavorite } from '../favorites.js';

const PAGE_SIZE = 12;
const user = await initPage({ access: 'all', active: 'explore' });
const form = qs('#filters');
const grid = qs('#results');
const pager = qs('#pager');
const count = qs('#result-count');
const chips = qs('#chips');
const clearBtn = qs('#clear');

let state = readUrl();

function readUrl() {
  const p = params();
  return {
    q: p.get('q') || '',
    city: p.get('city') || '',
    categoryId: p.get('categoryId') || '',
    sort: p.get('sort') === 'rating' ? 'rating' : 'newest',
    page: Math.max(1, Number.parseInt(p.get('page'), 10) || 1),
  };
}

function writeUrl(push = true) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(state)) {
    if (v && !(k === 'sort' && v === 'newest') && !(k === 'page' && v === 1)) p.set(k, v);
  }
  const url = `${window.location.pathname}${p.toString() ? `?${p}` : ''}`;
  if (push) window.history.pushState(null, '', url);
}

function syncForm() {
  form.q.value = state.q;
  form.sort.value = state.sort;
  if ([...form.city.options].some((o) => o.value === state.city)) form.city.value = state.city;
  chips.querySelectorAll('[data-category]').forEach((b) => {
    const on = b.dataset.category === String(state.categoryId);
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  clearBtn.classList.toggle('d-none', !(state.q || state.city || state.categoryId));
}

async function loadFilters() {
  try {
    const [cats, cities] = await Promise.all([api.categories(), api.cities()]);
    for (const c of cats) {
      chips.append(el('button', { type: 'button', class: 'btn btn-sm btn-outline-secondary filter-chip', 'data-category': c.categoryId },
        icon(categoryIcon(c.categoryName), 'me-1'), c.categoryName));
    }
    const cityValues = state.city && !cities.includes(state.city) ? [...cities, state.city] : cities;
    for (const city of cityValues) form.city.append(el('option', { value: city }, city));
  } catch { /* the results area shows load errors; filters stay usable */ }
  syncForm();
}

async function load() {
  syncForm();
  skeletonCards(grid, 8);
  pager.replaceChildren();
  count.textContent = 'Loading…';
  try {
    const page = await api.destinations({ ...state, pageSize: PAGE_SIZE });
    count.textContent = `${page.total} ${page.total === 1 ? 'place' : 'places'} found`;
    if (!page.items.length) {
      const filtered = state.q || state.city || state.categoryId;
      emptyState(grid, {
        iconName: 'search',
        message: filtered ? 'No places match your search.' : 'No gems have been published yet.',
        actionText: filtered ? 'Clear filters' : undefined,
        onAction: clearFilters,
      });
      return;
    }
    grid.replaceChildren(...page.items.map((d) => destinationCard(d, {
      favoriteButton: user && user.role === 'user', onFavorite: toggleFavorite,
    })));
    pagination(pager, page, (p) => { state.page = p; writeUrl(); load(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  } catch (err) {
    count.textContent = '';
    errorState(grid, err.code === 'VALIDATION_ERROR' ? 'Please check your search filters.' : err.message, load);
  }
}

function clearFilters() {
  state = { q: '', city: '', categoryId: '', sort: state.sort, page: 1 };
  writeUrl();
  load();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  state = { ...state, q: form.q.value.trim(), city: form.city.value, sort: form.sort.value, page: 1 };
  writeUrl();
  load();
});
form.city.addEventListener('change', () => form.requestSubmit());
form.sort.addEventListener('change', () => form.requestSubmit());
chips.addEventListener('click', (e) => {
  const b = e.target.closest('[data-category]');
  if (!b) return;
  state = { ...state, q: form.q.value.trim(), categoryId: b.dataset.category, page: 1 };
  writeUrl();
  load();
});
clearBtn.addEventListener('click', clearFilters);
window.addEventListener('popstate', () => { state = readUrl(); load(); });

await loadFilters();
load();
