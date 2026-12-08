/**
 * The gem form (OpenAPI SubmissionForm) used by Add a Gem, Edit Submission and the admin
 * Edit Destination dialog. Builds the fields, previews the photo, validates on the client,
 * and returns a FormData (multipart) for the API.
 */
import { el, icon, clearFieldErrors, showFieldErrors } from './ui.js';
import { checkGemForm, IMAGE_TYPES } from './forms.js';

function field(id, label, input, { required = false, help, optional = false, col = 'col-12' } = {}) {
  return el('div', { class: `${col} mb-3`, 'data-field': true },
    el('label', { for: id, class: 'form-label fw-semibold' }, label,
      required ? el('span', { class: 'text-danger' }, ' *') : null,
      optional ? el('span', { class: 'text-body-secondary fw-normal' }, ' (optional)') : null),
    input,
    help ? el('div', { class: 'form-text' }, help) : null);
}

/**
 * @param {object} o
 * @param {Array}  o.categories  from GET /categories
 * @param {object} [o.values]    existing submission / destination to prefill
 * @param {boolean} o.imageRequired
 * @param {string} o.submitLabel
 * @param {string} [o.idPrefix]  keeps ids unique when two forms are on one page
 */
export function buildGemForm({ categories, values = {}, imageRequired, submitLabel, idPrefix = 'gem' }) {
  const id = (n) => `${idPrefix}-${n}`;
  const input = (name, attrs = {}) => {
    const node = el('input', { id: id(name), name, class: 'form-control', ...attrs });
    if (values[name] !== undefined && values[name] !== null) node.value = String(values[name]);
    return node;
  };
  const description = el('textarea', { id: id('description'), name: 'description', class: 'form-control', rows: '5', maxlength: '2000', required: true });
  description.value = values.description || '';
  const descCount = el('span', {}, `${description.value.length}/2000`);
  description.addEventListener('input', () => { descCount.textContent = `${description.value.length}/2000`; });

  const category = el('select', { id: id('categoryId'), name: 'categoryId', class: 'form-select', required: true },
    el('option', { value: '' }, 'Choose a category'),
    categories.map((c) => el('option', { value: c.categoryId }, c.categoryName)));
  if (values.categoryId) category.value = String(values.categoryId);

  const fileInput = el('input', { id: id('image'), name: 'image', type: 'file', class: 'form-control', accept: IMAGE_TYPES.join(',') });
  const preview = el('img', { class: `image-preview mt-2 ${values.imageUrl ? '' : 'd-none'}`, alt: 'Photo preview', src: values.imageUrl || undefined });
  let objectUrl = null;
  fileInput.addEventListener('change', () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    const f = fileInput.files[0];
    if (f) {
      objectUrl = URL.createObjectURL(f);
      preview.src = objectUrl;
      preview.classList.remove('d-none');
    } else if (values.imageUrl) {
      preview.src = values.imageUrl;
    } else {
      preview.classList.add('d-none');
    }
  });

  const locate = el('button', { type: 'button', class: 'btn btn-sm btn-link px-0' }, icon('crosshair', 'me-1'), 'Use my current location');
  const submit = el('button', { type: 'submit', class: 'btn btn-primary' }, submitLabel);

  const form = el('form', { novalidate: true },
    el('div', { 'data-form-alert': true, class: 'alert alert-danger d-none', role: 'alert' }),
    el('div', { class: 'row' },
      field(id('destinationName'), 'Destination name', input('destinationName', { maxlength: '100', required: true }), { required: true }),
      field(id('description'), 'Description', description, { required: true, help: el('span', {}, '20-2000 characters. ', descCount) }),
      field(id('city'), 'City', input('city', { maxlength: '100', required: true }), { required: true, col: 'col-md-6' }),
      field(id('categoryId'), 'Category', category, { required: true, col: 'col-md-6' }),
      field(id('latitude'), 'Latitude', input('latitude', { type: 'number', step: 'any', min: '-90', max: '90', required: true }),
        { required: true, col: 'col-md-6', help: 'From -90 to 90, e.g. 24.7136' }),
      field(id('longitude'), 'Longitude', input('longitude', { type: 'number', step: 'any', min: '-180', max: '180', required: true }),
        { required: true, col: 'col-md-6', help: 'From -180 to 180, e.g. 46.6753' }),
      el('div', { class: 'col-12 mb-3 mt-n2' }, locate),
      field(id('googleMapsLink'), 'Google Maps link', input('googleMapsLink', { type: 'url', maxlength: '500', placeholder: 'https://maps.app.goo.gl/…' }),
        { optional: true, help: 'If empty, a link is built from the coordinates.' }),
      field(id('bookingLink'), 'Booking.com link', input('bookingLink', { type: 'url', maxlength: '500', placeholder: 'https://www.booking.com/…' }), { optional: true }),
      field(id('image'), 'Photo', fileInput, {
        required: imageRequired,
        optional: !imageRequired,
        help: imageRequired ? 'JPEG, PNG or WebP, up to 5 MB.' : 'JPEG, PNG or WebP, up to 5 MB. Leave empty to keep the current photo.',
      }),
      el('div', { class: 'col-12 mb-3' }, preview)),
    el('div', { class: 'd-flex gap-2 flex-wrap', 'data-actions': true }, submit));

  locate.addEventListener('click', () => {
    if (!navigator.geolocation) return;
    locate.disabled = true;
    navigator.geolocation.getCurrentPosition((pos) => {
      form.latitude.value = pos.coords.latitude.toFixed(6);
      form.longitude.value = pos.coords.longitude.toFixed(6);
      locate.disabled = false;
    }, () => { locate.disabled = false; }, { timeout: 10000 });
  });

  /** Returns FormData when valid; otherwise shows the errors and returns null. */
  function collect() {
    clearFieldErrors(form);
    const v = {};
    for (const name of ['destinationName', 'description', 'city', 'categoryId', 'latitude', 'longitude', 'googleMapsLink', 'bookingLink']) {
      v[name] = form[name].value.trim();
    }
    const file = fileInput.files[0];
    const errors = checkGemForm(v, file, { imageRequired });
    if (showFieldErrors(form, errors)) return null;
    const fd = new FormData();
    for (const [k, val] of Object.entries(v)) if (val !== '') fd.append(k, val);
    if (file) fd.append('image', file, file.name);
    return fd;
  }

  return { form, submit, collect };
}
