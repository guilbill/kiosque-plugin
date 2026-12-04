import { describe, it, expect } from 'vitest';
import { entreeModifDocument, modifOctobreDocument, fixtureDocument } from './helpers.js';
import '../src/parse.js';
import '../src/render.js';
import '../src/entry-parse.js';
import '../src/entry-render.js';

const { KQ } = globalThis;
const SOIR = 'ACCUEIL SOIR TILLEUL 16H30-17H30 2026/2027';
const CANTINE = 'RESTAURATION SCOLAIRE TILLEULS 2026/2027';

describe('entryParse', () => {
  it('reads every household member with age', () => {
    const members = KQ.entryParse(entreeModifDocument());
    expect(members.map((m) => [m.child, m.age])).toEqual([
      ['DURAND Louis', '6 ans'],
      ['DURAND Jules', '9 ans'],
      ['MARTIN Paul', 'Adulte'],
      ['DURAND Laure Anne', 'Adulte'],
    ]);
    expect(members[2].activities).toEqual([]);
  });

  it('reads activities, weekly pattern and edit link', () => {
    const [louis] = KQ.entryParse(entreeModifDocument());
    expect(louis.activities.map((a) => a.name)).toEqual([SOIR, CANTINE]);
    expect(louis.activities[0].pattern).toEqual([true, false, false, true, true, false, false]);
    expect(louis.activities[1].pattern).toEqual([true, true, false, true, true, false, false]);
    expect(louis.activities[0].link).toBe("javascript:ChargeCalendEnfService('009101','1250',1,'1', '0');");
  });

  it('returns null on an unknown pattern image', () => {
    const doc = entreeModifDocument();
    doc.querySelector('.img_jour_reserve_hebdo').className = 'img_autre';
    expect(KQ.entryParse(doc)).toBeNull();
  });

  it('spots the entry page only', () => {
    expect(KQ.isEntryPage(entreeModifDocument())).toBe(true);
    expect(KQ.isEntryPage(modifOctobreDocument())).toBe(false);
    expect(KQ.isEntryPage(fixtureDocument())).toBe(false);
  });
});

describe('entryRender', () => {
  const view = () => KQ.entryRender(KQ.entryParse(entreeModifDocument()));

  it('shows one card per child with activities', () => {
    const v = view();
    expect(v.classList.contains('kq-entry')).toBe(true);
    expect(v.querySelector('.kq-title').textContent).toBe('Modifier mes réservations');
    expect([...v.querySelectorAll('.kq-card-name')].map((e) => e.textContent)).toEqual(['Louis', 'Jules']);
    expect([...v.querySelectorAll('.kq-age')].map((e) => e.textContent)).toEqual(['6 ans', '9 ans']);
  });

  it('labels activities with icon and short name, full name on hover', () => {
    const names = [...view().querySelector('.kq-card').querySelectorAll('.kq-act-name')];
    expect(names.map((e) => e.textContent)).toEqual([
      '🌙 Accueil soir tilleul 16h30-17h30',
      '🍽 Restauration scolaire tilleuls',
    ]);
    expect(names[0].title).toBe(SOIR);
  });

  it('shows the weekly pattern on booked weekdays only', () => {
    const row = view().querySelector('.kq-act');
    const pats = [...row.querySelectorAll('.kq-pat')];
    expect(pats.map((e) => e.textContent)).toEqual(['Lu', 'Ma', 'Je', 'Ve']);
    expect(pats.map((e) => e.classList.contains('kq-yes'))).toEqual([true, false, true, true]);
  });

  it('carries the site link on each edit button', () => {
    const links = [...view().querySelectorAll('.kq-edit-btn')].map((e) => e.getAttribute('href'));
    expect(links).toHaveLength(4);
    expect(links[0]).toBe("javascript:ChargeCalendEnfService('009101','1250',1,'1', '0');");
  });
});

describe('activityIcon', () => {
  it('picks an icon by keyword', () => {
    expect(KQ.activityIcon(SOIR)).toBe('🌙');
    expect(KQ.activityIcon('CANTINE MATERNELLE')).toBe('🍽');
    expect(KQ.activityIcon('GARDERIE MATIN')).toBe('');
  });
});
