'use strict';
/**
 * Link rules (SDD §5.2, §7.2 validation table). Owner: Destination Catalog (Shahad).
 *  - googleMapsLink: optional https URL on google.com/maps, maps.google.com, maps.app.goo.gl or goo.gl/maps
 *  - bookingLink:    optional https URL on booking.com
 *  - buildMapsLink:  use the submitter's link if valid, else
 *                    https://www.google.com/maps/search/?api=1&query=<lat>,<lng>
 */

function parseHttps(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    return url;
  } catch {
    return null;
  }
}

function isGoogleMapsLink(value) {
  const url = parseHttps(value);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  const p = url.pathname;
  if (host === 'maps.google.com' || host === 'maps.app.goo.gl') return true;
  if ((host === 'google.com' || host === 'www.google.com') && (p === '/maps' || p.startsWith('/maps/'))) return true;
  if (host === 'goo.gl' && (p === '/maps' || p.startsWith('/maps/'))) return true;
  return false;
}

function isBookingLink(value) {
  const url = parseHttps(value);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  return host === 'booking.com' || host.endsWith('.booking.com');
}

function buildMapsLink(link, latitude, longitude) {
  if (link && isGoogleMapsLink(link)) return link;
  return `https://www.google.com/maps/search/?api=1&query=${Number(latitude)},${Number(longitude)}`;
}

module.exports = { isGoogleMapsLink, isBookingLink, buildMapsLink };
