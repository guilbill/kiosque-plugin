import { describe, it, expect, beforeEach, vi } from 'vitest';
import { loadFixtureIntoPage } from './helpers.js';
import '../src/parse.js';
import '../src/render.js';
import '../src/main.js';

const { KQ } = globalThis;
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const calendars = () => [...document.querySelectorAll(KQ.CALENDAR)];
const opts = () => ({ storage: localStorage, today: '2026-09-24' });

beforeEach(() => {
  localStorage.clear();
  loadFixtureIntoPage();
  document.documentElement.classList.remove('kq-print');
});

describe('apply', () => {
  it('hides the originals and inserts the view before them', () => {
    expect(KQ.apply(document, opts())).toBe(true);
    expect(calendars().every((c) => c.classList.contains('kq-hidden'))).toBe(true);
    expect(document.querySelector('.kq-view').nextElementSibling).toBe(calendars()[0]);
    const legend = [...document.querySelectorAll('.calend_inscription:not([id])')]
      .find((e) => e.querySelector('.icone_clean'));
    expect(legend.classList.contains('kq-hidden')).toBe(true);
  });

  it('toggles between views and remembers the choice', () => {
    KQ.apply(document, opts());
    const toggle = () => document.querySelector('.kq-toggle');
    toggle().click();
    expect(calendars().some((c) => c.classList.contains('kq-hidden'))).toBe(false);
    expect(document.querySelector('.kq-view').classList.contains('kq-collapsed')).toBe(true);
    expect(toggle().textContent).toBe('Vue compacte');
    expect(localStorage.getItem('kq-view-mode')).toBe('original');
    toggle().click();
    expect(calendars().every((c) => c.classList.contains('kq-hidden'))).toBe(true);
    expect(localStorage.getItem('kq-view-mode')).toBe('compact');
  });

  it('starts in original mode when stored', () => {
    localStorage.setItem('kq-view-mode', 'original');
    KQ.apply(document, opts());
    expect(calendars().some((c) => c.classList.contains('kq-hidden'))).toBe(false);
  });

  it('leaves unknown markup untouched and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    document.querySelector('.titre_calend').remove();
    expect(KQ.apply(document, opts())).toBe(false);
    expect(document.querySelector('.kq-view')).toBeNull();
    expect(document.querySelector('.kq-hidden')).toBeNull();
    expect(warn).toHaveBeenCalledWith('[kiosque-plugin] unknown calendar markup');
  });

  it('stays silent on pages without calendar', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    document.body.innerHTML = '<p>Accueil</p>';
    expect(KQ.apply(document, opts())).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  it('sets the kq-print class in compact mode', () => {
    KQ.apply(document, opts());
    expect(document.documentElement.classList.contains('kq-print')).toBe(true);
  });

  it('removes the kq-print class in original mode', () => {
    KQ.apply(document, opts());
    document.querySelector('.kq-toggle').click();
    expect(document.documentElement.classList.contains('kq-print')).toBe(false);
  });

  it('falls back to compact view when storage throws', () => {
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    KQ.apply(document, { storage: broken, today: '2026-09-24' });
    expect(calendars().every((c) => c.classList.contains('kq-hidden'))).toBe(true);
    document.querySelector('.kq-toggle').click();
    expect(calendars().some((c) => c.classList.contains('kq-hidden'))).toBe(false);
  });
});

describe('start', () => {
  it('re-renders once when the site changes the calendar', async () => {
    const observer = KQ.start(document, { storage: localStorage, now: () => '2026-09-24', delay: 0 });
    const render = vi.spyOn(KQ, 'render');
    for (const c of calendars()) {
      const legende = c.querySelector('.calendusa_legende_1, .calendusa_legende_4');
      const closed = document.createElement('span');
      closed.className = 'icone_jour_ferme';
      legende.closest('.calendusa_week_day').append(closed);
    }
    await wait();
    expect(render).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('.kq-view')).toHaveLength(1);
    await wait();
    expect(render).toHaveBeenCalledTimes(1);
    observer.disconnect();
  });

  it('ignores unrelated DOM changes that do not affect the planning', async () => {
    const observer = KQ.start(document, { storage: localStorage, now: () => '2026-09-24', delay: 0 });
    const render = vi.spyOn(KQ, 'render');
    document.body.append(document.createElement('div'));
    await wait();
    expect(render).not.toHaveBeenCalled();
    observer.disconnect();
  });

  it('keeps original mode across a site re-render', async () => {
    const observer = KQ.start(document, { storage: localStorage, now: () => '2026-09-24', delay: 0 });
    document.querySelector('.kq-toggle').click();
    calendars()[0].append(document.createElement('div'));
    await wait();
    expect(document.querySelector('.kq-view').classList.contains('kq-collapsed')).toBe(true);
    expect(calendars().some((c) => c.classList.contains('kq-hidden'))).toBe(false);
    observer.disconnect();
  });

  it('removes the stale view when the calendar disappears', async () => {
    const observer = KQ.start(document, { storage: localStorage, now: () => '2026-09-24', delay: 0 });
    for (const c of calendars()) c.remove();
    await wait();
    expect(document.querySelector('.kq-view')).toBeNull();
    expect(document.querySelector('.kq-hidden')).toBeNull();
    observer.disconnect();
  });

  it('removes the kq-print class when the calendar disappears', async () => {
    const observer = KQ.start(document, { storage: localStorage, now: () => '2026-09-24', delay: 0 });
    for (const c of calendars()) c.remove();
    await wait();
    expect(document.documentElement.classList.contains('kq-print')).toBe(false);
    observer.disconnect();
  });
});
