// W09 Favorites (FR-9): GET /favorites, DELETE /favorites/{id} with Undo (POST /favorites).
import { api } from '../api.js';
import { initPage } from '../layout.js';
import { qs, destinationCard, skeletonCards, emptyState, errorState, pagination, toast, goToLogin } from '../ui.js';

const PAGE_SIZE = 12;
await initPage({ access: 'user', active: 'favorites' });
const grid = qs('#grid');
const pager = qs('#pager');
const count = qs('#count');
let page = 1;

async function remove(d, button) {
  button.disabled = true;
  try {
    await api.removeFavorite(d.destinationId);
  } catch (err) {
    button.disabled = false;
    if (err.status === 401) { goToLogin('Please log in again'); return; }
    if (err.code !== 'NOT_FOUND') { toast(err.message, 'danger'); return; }
  }
  toast(`Removed "${d.destinationName}"`, 'info', {
    label: 'Undo',
    onClick: async () => {
      try {
        await api.addFavorite(d.destinationId);
        toast('Restored to favorites');
      } catch (err) {
        if (err.code !== 'ALREADY_SAVED') toast(err.message, 'danger');
      }
      load();
    },
  });
  load();
}

async function load() {
  skeletonCards(grid, 4);
  pager.replaceChildren();
  try {
    const result = await api.favorites({ page, pageSize: PAGE_SIZE });
    if (!result.items.length && page > 1) { page -= 1; load(); return; }
    count.textContent = result.total ? `${result.total} saved` : '';
    if (!result.items.length) {
      emptyState(grid, { iconName: 'heart', message: 'No favorites yet.', actionText: 'Explore places', actionHref: '/explore.html' });
      return;
    }
    grid.replaceChildren(...result.items.map((d) => destinationCard(d, { favoriteButton: true, onFavorite: remove })));
    pagination(pager, result, (p) => { page = p; load(); });
  } catch (err) {
    errorState(grid, err.message, load);
  }
}

load();
