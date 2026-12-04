import { describe, it, expect } from 'vitest';
import { fixtureDocument, modifOctobreDocument, modifSeptembreDocument, entreeModifDocument } from './helpers.js';
import '../src/parse.js';
import '../src/render.js';
import '../src/edit-parse.js';

const { KQ } = globalThis;
const dayOf = (planning, date) => planning.days.find((d) => d.date === date);

describe('shared helpers', () => {
  it('exposes the month parser and labels', () => {
    expect(KQ.parseMonth('OCTOBRE 2026')).toEqual({ year: 2026, month: 10 });
    expect(KQ.monthLabel({ year: 2026, month: 10 })).toBe('octobre 2026');
    expect(KQ.WEEKDAY).toEqual(['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di']);
  });
});

describe('editParse', () => {
  it('reads child, activity, month and three weeks', () => {
    const planning = KQ.editParse(modifOctobreDocument());
    expect(planning.child).toBe('DURAND Louis');
    expect(planning.activity).toBe('ACCUEIL SOIR TILLEUL 16H30-17H30 2026/2027');
    expect(planning.month).toEqual({ year: 2026, month: 10 });
    expect(planning.days).toHaveLength(21);
    expect(planning.days[0].date).toBe('2026-09-28');
  });

  it('reads each day state from its checkbox', () => {
    const planning = KQ.editParse(modifOctobreDocument());
    expect(dayOf(planning, '2026-10-06')).toEqual({ date: '2026-10-06', weekday: 1, state: 'libre', inputId: 'ck_009101_1250_6' });
    expect(dayOf(planning, '2026-10-05').state).toBe('reserve');
    expect(dayOf(planning, '2026-10-01').state).toBe('fige');
    expect(dayOf(planning, '2026-10-02').state).toBe('fige_reserve');
    expect(dayOf(planning, '2026-10-07')).toEqual({ date: '2026-10-07', weekday: 2, state: 'ferme' });
    expect(dayOf(planning, '2026-10-03').state).toBe('ferme');
  });

  it('follows the live checked property', () => {
    const doc = modifOctobreDocument();
    doc.getElementById('ck_009101_1250_6').checked = true;
    expect(dayOf(KQ.editParse(doc), '2026-10-06').state).toBe('reserve');
  });

  it('locks every open day of a past month', () => {
    const planning = KQ.editParse(modifSeptembreDocument());
    const open = planning.days.filter((d) => d.state !== 'ferme');
    expect(open.every((d) => d.state === 'fige' || d.state === 'fige_reserve')).toBe(true);
    expect(dayOf(planning, '2026-09-01').state).toBe('fige_reserve');
    expect(dayOf(planning, '2026-09-11').state).toBe('fige');
  });

  it('never reads the week and month checkboxes as days', () => {
    const doc = modifOctobreDocument();
    expect(doc.querySelector('input[id^="ck_week_"]')).not.toBeNull();
    expect(doc.querySelector('input[id^="ck_month_"]')).not.toBeNull();
    const ids = KQ.editParse(doc).days.map((d) => d.inputId).filter(Boolean);
    expect(ids).toHaveLength(10);
    expect(ids.every((id) => /^ck_\d+_\d+_\d+$/.test(id))).toBe(true);
  });

  it('returns null on a cell with unknown content', () => {
    const doc = modifOctobreDocument();
    const blank = [...doc.querySelectorAll('.calendusa_day_data')]
      .find((d) => !d.querySelector('input') && d.textContent.trim() === '');
    blank.innerHTML = '<img src="x.png">';
    expect(KQ.editParse(doc)).toBeNull();
  });

  it('returns null on the view page and on a foreign page', () => {
    expect(KQ.editParse(fixtureDocument())).toBeNull();
    expect(KQ.editParse(new DOMParser().parseFromString('<p>Accueil</p>', 'text/html'))).toBeNull();
  });
});

describe('editSnapshot', () => {
  it('maps each checkbox to booked or not', () => {
    const snapshot = KQ.editSnapshot(KQ.editParse(modifOctobreDocument()));
    expect(Object.keys(snapshot)).toHaveLength(10);
    expect(snapshot.ck_009101_1250_6).toBe(false);
    expect(snapshot.ck_009101_1250_5).toBe(true);
    expect(snapshot.ck_009101_1250_2).toBe(true);
    expect(snapshot.ck_009101_1250_1).toBe(false);
  });
});

describe('isEditPage', () => {
  it('spots edit calendars only', () => {
    expect(KQ.isEditPage(modifOctobreDocument())).toBe(true);
    expect(KQ.isEditPage(modifSeptembreDocument())).toBe(true);
    expect(KQ.isEditPage(fixtureDocument())).toBe(false);
    expect(KQ.isEditPage(entreeModifDocument())).toBe(false);
  });
});
