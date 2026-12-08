'use strict';
/**
 * The "gem" form (OpenAPI SubmissionForm), shared by
 *   POST /submissions, PUT /submissions/{id} (Submissions module) and
 *   PUT /admin/destinations/{id} (Catalog module).
 * Field rules come from SDD §7.2 "Validation rules". The image is checked by middleware/upload.js;
 * whether it is required is decided by the service.
 */
const { isGoogleMapsLink, isBookingLink } = require('./mapsLink');

const gemBody = {
  destinationName: { type: 'string', required: true, minLength: 3, maxLength: 100, label: 'Destination name' },
  description: { type: 'string', required: true, minLength: 20, maxLength: 2000, label: 'Description' },
  city: { type: 'string', required: true, minLength: 2, maxLength: 100, label: 'City' },
  categoryId: { type: 'int', required: true, min: 1, label: 'Category' },
  latitude: { type: 'number', required: true, min: -90, max: 90, label: 'Latitude' },
  longitude: { type: 'number', required: true, min: -180, max: 180, label: 'Longitude' },
  googleMapsLink: {
    type: 'string', maxLength: 500, label: 'Google Maps link',
    check: (v) => (v !== undefined && !isGoogleMapsLink(v)
      ? 'Google Maps link must be an https link on google.com/maps, maps.google.com, maps.app.goo.gl or goo.gl/maps'
      : undefined),
  },
  bookingLink: {
    type: 'string', maxLength: 500, label: 'Booking.com link',
    check: (v) => (v !== undefined && !isBookingLink(v)
      ? 'Booking.com link must be an https link on booking.com'
      : undefined),
  },
};

/** Clean form values -> the shape services and repositories use (missing links become null). */
function gemValues(body) {
  return {
    destinationName: body.destinationName,
    description: body.description,
    city: body.city,
    categoryId: body.categoryId,
    latitude: body.latitude,
    longitude: body.longitude,
    googleMapsLink: body.googleMapsLink ?? null,
    bookingLink: body.bookingLink ?? null,
  };
}

module.exports = { gemBody, gemValues };
