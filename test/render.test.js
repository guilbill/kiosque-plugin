import { describe, it, expect, beforeAll } from 'vitest';
import { fixtureDocument, membreDocument } from './helpers.js';
import '../src/parse.js';
import '../src/render.js';

const { KQ } = globalThis;

describe('render', () => {
  let view;
  beforeAll(() => {
    view = KQ.render(KQ.parse(fixtureDocument()), { today: '2026-09-24' });
  });

  it('builds one row per child with first names', () => {
    expect([...view.querySelectorAll('.kq-kid')].map((e) => e.textContent)).toEqual(['Louis', 'Jules']);
    expect(view.querySelectorAll('.kq-week')).toHaveLength(10);
  });

  it('hides weekdays closed everywhere', () => {
    const weekdays = new Set([...view.querySelectorAll('.kq-day')].map((e) => e.dataset.weekday));
    expect([...weekdays].sort()).toEqual(['0', '1', '3', '4']);
  });

  it('groups each week in its own block, names repeated for narrow screens', () => {
    const blocks = [...view.querySelectorAll('.kq-grid > .kq-week-block')];
    expect(blocks).toHaveLength(5);
    for (const block of blocks) {
      expect(block.querySelectorAll('.kq-weekdays')).toHaveLength(1);
      expect(block.querySelectorAll('.kq-week')).toHaveLength(2);
    }
    // The first block carries the row labels; the others repeat them, shown only when stacked.
    expect(blocks[0].querySelectorAll('.kq-kid-repeat')).toHaveLength(0);
    expect([...blocks[3].querySelectorAll('.kq-kid-repeat')].map((e) => e.textContent)).toEqual(['Louis', 'Jules']);
  });

  it('places every cell on the month grid for wide screens', () => {
    const blocks = [...view.querySelectorAll('.kq-week-block')];
    const place = (node) => [node.style.getPropertyValue('--col'), node.style.getPropertyValue('--row')];
    expect(place(blocks[0].querySelector('.kq-weekdays'))).toEqual(['2', '1']);
    expect(place(blocks[2].querySelectorAll('.kq-week')[1])).toEqual(['4', '3']);
    expect(place(blocks[0].querySelectorAll('.kq-kid')[1])).toEqual(['1', '3']);
    expect(blocks[2].querySelector('.kq-week').classList.contains('kq-later')).toBe(true);
    expect(blocks[0].querySelector('.kq-week').classList.contains('kq-later')).toBe(false);
  });

  it('heads each day column with its weekday and date', () => {
    const heads = [...view.querySelectorAll('.kq-weekdays')];
    expect(heads).toHaveLength(5);
    for (const head of heads) {
      expect([...head.querySelectorAll('.kq-wd-name')].map((e) => e.textContent)).toEqual(['Lu', 'Ma', 'Je', 'Ve']);
    }
    expect([...heads[0].querySelectorAll('.kq-wd-date')].map((e) => e.textContent)).toEqual(['31', '1', '3', '4']);
    expect(view.querySelector('.kq-week-label')).toBeNull();
  });

  it('fades and highlights header dates like the tiles', () => {
    const wds = [...view.querySelectorAll('.kq-wd')];
    expect(wds[0].classList.contains('kq-out')).toBe(true);
    expect(wds[1].classList.contains('kq-out')).toBe(false);
    const today = wds.filter((e) => e.classList.contains('kq-today-head'));
    expect(today.map((e) => e.textContent)).toEqual(['Je24']);
  });

  it('shows Wednesday as soon as one child can book it', () => {
    const planning = KQ.parse(fixtureDocument());
    const wednesday = planning.children[1].days.find((d) => d.date === '2026-09-09');
    wednesday.state = 'reserve';
    const v = KQ.render(planning, { today: '2026-09-24' });
    const head = v.querySelectorAll('.kq-weekdays')[1];
    expect([...head.querySelectorAll('.kq-wd-name')].map((e) => e.textContent)).toEqual(['Lu', 'Ma', 'Me', 'Je', 'Ve']);
    expect([...head.querySelectorAll('.kq-wd-date')].map((e) => e.textContent)).toEqual(['7', '8', '9', '10', '11']);
    const tiles = [...v.querySelectorAll('.kq-day[data-date="2026-09-09"]')];
    expect(tiles.map((t) => t.textContent)).toEqual(['–', '✓']);
    expect(v.querySelectorAll('.kq-week')[0].children).toHaveLength(5);
  });

  it('marks states with a class and a symbol', () => {
    const tile = view.querySelector('.kq-day[data-date="2026-09-01"]');
    expect(tile.classList.contains('kq-reserve')).toBe(true);
    expect(tile.textContent).toBe('✓');
    expect(tile.title).toBe('Ma 01/09 : réservé');
  });

  it('highlights today', () => {
    const tiles = view.querySelectorAll('.kq-today');
    expect(tiles).toHaveLength(2);
    for (const t of tiles) expect(t.dataset.date).toBe('2026-09-24');
  });

  it('fades days outside the month', () => {
    expect(view.querySelector('.kq-day[data-date="2026-08-31"]').classList.contains('kq-out')).toBe(true);
    expect(view.querySelector('.kq-day[data-date="2026-10-01"]').classList.contains('kq-out')).toBe(true);
    expect(view.querySelector('.kq-day[data-date="2026-09-30"]')).toBeNull();
    expect(view.querySelector('.kq-day[data-date="2026-09-29"]').classList.contains('kq-out')).toBe(false);
  });

  it('shows the header, toggle and legend', () => {
    expect(view.querySelector('.kq-title').textContent).toBe('ACCUEIL SOIR TILLEUL 16H30-17H30 2026/2027 · septembre 2026');
    expect(view.querySelector('.kq-toggle').textContent).toBe("Voir l'original");
    expect(view.querySelector('.kq-legend')).not.toBeNull();
  });
});

describe('render, one household member selected', () => {
  let view;
  beforeAll(() => {
    view = KQ.render(KQ.parse(membreDocument()), { today: '2026-09-24' });
  });

  it('titles the view with the child', () => {
    expect(view.querySelector('.kq-title').textContent).toBe('Louis · septembre 2026');
  });

  it('labels each row with a short activity name, full name on hover', () => {
    const rows = [...view.querySelectorAll('.kq-kid')];
    expect(rows.map((e) => e.textContent)).toEqual(['Accueil soir tilleul 16h30-17h30', 'Restauration scolaire tilleuls']);
    expect(rows[1].title).toBe('RESTAURATION SCOLAIRE TILLEULS 2026/2027');
  });
});

describe('render, rows sharing neither child nor activity', () => {
  it('keeps only the month in the title and names both in each row', () => {
    const planning = KQ.parse(fixtureDocument());
    planning.children[1].activity = 'RESTAURATION SCOLAIRE TILLEULS 2026/2027';
    const view = KQ.render(planning, { today: '2026-09-24' });
    expect(view.querySelector('.kq-title').textContent).toBe('septembre 2026');
    expect([...view.querySelectorAll('.kq-kid')].map((e) => e.textContent)).toEqual([
      'Louis · Accueil soir tilleul 16h30-17h30',
      'Jules · Restauration scolaire tilleuls',
    ]);
  });
});

describe('shortActivity', () => {
  it('drops the school year and uses sentence case', () => {
    expect(KQ.shortActivity('ACCUEIL SOIR TILLEUL 16H30-17H30 2026/2027')).toBe('Accueil soir tilleul 16h30-17h30');
    expect(KQ.shortActivity('RESTAURATION SCOLAIRE TILLEULS 2026-2027')).toBe('Restauration scolaire tilleuls');
  });
});

describe('displayName', () => {
  it('drops the all-caps surname', () => {
    expect(KQ.displayName('DURAND Laure Anne')).toBe('Laure Anne');
    expect(KQ.displayName('DURAND')).toBe('DURAND');
  });
});
