import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fixtureDocument, cantineHtml, octobreDocument, pagesFetch, octobreHtml, withActivity, withoutButton } from './helpers.js';
import '../src/parse.js';
import '../src/render.js';
import '../src/fetch-views.js';
import '../src/print-data.js';
import '../src/print-render.js';

const { KQ } = globalThis;
const SOIR = 'ACCUEIL SOIR TILLEUL 16H30-17H30 2026/2027';
const CANTINE = 'RESTAURATION SCOLAIRE TILLEULS 2026/2027';
const soir = () => KQ.parse(fixtureDocument());
const cantine = () => KQ.parse(new DOMParser().parseFromString(cantineHtml(), 'text/html'));
const cards = () => [{ label: SOIR, state: 'ready', planning: soir() }, { label: CANTINE, state: 'error' }];

beforeEach(() => {
  document.body.innerHTML = '<p id="site">site</p>';
  document.documentElement.classList.remove('kq-sheet');
});

describe('printSheet', () => {
  it('builds one page per month with every activity', () => {
    const pages = [KQ.monthPage({ year: 2026, month: 9 }, cards()), KQ.monthPage({ year: 2026, month: 10 }, cards())];
    const sheet = KQ.printSheet(pages, { today: '2026-09-24' });
    expect(sheet.classList.contains('kq-print-sheet')).toBe(true);
    const els = [...sheet.querySelectorAll('.kq-sheet-page')];
    expect(els.map((p) => p.querySelector('.kq-title').textContent)).toEqual([
      'Réservations · septembre 2026', 'Réservations · octobre 2026',
    ]);
    expect(els[0].querySelectorAll('.kq-activity-card')).toHaveLength(2);
    expect(els[0].querySelector('.kq-error')).not.toBeNull();
    expect(els[0].querySelector('.kq-legend')).not.toBeNull();
  });

  it('builds a week page without faded days', () => {
    const page = KQ.weekPage('2026-09-21', [
      { label: SOIR, state: 'ready', planning: KQ.weekPlanning('2026-09-21', [soir()]) },
      { label: CANTINE, state: 'ready', planning: KQ.weekPlanning('2026-09-21', [cantine()]) },
    ]);
    expect(page.title).toBe('Semaine du 21/09 au 27/09/2026');
    const sheet = KQ.printSheet([page], { today: '2026-09-24' });
    const el = sheet.querySelector('.kq-sheet-page');
    expect(el.classList.contains('kq-sheet-week')).toBe(true);
    expect(el.querySelectorAll('.kq-activity-card')).toHaveLength(2);
    expect(el.querySelectorAll('.kq-weekdays')).toHaveLength(2); // one week per card
    expect(el.querySelector('.kq-out')).toBeNull();
  });

  it('strips kq-out faded days when week spans two months', () => {
    const page = KQ.weekPage('2026-09-28', [
      { label: SOIR, state: 'ready', planning: KQ.weekPlanning('2026-09-28', [soir(), KQ.parse(octobreDocument())]) },
    ]);
    expect(page.title).toBe('Semaine du 28/09 au 04/10/2026');
    const sheet = KQ.printSheet([page], { today: '2026-09-24' });
    const el = sheet.querySelector('.kq-sheet-page');
    expect(el.querySelector('[data-date="2026-10-01"]')).not.toBeNull();
    expect(el.querySelector('.kq-out')).toBeNull();
  });
});

describe('printPages', () => {
  it('prints the sheet and removes it afterwards', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(document.querySelector('.kq-print-sheet')).not.toBeNull();
      expect(document.documentElement.classList.contains('kq-sheet')).toBe(true);
    });
    KQ.printPages(document, [KQ.monthPage({ year: 2026, month: 9 }, cards())], { today: '2026-09-24' });
    expect(print).toHaveBeenCalledOnce();
    window.dispatchEvent(new Event('afterprint'));
    expect(document.querySelector('.kq-print-sheet')).toBeNull();
    expect(document.documentElement.classList.contains('kq-sheet')).toBe(false);
    expect(document.getElementById('site')).not.toBeNull();
  });

  it('replaces a sheet left from a previous print', () => {
    vi.spyOn(window, 'print').mockImplementation(() => {});
    KQ.printPages(document, [KQ.monthPage({ year: 2026, month: 9 }, cards())], { today: '2026-09-24' });
    KQ.printPages(document, [KQ.monthPage({ year: 2026, month: 9 }, cards())], { today: '2026-09-24' });
    expect(document.querySelectorAll('.kq-print-sheet')).toHaveLength(1);
  });

  it('cleans up if print throws', () => {
    vi.spyOn(window, 'print').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => {
      KQ.printPages(document, [KQ.monthPage({ year: 2026, month: 9 }, cards())], { today: '2026-09-24' });
    }).toThrow('blocked');
    expect(document.querySelector('.kq-print-sheet')).toBeNull();
    expect(document.documentElement.classList.contains('kq-sheet')).toBe(false);
  });
});

describe('openPrintDialog', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  const source = (extra = {}) => ({
    today: '2026-09-24',
    month: { year: 2026, month: 9 },
    cards: [
      { value: '1250_1', label: SOIR, state: 'ready', planning: soir() },
      { value: '1275_1', label: CANTINE, state: 'ready', planning: cantine() },
    ],
    memory: {},
    fetch: pagesFetch({}),
    ...extra,
  });
  const button = (dialog, text) => [...dialog.querySelectorAll('button')].find((b) => b.textContent === text);
  let page;
  beforeEach(() => {
    page = fixtureDocument();
    document.body.innerHTML = page.body.innerHTML;
  });

  it('offers the three periods and closes', () => {
    const dialog = KQ.openPrintDialog(document, source());
    expect(dialog.parentNode).toBe(document.body);
    expect(dialog.open).toBe(true);
    expect([...dialog.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Cette semaine', 'Ce mois', 'Année scolaire', 'Fermer',
    ]);
    button(dialog, 'Fermer').click();
    expect(document.querySelector('.kq-print-dialog')).toBeNull();
  });

  it('prints the month at once', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(document.querySelectorAll('.kq-sheet-page')).toHaveLength(1);
      expect(document.querySelector('.kq-print-dialog')).toBeNull();
    });
    button(KQ.openPrintDialog(document, source()), 'Ce mois').click();
    expect(print).toHaveBeenCalledOnce();
  });

  it('prints the active week', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(document.querySelector('.kq-sheet-week .kq-title').textContent).toBe('Semaine du 21/09 au 27/09/2026');
    });
    button(KQ.openPrintDialog(document, source()), 'Cette semaine').click();
    await flush();
    expect(print).toHaveBeenCalledOnce();
  });

  it('loads the year with progress, then prints one page per month', async () => {
    const last = withoutButton(octobreHtml(), 'btn_mois_suivant');
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const serve = pagesFetch({ '1250_1|10': last, '1275_1|10': withActivity(last, CANTINE) });
    const fetch = vi.fn(async (...args) => { await gate; return serve(...args); });
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(document.querySelectorAll('.kq-sheet-page')).toHaveLength(2);
    });
    const dialog = KQ.openPrintDialog(document, source({ fetch }));
    button(dialog, 'Année scolaire').click();
    expect(dialog.querySelector('.kq-print-status').textContent).toBe("Chargement de l'année… 0 page chargée");
    expect([...dialog.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Annuler']);
    release();
    await flush();
    await flush();
    await flush();
    expect(print).toHaveBeenCalledOnce();
    expect(document.querySelector('.kq-print-dialog')).toBeNull();
  });

  it('uses the plural once two pages are loaded', async () => {
    const serve = pagesFetch({ '1250_1|10': octobreHtml(), '1250_1|11': withoutButton(octobreHtml(), 'btn_mois_suivant') });
    let calls = 0;
    const fetch = vi.fn((url, init) => (calls++ < 2 ? serve(url, init) : new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    })));
    const dialog = KQ.openPrintDialog(document, source({ fetch }));
    button(dialog, 'Année scolaire').click();
    for (let i = 0; i < 6; i += 1) await flush();
    expect(dialog.querySelector('.kq-print-status').textContent).toBe("Chargement de l'année… 2 pages chargées");
    button(dialog, 'Annuler').click();
    await flush();
  });

  it('cancels the year without printing', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const fetch = vi.fn((url, init) => new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const dialog = KQ.openPrintDialog(document, source({ fetch }));
    button(dialog, 'Année scolaire').click();
    await flush();
    button(dialog, 'Annuler').click();
    await flush();
    expect(print).not.toHaveBeenCalled();
    expect(document.querySelector('.kq-print-dialog')).toBeNull();
  });

  it('refuses week and year while a save is pending', () => {
    const fetch = pagesFetch({});
    document.getElementById('enreg_calendrier_v3').value = '1';
    const dialog = KQ.openPrintDialog(document, source({ fetch }));
    button(dialog, 'Année scolaire').click();
    expect(dialog.querySelector('.kq-print-status').textContent).toBe('Impression impossible pendant un enregistrement.');
    expect(fetch).not.toHaveBeenCalled();
    expect(button(dialog, 'Fermer')).toBeDefined();
  });

  it('disables the month while a card is loading', () => {
    const cards = [source().cards[0], { value: '1275_1', label: CANTINE, state: 'loading' }];
    expect(button(KQ.openPrintDialog(document, source({ cards })), 'Ce mois').disabled).toBe(true);
  });

  it('keeps a single dialog', () => {
    KQ.openPrintDialog(document, source());
    KQ.openPrintDialog(document, source());
    expect(document.querySelectorAll('.kq-print-dialog')).toHaveLength(1);
  });
});
