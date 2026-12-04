import { describe, it, expect, beforeAll } from 'vitest';
import { fixtureDocument, octobreDocument, membreDocument } from './helpers.js';
import '../src/parse.js';

const { KQ } = globalThis;
const stateOn = (child, date) => child.days.find((d) => d.date === date)?.state;

describe('parse', () => {
  let planning;
  beforeAll(() => {
    planning = KQ.parse(fixtureDocument());
  });

  it('reads the activity and the displayed month', () => {
    expect(planning.activity).toBe('ACCUEIL SOIR TILLEUL 16H30-17H30 2026/2027');
    expect(planning.month).toEqual({ year: 2026, month: 9 });
  });

  it('reads one entry per child with 35 days each', () => {
    expect(planning.children.map((c) => c.name)).toEqual(['DURAND Louis', 'DURAND Jules']);
    for (const child of planning.children) expect(child.days).toHaveLength(35);
  });

  it('reads each day state', () => {
    const [louis, jules] = planning.children;
    expect(stateOn(louis, '2026-09-11')).toBe('non_reserve');
    expect(stateOn(jules, '2026-09-11')).toBe('reserve');
    expect(stateOn(louis, '2026-09-01')).toBe('reserve');
    expect(stateOn(louis, '2026-09-02')).toBe('ferme');
  });

  it('dates closed days from the week header', () => {
    const first = planning.children[0].days[0];
    expect(first).toEqual({ date: '2026-08-31', weekday: 0, state: 'ferme' });
    expect(planning.children[0].days[34].date).toBe('2026-10-04');
  });

  it('returns null on a page without calendar', () => {
    const doc = new DOMParser().parseFromString('<p>Accueil</p>', 'text/html');
    expect(KQ.parse(doc)).toBeNull();
  });

  it('returns null on an unknown day state', () => {
    const doc = fixtureDocument();
    const icon = doc.querySelector('.calendusa_day_data .icone_valid');
    icon.classList.replace('icone_valid', 'icone_attente');
    expect(KQ.parse(doc)).toBeNull();
  });

  it('keeps the activity of each block', () => {
    const membre = KQ.parse(membreDocument());
    expect(membre.children.map((c) => [c.name, c.activity])).toEqual([
      ['DURAND Louis', 'ACCUEIL SOIR TILLEUL 16H30-17H30 2026/2027'],
      ['DURAND Louis', 'RESTAURATION SCOLAIRE TILLEULS 2026/2027'],
    ]);
  });

  it('reads states from the icon, whatever the legend class', () => {
    const october = KQ.parse(octobreDocument());
    expect(october.month).toEqual({ year: 2026, month: 10 });
    const [louis, jules] = october.children;
    expect(stateOn(louis, '2026-10-06')).toBe('non_reserve');
    expect(stateOn(jules, '2026-10-06')).toBe('reserve');
    expect(stateOn(louis, '2026-10-01')).toBe('non_reserve');
    expect(stateOn(louis, '2026-09-29')).toBe('ferme');
  });

  it('returns null without a month title', () => {
    const doc = fixtureDocument();
    doc.querySelector('.titre_calend').remove();
    expect(KQ.parse(doc)).toBeNull();
  });

  it('returns null when children cover different dates', () => {
    const doc = fixtureDocument();
    const weeks = doc.querySelectorAll('#calendrier_inscription_1 .calend_bloc_semaine');
    weeks[0].remove();
    expect(KQ.parse(doc)).toBeNull();
  });

  it('returns null on a mismatched jour_ input value', () => {
    const doc = fixtureDocument();
    doc.querySelector('input[id^="jour_"]').value = '20260902';
    expect(KQ.parse(doc)).toBeNull();
  });
});

describe('weekMonday', () => {
  it('handles a week crossing the year', () => {
    expect(KQ.weekMonday(', du 28 au 03/01/2027').toISOString().slice(0, 10)).toBe('2026-12-28');
  });

  it('returns null on an unreadable header', () => {
    expect(KQ.weekMonday('Semaine 36')).toBeNull();
  });
});
