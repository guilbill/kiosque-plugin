import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { loadIntoPage, modifOctobreDocument, entreeModifDocument, fixtureDocument } from './helpers.js';
import '../src/parse.js';
import '../src/render.js';
import '../src/edit-parse.js';
import '../src/edit-render.js';
import '../src/entry-parse.js';
import '../src/entry-render.js';
import '../src/main.js';

const { KQ } = globalThis;
const opts = (extra = {}) => ({ storage: localStorage, today: '2026-10-08', memory: {}, settle: 0, ...extra });
const site = (n) => document.getElementById(`ck_009101_1250_${n}`);
const tile = (n) => document.querySelector(`.kq-tile[data-input-id="ck_009101_1250_${n}"]`);
const labels = () => [...document.querySelectorAll('.kq-change-label')].map((e) => e.textContent);

// The site's checkbox and other controls carry inline onclick="SiteFn(...)"
// handlers; the site's own script isn't loaded here, so jsdom would throw
// when the click proxy clicks them for real. Strip those handlers so only
// the DOM's default click behaviour (e.g. toggling `checked`) runs, except
// on the save button: `siteTarget` finds it by its onclick attribute.
function load(doc) {
  loadIntoPage(doc);
  for (const e of document.querySelectorAll('[onclick]')) {
    if (e.matches('button[onclick^="LanceEnregCalend"]')) continue;
    e.removeAttribute('onclick');
  }
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('kq-print');
});
afterEach(() => vi.useRealTimers());

describe('routing', () => {
  it('shows the edit view on an edit calendar', () => {
    load(modifOctobreDocument());
    expect(KQ.apply(document, opts())).toBe(true);
    expect(document.querySelector('.kq-view').classList.contains('kq-edit')).toBe(true);
    expect(document.querySelector(KQ.CALENDAR).classList.contains('kq-hidden')).toBe(true);
  });

  it('shows the cards on the entry screen', () => {
    load(entreeModifDocument());
    expect(KQ.apply(document, opts())).toBe(true);
    expect(document.querySelector('.kq-view').classList.contains('kq-entry')).toBe(true);
    const blocks = [...document.querySelectorAll('.container_insc_usager')];
    expect(blocks.every((b) => b.classList.contains('kq-hidden'))).toBe(true);
    expect(document.querySelector('.kq-view').nextElementSibling).toBe(blocks[0]);
  });

  it('keeps the v1 view on the reservations page', () => {
    load(fixtureDocument());
    expect(KQ.apply(document, opts({ today: '2026-09-24' }))).toBe(true);
    const view = document.querySelector('.kq-view');
    expect(view.classList.contains('kq-edit')).toBe(false);
    expect(view.querySelector('.kq-grid')).not.toBeNull();
  });

  it('leaves an unknown edit calendar untouched and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const doc = modifOctobreDocument();
    const blank = [...doc.querySelectorAll('.calendusa_day_data')]
      .find((d) => !d.querySelector('input') && d.textContent.trim() === '');
    blank.innerHTML = '<img src="x.png">';
    load(doc);
    expect(KQ.apply(document, opts())).toBe(false);
    expect(document.querySelector('.kq-view')).toBeNull();
    expect(warn).toHaveBeenCalledWith('[kiosque-plugin] unknown calendar markup');
  });

  it('warns on an unknown entry screen', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const doc = entreeModifDocument();
    doc.querySelector('.img_jour_reserve_hebdo').className = 'img_autre';
    load(doc);
    expect(KQ.apply(document, opts())).toBe(false);
    expect(warn).toHaveBeenCalledWith('[kiosque-plugin] unknown entry markup');
  });

  it('hides the site legend and save button, keeps Retour visible', () => {
    const doc = modifOctobreDocument();
    const retourId = doc.querySelector('#bouton_enreg_calend button[onclick^="ChangementModuleK"]').id;
    load(doc);
    expect(KQ.apply(document, opts())).toBe(true);
    const saveButton = document.querySelector('button[onclick^="LanceEnregCalend"]');
    expect(saveButton.closest('.div_bt_messageboard_a').classList.contains('kq-hidden')).toBe(true);
    const legend = [...document.querySelectorAll('.soustitre')].find((e) => e.textContent.trim() === 'Légende');
    expect(legend.parentElement.classList.contains('kq-hidden')).toBe(true);
    const retour = document.getElementById(retourId);
    expect(retour.classList.contains('kq-hidden')).toBe(false);
    // The insertion anchor must still be the calendar block.
    expect(document.querySelector('.kq-view').nextElementSibling).toBe(document.querySelector(KQ.CALENDAR));
  });
});

describe('edit click proxy', () => {
  beforeEach(() => load(modifOctobreDocument()));

  it('books a day by clicking the site checkbox', () => {
    KQ.apply(document, opts());
    tile(6).click();
    expect(site(6).checked).toBe(true);
    expect(labels()).toEqual(['+ mardi 6 oct.']);
  });

  it('shows the site refusing a change right away', () => {
    site(6).addEventListener('click', () => { site(6).checked = false; });
    KQ.apply(document, opts());
    tile(6).click();
    expect(site(6).checked).toBe(false);
    expect(document.querySelector('.kq-empty').textContent).toBe('Aucun changement');
  });

  it('shows the site refusing a change late', () => {
    vi.useFakeTimers();
    site(6).addEventListener('click', () => setTimeout(() => { site(6).checked = false; }, 100));
    KQ.apply(document, opts({ settle: 300 }));
    tile(6).click();
    expect(labels()).toEqual(['+ mardi 6 oct.']);
    vi.advanceTimersByTime(300);
    expect(document.querySelector('.kq-empty').textContent).toBe('Aucun changement');
  });

  it('undoes a change with ✕', () => {
    KQ.apply(document, opts());
    tile(6).click();
    document.querySelector('.kq-undo').click();
    expect(site(6).checked).toBe(false);
    expect(document.querySelector('.kq-empty').textContent).toBe('Aucun changement');
  });

  it('saves with the site button', () => {
    const save = document.querySelector('button[onclick^="LanceEnregCalend"]');
    const spy = vi.spyOn(save, 'click').mockImplementation(() => {});
    KQ.apply(document, opts());
    tile(6).click();
    document.querySelector('.kq-save').click();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('keeps the page-load snapshot across re-renders', () => {
    const memory = {};
    KQ.apply(document, opts({ memory }));
    tile(6).click();
    expect(memory.initial.ck_009101_1250_6).toBe(false);
  });

  it('lists changes made in the original view', () => {
    KQ.apply(document, opts());
    document.querySelector('.kq-toggle').click();
    site(6).click();
    document.querySelector('.kq-toggle').click();
    expect(labels()).toEqual(['+ mardi 6 oct.']);
  });

  it('keeps focus on the same tile after a re-render', () => {
    KQ.apply(document, opts());
    tile(6).focus();
    tile(6).click();
    expect(document.activeElement.dataset.inputId).toBe('ck_009101_1250_6');
  });

  it('warns and re-reads when the site checkbox is gone', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    KQ.apply(document, opts());
    const target = tile(6);
    site(6).remove();
    expect(() => target.click()).not.toThrow();
    expect(warn).toHaveBeenCalledWith('[kiosque-plugin] missing site element');
    expect(document.querySelector('.kq-view')).not.toBeNull();
  });
});

describe('start on the edit page', () => {
  it('re-reads on later activity when the site refuses a change through a delayed dialog', () => {
    vi.useFakeTimers();
    load(modifOctobreDocument());
    const observer = KQ.start(document, { storage: localStorage, now: () => '2026-10-08', delay: 0, settle: 50 });
    tile(6).click();
    expect(labels()).toEqual(['+ mardi 6 oct.']);
    // Let the click's own settle re-read run out first, still confirming the change.
    vi.advanceTimersByTime(50);
    expect(labels()).toEqual(['+ mardi 6 oct.']);
    // The site's dialog callback (user clicks OK, possibly seconds later)
    // unchecks the box and nothing about that click touches our view.
    site(6).checked = false;
    const button = document.createElement('button');
    document.body.append(button);
    button.click();
    vi.advanceTimersByTime(50);
    expect(document.querySelector('.kq-empty').textContent).toBe('Aucun changement');
    observer.disconnect();
  });

  it('keeps the snapshot memory shared across observer re-renders', async () => {
    load(modifOctobreDocument());
    const observer = KQ.start(document, { storage: localStorage, now: () => '2026-10-08', delay: 0, settle: 0 });
    tile(6).click();
    expect(labels()).toEqual(['+ mardi 6 oct.']);
    document.querySelector(KQ.CALENDAR).append(document.createElement('div'));
    await new Promise((r) => setTimeout(r, 20));
    expect(labels()).toEqual(['+ mardi 6 oct.']);
    observer.disconnect();
  });
});

describe('entry click proxy', () => {
  it("renders a real link to the site's edit calendar", () => {
    load(entreeModifDocument());
    const anchor = document.querySelector('a[href^="javascript:ChargeCalendEnfService(\'009101\',\'1275\'"]');
    const spy = vi.spyOn(anchor, 'click').mockImplementation(() => {});
    KQ.apply(document, opts());
    const link = document.querySelectorAll('.kq-edit-btn')[1];
    expect(link.getAttribute('href')).toBe("javascript:ChargeCalendEnfService('009101','1275',1,'1', '0');");
    // Prevent the jsdom navigation the real href would otherwise trigger.
    link.addEventListener('click', (event) => event.preventDefault());
    link.click();
    expect(spy).not.toHaveBeenCalled();
  });
});
