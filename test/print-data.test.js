import { describe, it, expect, vi } from 'vitest';
import { fixtureDocument, octobreDocument, cantineHtml, octobreHtml, withActivity, withoutButton, pagesFetch } from './helpers.js';
import '../src/parse.js';
import '../src/fetch-views.js';
import '../src/print-data.js';

const { KQ } = globalThis;

describe('activeWeek', () => {
  it.each([
    ['2026-09-24', '2026-09-21'], // Thursday
    ['2026-09-28', '2026-09-28'], // Monday
    ['2026-09-26', '2026-09-28'], // Saturday: the next week
    ['2026-09-27', '2026-09-28'], // Sunday: the next week
    ['2026-12-31', '2026-12-28'], // across a year end
  ])('%s gives %s', (today, monday) => {
    expect(KQ.activeWeek(today)).toBe(monday);
  });
});

describe('monthsOfWeek', () => {
  it('gives one month inside a month and two across', () => {
    expect(KQ.monthsOfWeek('2026-09-21')).toEqual([{ year: 2026, month: 9 }]);
    expect(KQ.monthsOfWeek('2026-09-28')).toEqual([{ year: 2026, month: 9 }, { year: 2026, month: 10 }]);
    expect(KQ.monthsOfWeek('2026-12-28')).toEqual([{ year: 2026, month: 12 }, { year: 2027, month: 1 }]);
  });
});

describe('weekPlanning', () => {
  const september = () => KQ.parse(fixtureDocument());
  const october = () => KQ.parse(octobreDocument());

  it('keeps the 7 days of a week inside one month', () => {
    const week = KQ.weekPlanning('2026-09-21', [september()]);
    expect(week.children.map((c) => c.name)).toEqual(september().children.map((c) => c.name));
    expect(week.children[0].days.map((d) => d.date)).toEqual([
      '2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27',
    ]);
    expect(week.month).toEqual({ year: 2026, month: 9 });
  });

  it('takes each day from its own month across two months', () => {
    const week = KQ.weekPlanning('2026-09-28', [september(), october()]);
    const states = Object.fromEntries(week.children[0].days.map((d) => [d.date, d.state]));
    expect(states['2026-09-28']).toBe('reserve');
    expect(states['2026-09-29']).toBe('non_reserve');
    expect(states['2026-10-01']).toBe('non_reserve'); // `ferme` placeholder in September
    expect(states['2026-10-02']).toBe('reserve');
  });

  it('returns null when a needed month is missing', () => {
    expect(KQ.weekPlanning('2026-09-28', [september()])).toBeNull();
  });
});

const SOIR = 'ACCUEIL SOIR TILLEUL 16H30-17H30 2026/2027';
const CANTINE = 'RESTAURATION SCOLAIRE TILLEULS 2026/2027';
const SEPTEMBER = { year: 2026, month: 9 };
const lastOctober = () => withoutButton(octobreHtml(), 'btn_mois_suivant');
const septemberCards = () => [
  { value: '1250_1', label: SOIR, state: 'ready', planning: KQ.parse(fixtureDocument()) },
  { value: '1275_1', label: CANTINE, state: 'ready', planning: KQ.parse(new DOMParser().parseFromString(cantineHtml(), 'text/html')) },
];

describe('loadYear', () => {
  const octoberPages = () => ({
    '1250_1|10': lastOctober(),
    '1275_1|10': withActivity(lastOctober(), CANTINE),
  });

  it('walks the range of each activity, one page per month', async () => {
    const fetch = pagesFetch(octoberPages());
    const onProgress = vi.fn();
    const memory = {};
    const months = await KQ.loadYear(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory, fetch, onProgress });
    expect(months.map((m) => m.month)).toEqual([SEPTEMBER, { year: 2026, month: 10 }]);
    for (const m of months) {
      expect(m.cards.map((c) => [c.label, c.state])).toEqual([[SOIR, 'ready'], [CANTINE, 'ready']]);
    }
    expect(fetch).toHaveBeenCalledTimes(2); // September is known, it has no previous month
    expect(onProgress.mock.calls.map((c) => c[0])).toEqual([1, 2]);
    await KQ.loadYear(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory, fetch });
    expect(fetch).toHaveBeenCalledTimes(2); // cached
  });

  it('sends one request at a time', async () => {
    let inFlight = 0;
    let most = 0;
    const serve = pagesFetch(octoberPages());
    const fetch = vi.fn(async (...args) => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight -= 1;
      return serve(...args);
    });
    await KQ.loadYear(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory: {}, fetch });
    expect(most).toBe(1);
  });

  it('keeps a failed month as an error card', async () => {
    const fetch = pagesFetch({ '1250_1|10': lastOctober() });
    const months = await KQ.loadYear(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory: {}, fetch });
    expect(months[1].cards.map((c) => [c.label, c.state])).toEqual([[SOIR, 'ready'], [CANTINE, 'error']]);
  });

  it('does not cache a failed month: the next run sends it again', async () => {
    const memory = {};
    const failing = pagesFetch({ '1250_1|10': lastOctober() });
    const first = await KQ.loadYear(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory, fetch: failing });
    expect(first[1].cards[1].state).toBe('error');
    expect(Object.keys(memory.months).filter((k) => k.startsWith('1275_1|') && k.endsWith('2026-10'))).toEqual([]);
    const second = await KQ.loadYear(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory, fetch: pagesFetch(octoberPages()) });
    expect(second[1].cards.map((c) => [c.label, c.state])).toEqual([[SOIR, 'ready'], [CANTINE, 'ready']]);
  });

  it('retries a failed month once within the run', async () => {
    const serve = pagesFetch(octoberPages());
    let failures = 1;
    const fetch = vi.fn(async (url, init) => {
      if (init.body.get('service_calend_visu') === '1275_1' && failures-- > 0) throw new Error('timeout');
      return serve(url, init);
    });
    const onProgress = vi.fn();
    const months = await KQ.loadYear(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory: {}, fetch, onProgress });
    expect(months[1].cards.map((c) => [c.label, c.state])).toEqual([[SOIR, 'ready'], [CANTINE, 'ready']]);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(onProgress.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('stops after 14 months of one activity', async () => {
    const fetch = vi.fn(async () => ({ ok: false, headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) }));
    const cards = septemberCards().slice(0, 1);
    const endless = vi.spyOn(KQ, 'fetchMonth').mockImplementation(async (doc, option, month) => ({
      planning: { ...cards[0].planning, month }, hasPrev: false, hasNext: true,
    }));
    const months = await KQ.loadYear(fixtureDocument(), { cards, month: SEPTEMBER, memory: {}, fetch });
    expect(months).toHaveLength(14);
    expect(endless).toHaveBeenCalledTimes(13);
  });

  it('returns null when aborted, without caching the aborted month', async () => {
    const controller = new AbortController();
    const memory = {};
    const fetch = vi.fn(async () => { controller.abort(); throw new Error('aborted'); });
    expect(await KQ.loadYear(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory, fetch, signal: controller.signal })).toBeNull();
    expect(Object.keys(memory.months).filter((k) => k.endsWith('2026-10'))).toEqual([]);
  });
});

describe('loadWeek', () => {
  it('overwrites a stale cached displayed month with the current card', async () => {
    const stale = KQ.parse(fixtureDocument());
    stale.children[0].days.find((d) => d.date === '2026-09-24').state = 'ferme';
    const memory = { months: { '1250_1|2026-09': { planning: stale, hasPrev: false, hasNext: true } } };
    const week = await KQ.loadWeek(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory, fetch: pagesFetch({}), today: '2026-09-24' });
    const fresh = septemberCards()[0].planning.children[0].days.find((d) => d.date === '2026-09-24').state;
    const got = week.cards[0].planning.children[0].days.find((d) => d.date === '2026-09-24').state;
    expect(fresh).not.toBe('ferme');
    expect(got).toBe(fresh);
  });

  it('uses the displayed month when the week is inside it', async () => {
    const fetch = pagesFetch({});
    const week = await KQ.loadWeek(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory: {}, fetch, today: '2026-09-24' });
    expect(week.monday).toBe('2026-09-21');
    expect(week.cards.map((c) => c.state)).toEqual(['ready', 'ready']);
    expect(week.cards[0].planning.children[0].days).toHaveLength(7);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('fetches the other month of a straddling week', async () => {
    const fetch = pagesFetch({ '1250_1|10': octobreHtml(), '1275_1|10': withActivity(octobreHtml(), CANTINE) });
    const week = await KQ.loadWeek(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory: {}, fetch, today: '2026-09-30' });
    expect(week.monday).toBe('2026-09-28');
    expect(fetch).toHaveBeenCalledTimes(2);
    const day = week.cards[0].planning.children[0].days.find((d) => d.date === '2026-10-01');
    expect(day.state).toBe('non_reserve');
  });

  it('fetches today\'s month when another month is displayed', async () => {
    const fetch = pagesFetch({ '1250_1|10': octobreHtml(), '1275_1|10': withActivity(octobreHtml(), CANTINE) });
    const week = await KQ.loadWeek(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory: {}, fetch, today: '2026-10-07' });
    expect(week.monday).toBe('2026-10-05');
    expect(week.cards.map((c) => c.state)).toEqual(['ready', 'ready']);
    expect(fetch.mock.calls.map(([, init]) => init.body.get('mois'))).toEqual(['10', '10']);
  });

  it('gives an error card when a month cannot load', async () => {
    const week = await KQ.loadWeek(fixtureDocument(), { cards: septemberCards(), month: SEPTEMBER, memory: {}, fetch: pagesFetch({}), today: '2026-09-30' });
    expect(week.cards.map((c) => c.state)).toEqual(['error', 'error']);
  });
});
