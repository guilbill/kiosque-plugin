import { describe, it, expect, beforeEach, vi } from 'vitest';
import { loadIntoPage, fixtureDocument, emptyViewDocument, reservationsHtml, cantineHtml, fakeFetch, pagesFetch, octobreHtml, withActivity, withoutButton } from './helpers.js';
import '../src/parse.js';
import '../src/render.js';
import '../src/fetch-views.js';
import '../src/print-data.js';
import '../src/print-render.js';
import '../src/edit-parse.js';
import '../src/edit-render.js';
import '../src/entry-parse.js';
import '../src/entry-render.js';
import '../src/main.js';

const { KQ } = globalThis;
const CANTINE = 'RESTAURATION SCOLAIRE TILLEULS 2026/2027';
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const opts = (extra = {}) => ({
  storage: localStorage, session: sessionStorage, today: '2026-09-24', memory: {}, settle: 0, clock: Date.now, ...extra,
});
const dropdowns = () => [...document.querySelectorAll('.calend_select_membre_foyer, .calend_select_foyer_activite')];
const byActivity = (bodies) => vi.fn(async (url, init) => {
  const html = bodies[init.body.get('service_calend_visu')];
  return {
    ok: true,
    headers: { get: (name) => (name.toLowerCase() === 'content-type' ? 'text/html; charset=ISO-8859-1' : null) },
    arrayBuffer: async () => new Uint8Array(Buffer.from(html, 'latin1')).buffer,
  };
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.classList.remove('kq-print');
  loadIntoPage(fixtureDocument());
});

describe('all activities view', () => {
  it('shows every activity once the other page lands', async () => {
    KQ.apply(document, opts({ fetch: fakeFetch(cantineHtml()) }));
    expect(document.querySelector('.kq-view').classList.contains('kq-all')).toBe(true);
    expect(document.querySelectorAll('.kq-activity-card')).toHaveLength(2);
    expect(document.querySelector('.kq-loading')).not.toBeNull();
    await flush();
    await flush();
    expect(document.querySelector('.kq-loading')).toBeNull();
    expect(document.querySelectorAll('.kq-activity-card .kq-grid')).toHaveLength(2);
  });

  it('hides the dropdowns and brings them back with the original', () => {
    KQ.apply(document, opts({ fetch: fakeFetch(cantineHtml()) }));
    expect(dropdowns()).toHaveLength(2);
    expect(dropdowns().every((e) => e.classList.contains('kq-hidden'))).toBe(true);
    document.querySelector('.kq-toggle').click();
    expect(dropdowns().some((e) => e.classList.contains('kq-hidden'))).toBe(false);
    document.querySelector('.kq-toggle').click();
    expect(dropdowns().every((e) => e.classList.contains('kq-hidden'))).toBe(true);
  });

  it('keeps the single view without fetch', () => {
    KQ.apply(document, opts());
    expect(document.querySelector('.kq-view').classList.contains('kq-all')).toBe(false);
    expect(dropdowns().some((e) => e.classList.contains('kq-hidden'))).toBe(false);
  });

  it('does not fetch again when the site re-renders', async () => {
    const fetch = fakeFetch(cantineHtml());
    const observer = KQ.start(document, { storage: localStorage, now: () => '2026-09-24', delay: 0, fetch });
    await flush();
    document.querySelector(KQ.CALENDAR).append(document.createElement('div'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('.kq-activity-card .kq-grid')).toHaveLength(2);
    observer.disconnect();
  });

  it('forgets the cached months when the page comes back from the back/forward cache', async () => {
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const last = withoutButton(octobreHtml(), 'btn_mois_suivant');
    const months = pagesFetch({ '1250_1|10': last, '1275_1|10': withActivity(last, CANTINE) });
    const cantine = fakeFetch(cantineHtml());
    const fetch = vi.fn((url, init) => (init.body.get('mois') === '10' ? months(url, init) : cantine(url, init)));
    const observer = KQ.start(document, { storage: localStorage, now: () => '2026-09-24', delay: 0, fetch });
    await flush();
    const printYear = async () => {
      document.querySelector('.kq-print-btn').click();
      [...document.querySelectorAll('.kq-print-dialog button')].find((b) => b.textContent === 'Année scolaire').click();
      for (let i = 0; i < 8; i += 1) await flush();
    };
    await printYear();
    const monthRequests = () => fetch.mock.calls.filter(([, init]) => init.body.get('mois') === '10').length;
    const before = monthRequests();
    expect(before).toBeGreaterThan(0);
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    for (let i = 0; i < 4; i += 1) await flush();
    await printYear();
    expect(monthRequests()).toBeGreaterThan(before);
    observer.disconnect();
  });

  it('shows an error card when the other page cannot load', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    KQ.apply(document, opts({ fetch: vi.fn(async () => { throw new Error('offline'); }) }));
    await flush();
    await flush();
    expect(document.querySelector('.kq-error').textContent).toBe('Impossible de charger cette activité.');
    expect(document.querySelectorAll('.kq-activity-card .kq-grid')).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith('[kiosque-plugin] could not load activity', CANTINE);
  });
});

describe('empty landing state', () => {
  beforeEach(() => {
    loadIntoPage(emptyViewDocument());
  });

  it('opens the first activity once, showing loading cards and no fetch', () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    const fetch = byActivity({ '1250_1': reservationsHtml(), '1275_1': cantineHtml() });
    const memory = {};
    KQ.apply(document, opts({ fetch, memory }));
    expect(document.querySelector('.kq-view').classList.contains('kq-all')).toBe(true);
    expect(document.querySelectorAll('.kq-loading')).toHaveLength(2);
    expect(dropdowns().every((e) => e.classList.contains('kq-hidden'))).toBe(true);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
    // The page is reloading: a second apply with the same memory must not open it again.
    KQ.apply(document, opts({ fetch, memory }));
    expect(submit).toHaveBeenCalledTimes(1);
    submit.mockRestore();
  });

  // The same guard that refuses opening the activity also refuses the fetch's own read-only
  // request (`viewRequest`): the code still took the fetching branch, but every card ends
  // in error, exactly as the existing save-flag behavior on any other page.
  it('takes the fetching branch, not the opening one, when a save flag refuses', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    document.getElementById('enreg_calendrier_v3').value = '1';
    const fetch = byActivity({ '1250_1': reservationsHtml(), '1275_1': cantineHtml() });
    KQ.apply(document, opts({ fetch }));
    expect(submit).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    await flush();
    await flush();
    expect(document.querySelectorAll('.kq-activity-card .kq-error')).toHaveLength(2);
    expect(warn).toHaveBeenCalledTimes(2);
    submit.mockRestore();
  });

  it('does nothing without fetch', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const applied = KQ.apply(document, opts());
    expect(applied).toBe(false);
    expect(document.querySelector('.kq-view')).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not detect the landing page when tr is not 3013', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    document.getElementById('tr').value = '9999';
    const applied = KQ.apply(document, opts({ fetch: byActivity({}) }));
    expect(applied).toBe(false);
    expect(document.querySelector('.kq-view')).toBeNull();
    warn.mockRestore();
  });

  it('does not detect the landing page when a dropdown block is missing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    document.querySelector('.calend_select_membre_foyer').remove();
    const applied = KQ.apply(document, opts({ fetch: byActivity({}) }));
    expect(applied).toBe(false);
    expect(document.querySelector('.kq-view')).toBeNull();
    warn.mockRestore();
  });
});

// A reload loop: if the site answers the submitted form with the same empty landing page,
// nothing but a fresh `sessionStorage` marker stands between us and resubmitting forever.
describe('reload loop protection', () => {
  beforeEach(() => {
    loadIntoPage(emptyViewDocument());
  });

  it('opens only once within 30s across reloads, then opens again once the marker is stale', () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    let time = 1000;
    const clock = () => time;
    const fetch = byActivity({ '1250_1': reservationsHtml(), '1275_1': cantineHtml() });

    KQ.apply(document, opts({ fetch, memory: {}, clock }));
    expect(submit).toHaveBeenCalledTimes(1);

    // The site answers the submit with the same empty landing page again: fresh DOM, fresh
    // memory (a new page load), same session storage.
    loadIntoPage(emptyViewDocument());
    time += 5000; // 5s later: still inside the 30s window
    KQ.apply(document, opts({ fetch, memory: {}, clock }));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalled(); // the fetch fallback was taken instead

    loadIntoPage(emptyViewDocument());
    time += 31000; // now past the 30s window
    KQ.apply(document, opts({ fetch, memory: {}, clock }));
    expect(submit).toHaveBeenCalledTimes(2);

    submit.mockRestore();
  });

  it('never opens when the session storage throws, taking the fetch fallback instead', () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    const throwingSession = {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); },
      removeItem() { throw new Error('blocked'); },
    };
    const fetch = byActivity({ '1250_1': reservationsHtml(), '1275_1': cantineHtml() });
    KQ.apply(document, opts({ fetch, memory: {}, session: throwingSession }));
    expect(submit).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalled();
    submit.mockRestore();
  });
});

describe('the marker is cleared once a view page renders', () => {
  it('clears kq-opened when a page with a calendar renders', () => {
    sessionStorage.setItem('kq-opened', String(Date.now()));
    // The top-level beforeEach already loaded fixtureDocument, a `view` kind page (calendar).
    KQ.apply(document, opts({ fetch: fakeFetch(cantineHtml()) }));
    expect(sessionStorage.getItem('kq-opened')).toBeNull();
  });
});

describe('back/forward cache and open timeout', () => {
  beforeEach(() => {
    loadIntoPage(emptyViewDocument());
  });

  it('re-runs and takes the fetch fallback when Chrome restores the page from bfcache', async () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    const fetch = byActivity({ '1250_1': reservationsHtml(), '1275_1': cantineHtml() });
    const observer = KQ.start(document, {
      storage: localStorage, session: sessionStorage, now: () => '2026-09-24', delay: 0, settle: 0, fetch, openTimeout: 100000,
    });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('.kq-loading')).toHaveLength(2);

    let event;
    try {
      event = new PageTransitionEvent('pageshow', { persisted: true });
    } catch {
      event = new Event('pageshow');
      Object.defineProperty(event, 'persisted', { value: true });
    }
    window.dispatchEvent(event);
    await flush();
    await flush();

    expect(submit).toHaveBeenCalledTimes(1); // still throttled by the fresh session marker
    expect(fetch).toHaveBeenCalled();
    expect(document.querySelectorAll('.kq-activity-card .kq-grid').length).toBeGreaterThan(0);

    observer.disconnect();
    submit.mockRestore();
  });

  it('falls back to fetching when the opened page never navigates away', async () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    const fetch = byActivity({ '1250_1': reservationsHtml(), '1275_1': cantineHtml() });
    const observer = KQ.start(document, {
      storage: localStorage, session: sessionStorage, now: () => '2026-09-24', delay: 0, settle: 0, fetch, openTimeout: 10,
    });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('.kq-loading')).toHaveLength(2);

    await new Promise((resolve) => setTimeout(resolve, 30));
    await flush();
    await flush();

    expect(document.querySelectorAll('.kq-activity-card .kq-grid').length).toBeGreaterThan(0);

    observer.disconnect();
    submit.mockRestore();
  });
});

describe('print dialog', () => {
  beforeEach(() => document.querySelector('.kq-print-dialog')?.remove());

  it('opens from the print button with every activity of the month', async () => {
    KQ.apply(document, opts({ fetch: fakeFetch(cantineHtml()) }));
    await flush();
    await flush();
    document.querySelector('.kq-print-btn').click();
    const dialog = document.querySelector('.kq-print-dialog');
    expect(dialog).not.toBeNull();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(document.querySelectorAll('.kq-print-sheet .kq-activity-card .kq-grid')).toHaveLength(2);
    });
    [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Ce mois').click();
    expect(print).toHaveBeenCalledOnce();
  });

  it('survives a re-render and its updates never trigger one', async () => {
    const fetch = fakeFetch(cantineHtml());
    const observer = KQ.start(document, { storage: localStorage, now: () => '2026-09-24', delay: 0, fetch });
    await flush();
    await flush();
    document.querySelector('.kq-print-btn').click();
    const view = document.querySelector('.kq-view');
    const dialog = document.querySelector('.kq-print-dialog');
    dialog.querySelector('.kq-print-status').textContent = 'Chargement…';
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.querySelector('.kq-view')).toBe(view);
    document.querySelector(KQ.CALENDAR).append(document.createElement('div'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.querySelector('.kq-print-dialog')).toBe(dialog);
    observer.disconnect();
  });
});
