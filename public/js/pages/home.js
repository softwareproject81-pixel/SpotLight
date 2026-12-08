// W03 Home (FR-5): search bar, category tiles, 6 top-rated gems (GET /destinations?sort=rating&pageSize=6)
import { api } from '../api.js';
import { initPage } from '../layout.js';
import { el, icon, qs, destinationCard, skeletonCards, emptyState, errorState, categoryIcon } from '../ui.js';
import { toggleFavorite } from '../favorites.js';

const user = await initPage({ access: 'all', active: 'home' });
if (user && user.role === 'user') qs('#cta').classList.remove('d-none');

const catBox = qs('#categories');
async function loadCategories() {
  try {
    const cats = await api.categories();
    catBox.replaceChildren(...cats.map((c) => el('div', { class: 'col' },
      el('a', { class: 'category-tile', href: `/explore.html?categoryId=${c.categoryId}` },
        icon(categoryIcon(c.categoryName)), el('span', { class: 'fw-semibold' }, c.categoryName)))));
  } catch (err) {
    errorState(catBox, err.message, loadCategories);
  }
}

const grid = qs('#top-gems');
async function loadTop() {
  skeletonCards(grid, 6);
  try {
    const page = await api.destinations({ sort: 'rating', pageSize: 6 });
    if (!page.items.length) {
      emptyState(grid, { iconName: 'gem', message: 'No gems have been published yet.',
        actionText: user && user.role === 'user' ? 'Add the first gem' : undefined, actionHref: '/submit.html' });
      return;
    }
    grid.replaceChildren(...page.items.map((d) => destinationCard(d, {
      favoriteButton: user && user.role === 'user', onFavorite: toggleFavorite,
    })));
  } catch (err) {
    errorState(grid, err.message, loadTop);
  }
}

loadCategories();
loadTop();
