import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { vi } from 'vitest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const html = readFileSync(join(__dirname, 'fixtures/reservations.html'), 'utf8');
const octobreHtml_ = readFileSync(join(__dirname, 'fixtures/reservations-octobre.html'), 'utf8');
const membreHtml = readFileSync(join(__dirname, 'fixtures/reservations-membre.html'), 'utf8');

// DOMParser never runs the page's scripts.
export function fixtureDocument() {
  return new DOMParser().parseFromString(html, 'text/html');
}

// October has editable non-booked days (calendusa_legende_0).
export function octobreDocument() {
  return new DOMParser().parseFromString(octobreHtml_, 'text/html');
}

// One household member selected: one block per activity.
export function membreDocument() {
  return new DOMParser().parseFromString(membreHtml, 'text/html');
}

export function loadFixtureIntoPage() {
  document.body.innerHTML = fixtureDocument().body.innerHTML;
}

const read = (file) => readFileSync(join(__dirname, 'fixtures', file), 'utf8');
const loader = (file) => {
  const source = read(file);
  return () => new DOMParser().parseFromString(source, 'text/html');
};

// "Modifier mes réservations": edit calendar with editable days, past month, entry list.
export const modifOctobreDocument = loader('modif-octobre.html');
export const modifSeptembreDocument = loader('modif-septembre.html');
export const entreeModifDocument = loader('entree-modif.html');

export function loadIntoPage(doc) {
  document.body.innerHTML = doc.body.innerHTML;
}

const reservationsSource = read('reservations.html');

// Evening care page of September, as the site serves it.
export const reservationsHtml = () => reservationsSource;

// Canteen activity page of the same month. Only the evening one was captured, so the
// canteen page is derived from it by renaming the activity of each calendar block.
export function cantineHtml() {
  const doc = new DOMParser().parseFromString(reservationsSource, 'text/html');
  for (const lib of doc.querySelectorAll('.calendusa_line_id_lib')) {
    lib.textContent = 'RESTAURATION SCOLAIRE TILLEULS 2026/2027';
  }
  return `<!DOCTYPE html>${doc.documentElement.outerHTML}`;
}

// The page's own landing state: nothing picked yet in either dropdown, no calendar shown.
export function emptyViewDocument() {
  const doc = new DOMParser().parseFromString(reservationsSource, 'text/html');
  for (const e of doc.querySelectorAll('[id^="calendrier_inscription_"]')) e.remove();
  for (const e of doc.querySelectorAll('.calend_inscription:not([id])')) e.remove();
  for (const e of doc.querySelectorAll('.titre_calend')) e.remove();
  for (const o of doc.querySelectorAll('#service_calend_visu option')) o.removeAttribute('selected');
  return doc;
}

// The site serves ISO-8859-1.
export const latin1 = (html) => new Uint8Array(Buffer.from(html, 'latin1'));

export function fakeFetch(html, { ok = true, contentType = 'text/html; charset=ISO-8859-1' } = {}) {
  return vi.fn(async () => ({
    ok,
    headers: { get: (name) => (name.toLowerCase() === 'content-type' ? contentType : null) },
    arrayBuffer: async () => latin1(html).buffer,
  }));
}

// October evening care page, as the site serves it (has both month buttons).
export const octobreHtml = () => octobreHtml_;

// The same page with every calendar block renamed to another activity.
export function withActivity(source, label) {
  const doc = new DOMParser().parseFromString(source, 'text/html');
  for (const lib of doc.querySelectorAll('.calendusa_line_id_lib')) lib.textContent = label;
  return `<!DOCTYPE html>${doc.documentElement.outerHTML}`;
}

// The same page without one of its month buttons: the activity's range ends there.
export function withoutButton(source, id) {
  const doc = new DOMParser().parseFromString(source, 'text/html');
  doc.getElementById(id)?.remove();
  return `<!DOCTYPE html>${doc.documentElement.outerHTML}`;
}

// Serves pages keyed 'activity|mois' (e.g. '1275_1|10'); anything else is an HTTP error.
export function pagesFetch(pages) {
  return vi.fn(async (url, init) => {
    const html = pages[`${init.body.get('service_calend_visu')}|${init.body.get('mois')}`];
    return {
      ok: html !== undefined,
      headers: { get: (name) => (name.toLowerCase() === 'content-type' ? 'text/html; charset=ISO-8859-1' : null) },
      arrayBuffer: async () => latin1(html ?? '').buffer,
    };
  });
}
