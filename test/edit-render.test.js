import { describe, it, expect } from 'vitest';
import { modifOctobreDocument } from './helpers.js';
import '../src/parse.js';
import '../src/render.js';
import '../src/edit-parse.js';
import '../src/edit-render.js';

const { KQ } = globalThis;

// Renders October with the page-load snapshot, after `change` touched the site's checkboxes.
function build(change) {
  const doc = modifOctobreDocument();
  const initial = KQ.editSnapshot(KQ.editParse(doc));
  change?.(doc);
  return KQ.editRender(KQ.editParse(doc), { today: '2026-10-08', initial });
}
const box = (doc, n) => doc.getElementById(`ck_009101_1250_${n}`);
const labels = (view) => [...view.querySelectorAll('.kq-change-label')].map((e) => e.textContent);

describe('editRender', () => {
  it('titles the view with child, short activity and month', () => {
    expect(build().querySelector('.kq-title').textContent)
      .toBe('Louis · Accueil soir tilleul 16h30-17h30 · octobre 2026');
    expect(build().querySelector('.kq-toggle').textContent).toBe("Voir l'original");
  });

  it('shows open weekdays only, one row per week', () => {
    const view = build();
    expect([...view.querySelectorAll('.kq-cal-head')].map((e) => e.textContent)).toEqual(['Lu', 'Ma', 'Je', 'Ve']);
    expect([...view.querySelectorAll('.kq-cal-week')].map((e) => e.textContent)).toEqual(['28/09', '05/10', '12/10']);
    expect(view.querySelector('[data-date="2026-09-28"]')).toBeNull();
    expect(view.querySelectorAll('.kq-out')).toHaveLength(2);
  });

  it('makes only editable days clickable', () => {
    const view = build();
    const clickable = [...view.querySelectorAll('button.kq-tile')].map((e) => e.dataset.date.slice(8));
    expect(clickable).toEqual(['05', '06', '08', '09', '12', '13', '15', '16']);
    const locked = view.querySelector('[data-date="2026-10-01"]');
    expect(locked.tagName).toBe('SPAN');
    expect(locked.textContent).toBe('1 🔒');
    expect(view.querySelector('[data-date="2026-10-02"]').textContent).toBe('2 🔒✓');
    expect(view.querySelector('[data-date="2026-10-06"]').dataset.inputId).toBe('ck_009101_1250_6');
    expect(view.querySelector('[data-date="2026-10-08"]').classList.contains('kq-today')).toBe(true);
  });

  it('shows an empty summary with saving disabled', () => {
    const view = build();
    expect(view.querySelector('.kq-empty').textContent).toBe('Aucun changement');
    expect(view.querySelector('.kq-unsaved')).toBeNull();
    expect(view.querySelector('.kq-save').disabled).toBe(true);
  });

  it('lists pending changes against the page-load snapshot', () => {
    const view = build((doc) => {
      box(doc, 6).checked = true;
      box(doc, 16).checked = false;
    });
    expect(labels(view)).toEqual(['+ mardi 6 oct.', '− vendredi 16 oct.']);
    expect([...view.querySelectorAll('.kq-undo')].map((e) => e.dataset.inputId))
      .toEqual(['ck_009101_1250_6', 'ck_009101_1250_16']);
    expect(view.querySelector('.kq-unsaved').textContent).toBe('Non enregistré');
    const save = view.querySelector('.kq-save');
    expect(save.disabled).toBe(false);
    expect(save.dataset.action).toBe('save');
    const added = view.querySelector('[data-date="2026-10-06"]');
    expect(added.classList.contains('kq-add')).toBe(true);
    expect(added.textContent).toBe('6 +');
    expect(view.querySelector('[data-date="2026-10-16"]').classList.contains('kq-del')).toBe(true);
  });

  it('keeps a change on a day that became locked, without undo', () => {
    const view = build((doc) => {
      box(doc, 6).checked = true;
      box(doc, 6).disabled = true;
    });
    expect(labels(view)).toEqual(['+ mardi 6 oct.']);
    expect(view.querySelector('.kq-undo')).toBeNull();
  });
});
