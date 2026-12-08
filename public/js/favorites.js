/**
 * Save / remove a destination from the user's favorites (FR-9), shared by the card grids
 * (Home, Explore) and the Destination page. Updates the heart button in place.
 */
import { api } from './api.js';
import { icon, toast, goToLogin } from './ui.js';

export function paintHeart(button, saved, name) {
  button.classList.toggle('is-saved', saved);
  button.setAttribute('aria-pressed', String(saved));
  const label = saved ? `Remove ${name} from favorites` : `Save ${name} to favorites`;
  button.setAttribute('aria-label', label);
  button.title = saved ? 'Remove from favorites' : 'Save to favorites';
  const text = button.dataset.withText ? (saved ? ' Saved' : ' Save') : '';
  button.replaceChildren(icon(saved ? 'heart-fill' : 'heart'), text);
}

/** d = { destinationId, destinationName, isFavorite } — mutated to the new state. */
export async function toggleFavorite(d, button) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    if (d.isFavorite) {
      await api.removeFavorite(d.destinationId);
      d.isFavorite = false;
      toast('Removed from favorites', 'info');
    } else {
      try {
        await api.addFavorite(d.destinationId);
      } catch (err) {
        if (err.code !== 'ALREADY_SAVED') throw err;
      }
      d.isFavorite = true;
      toast('Saved to favorites');
    }
    paintHeart(button, d.isFavorite, d.destinationName);
  } catch (err) {
    if (err.status === 401) goToLogin('Please log in again');
    else if (err.code === 'NOT_FOUND' && d.isFavorite) {
      d.isFavorite = false;
      paintHeart(button, false, d.destinationName);
    } else toast(err.message, 'danger');
  } finally {
    button.disabled = false;
  }
}
