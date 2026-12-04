import { describe, it, expect, vi } from 'vitest';
import { fixtureDocument, cantineHtml } from './helpers.js';
import '../src/parse.js';
import '../src/render.js';

const { KQ } = globalThis;
const SOIR = 'ACCUEIL SOIR TILLEUL 16H30-17H30 2026/2027';
const CANTINE = 'RESTAURATION SCOLAIRE TILLEULS 2026/2027';
const soir = () => KQ.parse(fixtureDocument());
const cantine = () => KQ.parse(new DOMParser().parseFromString(cantineHtml(), 'text/html'));
const view = (cards) => KQ.renderAll(cards, { today: '2026-09-24', month: { year: 2026, month: 9 } });

describe('renderAll', () => {
  it('shows one card per activity with a row per child', () => {
    const v = view([
      { label: SOIR, state: 'ready', planning: soir() },
      { label: CANTINE, state: 'ready', planning: cantine() },
    ]);
    expect(v.classList.contains('kq-all')).toBe(true);
    expect(v.querySelector('.kq-title').textContent).toBe('Réservations · septembre 2026');
    expect(v.querySelector('.kq-toggle').textContent).toBe("Voir l'original");
    expect([...v.querySelectorAll('.kq-activity-title')].map((e) => e.textContent)).toEqual([
      '🌙 Accueil soir tilleul 16h30-17h30',
      '🍽 Restauration scolaire tilleuls',
    ]);
    for (const card of v.querySelectorAll('.kq-activity-card')) {
      expect([...card.querySelectorAll('.kq-kid')].map((e) => e.textContent)).toEqual(['Louis', 'Jules']);
    }
    expect(v.querySelectorAll('.kq-legend')).toHaveLength(1);
    expect(v.querySelectorAll('.kq-today')).toHaveLength(4);
  });

  it('shows loading and error cards', () => {
    const v = view([
      { label: SOIR, state: 'loading' },
      { label: CANTINE, state: 'error' },
    ]);
    expect(v.querySelector('.kq-loading').textContent).toBe('Chargement…');
    expect(v.querySelector('.kq-error').textContent).toBe('Impossible de charger cette activité.');
    expect(v.querySelector('.kq-grid')).toBeNull();
  });

  it('has a print button that does not print by itself', () => {
    const print = vi.spyOn(globalThis, 'print').mockImplementation(() => {});
    const v = view([{ label: SOIR, state: 'ready', planning: soir() }]);
    const button = v.querySelector('.kq-print-btn');
    expect(button.textContent).toBe('Imprimer');
    expect(button.disabled).toBe(false);
    button.click();
    expect(print).not.toHaveBeenCalled();
  });

  it('builds a lone activity card', () => {
    const card = KQ.activityCard({ label: CANTINE, state: 'ready', planning: cantine() }, '2026-09-24');
    expect(card.classList.contains('kq-activity-card')).toBe(true);
    expect(card.querySelector('.kq-activity-title').textContent).toBe('🍽 Restauration scolaire tilleuls');
    expect(card.querySelector('.kq-grid')).not.toBeNull();
    expect(KQ.activityCard({ label: CANTINE, state: 'error' }, '2026-09-24').querySelector('.kq-error')).not.toBeNull();
    expect(KQ.legend().classList.contains('kq-legend')).toBe(true);
  });

  it('disables printing while an activity is loading', () => {
    const v = view([
      { label: SOIR, state: 'ready', planning: soir() },
      { label: CANTINE, state: 'loading' },
    ]);
    expect(v.querySelector('.kq-print-btn').disabled).toBe(true);
  });

  it('keeps the single view unchanged', () => {
    const v = KQ.render(soir(), { today: '2026-09-24' });
    expect(v.classList.contains('kq-all')).toBe(false);
    expect(v.querySelector('.kq-title').textContent).toBe(`${SOIR} · septembre 2026`);
    expect(v.querySelectorAll('.kq-grid')).toHaveLength(1);
  });
});
