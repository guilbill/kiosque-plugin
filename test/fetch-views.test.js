import { describe, it, expect, vi } from 'vitest';
import { fixtureDocument, membreDocument, emptyViewDocument, reservationsHtml, cantineHtml, fakeFetch, latin1, octobreHtml, withActivity, withoutButton, pagesFetch } from './helpers.js';
import '../src/parse.js';
import '../src/fetch-views.js';

const { KQ } = globalThis;
const SOIR = 'ACCUEIL SOIR TILLEUL 16H30-17H30 2026/2027';
const CANTINE = 'RESTAURATION SCOLAIRE TILLEULS 2026/2027';
const URL_ = 'https://villerslesnancy.kiosquefamille.fr/kiosque/moncompte/fr_fiche_famille.php';
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('activityOptions', () => {
  it('lists the activities of the dropdown', () => {
    expect(KQ.activityOptions(fixtureDocument())).toEqual([
      { value: '1250_1', label: SOIR },
      { value: '1275_1', label: CANTINE },
    ]);
  });
});

describe('viewRequest', () => {
  it("builds the site's own request with another activity", () => {
    const request = KQ.viewRequest(fixtureDocument(), '1275_1');
    expect(request.url).toBe(URL_);
    expect(request.body.get('service_calend_visu')).toBe('1275_1');
    expect(request.body.get('codenf_calend')).toBe('');
    expect(request.body.get('mois')).toBe('9');
    expect(request.body.get('year')).toBe('2026');
    expect(request.body.get('tr')).toBe('3013');
  });

  it.each(['enreg_calendrier_v3', 'modif_calendrier_v3', 'edit_pdf'])('refuses when %s is not 0', (name) => {
    const doc = fixtureDocument();
    doc.getElementById(name).value = '1';
    expect(KQ.viewRequest(doc, '1275_1')).toBeNull();
  });

  it('refuses without the form', () => {
    const doc = new DOMParser().parseFromString('<p>Accueil</p>', 'text/html');
    expect(KQ.viewRequest(doc, '1275_1')).toBeNull();
  });
});

describe('openActivity', () => {
  it("opens the activity through the site's own form", () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    const doc = emptyViewDocument();
    expect(KQ.openActivity(doc, '1275_1')).toBe(true);
    expect(doc.getElementById('service_calend_visu').value).toBe('1275_1');
    expect(doc.getElementById('codenf_calend').value).toBe('');
    expect(submit).toHaveBeenCalledTimes(1);
    submit.mockRestore();
  });

  it('refuses when a save flag is set, without submitting', () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    const doc = emptyViewDocument();
    doc.getElementById('enreg_calendrier_v3').value = '1';
    expect(KQ.openActivity(doc, '1275_1')).toBe(false);
    expect(submit).not.toHaveBeenCalled();
    submit.mockRestore();
  });

  it('refuses without the form', () => {
    const doc = new DOMParser().parseFromString('<p>Accueil</p>', 'text/html');
    expect(KQ.openActivity(doc, '1275_1')).toBe(false);
  });
});

describe('decodeHtml', () => {
  it('uses the charset of the header', () => {
    expect(KQ.decodeHtml(latin1('<p>Légende</p>').buffer, 'text/html; charset=ISO-8859-1')).toBe('<p>Légende</p>');
  });

  it('falls back to a meta charset', () => {
    const bytes = new TextEncoder().encode('<meta charset="utf-8"><p>Légende</p>');
    expect(KQ.decodeHtml(bytes.buffer, 'text/html')).toContain('Légende');
  });

  it('defaults to windows-1252', () => {
    expect(KQ.decodeHtml(latin1('<p>é</p>').buffer, null)).toBe('<p>é</p>');
  });
});

describe('fetchView', () => {
  it('posts the request and parses the answer', async () => {
    const fetch = fakeFetch(cantineHtml());
    const planning = await KQ.fetchView(fixtureDocument(), '1275_1', fetch);
    expect(planning.activity).toBe(CANTINE);
    expect(planning.children).toHaveLength(2);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(URL_);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(init.body.get('service_calend_visu')).toBe('1275_1');
    expect(init.signal).toBeDefined();
  });

  it('returns null on a failed or unknown answer', async () => {
    expect(await KQ.fetchView(fixtureDocument(), '1275_1', fakeFetch(cantineHtml(), { ok: false }))).toBeNull();
    expect(await KQ.fetchView(fixtureDocument(), '1275_1', vi.fn(async () => { throw new Error('offline'); }))).toBeNull();
    expect(await KQ.fetchView(fixtureDocument(), '1275_1', fakeFetch('<p>Accueil</p>'))).toBeNull();
  });

  it('never sends when a save flag is set', async () => {
    const doc = fixtureDocument();
    doc.getElementById('enreg_calendrier_v3').value = '1';
    const fetch = fakeFetch(cantineHtml());
    expect(await KQ.fetchView(doc, '1275_1', fetch)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('formMonth', () => {
  it("reads the month from the page's own form", () => {
    expect(KQ.formMonth(fixtureDocument())).toEqual({ year: 2026, month: 9 });
  });

  it('returns null without the form', () => {
    const doc = new DOMParser().parseFromString('<p>Accueil</p>', 'text/html');
    expect(KQ.formMonth(doc)).toBeNull();
  });
});

describe('viewCards on the empty landing state', () => {
  const byActivity = (bodies) => vi.fn(async (url, init) => {
    const html = bodies[init.body.get('service_calend_visu')];
    return {
      ok: true,
      headers: { get: (name) => (name.toLowerCase() === 'content-type' ? 'text/html; charset=ISO-8859-1' : null) },
      arrayBuffer: async () => latin1(html).buffer,
    };
  });

  it('fetches every activity and settles to ready', async () => {
    const page = emptyViewDocument();
    const memory = {};
    const onUpdate = vi.fn();
    const fetch = byActivity({ '1250_1': reservationsHtml(), '1275_1': cantineHtml() });
    const cards = KQ.viewCards(page, null, memory, onUpdate, fetch);
    expect(cards.map((c) => c.state)).toEqual(['loading', 'loading']);
    expect(fetch).toHaveBeenCalledTimes(2);
    await flush();
    await flush();
    const again = KQ.viewCards(page, null, memory, onUpdate, fetch);
    expect(again.map((c) => c.state)).toEqual(['ready', 'ready']);
  });
});

describe('viewCards', () => {
  it("shows the page's activity at once and fetches the other once", async () => {
    const page = fixtureDocument();
    const planning = KQ.parse(page);
    const memory = {};
    const onUpdate = vi.fn();
    const fetch = fakeFetch(cantineHtml());
    const cards = KQ.viewCards(page, planning, memory, onUpdate, fetch);
    expect(cards.map((c) => [c.label, c.state])).toEqual([[SOIR, 'ready'], [CANTINE, 'loading']]);
    expect(cards[0].planning).toBe(planning);
    await flush();
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const again = KQ.viewCards(page, planning, memory, onUpdate, fetch);
    expect(again[1].state).toBe('ready');
    expect(again[1].planning.activity).toBe(CANTINE);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects an answer for another month', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const page = fixtureDocument();
    const memory = {};
    const fetch = fakeFetch(cantineHtml().replaceAll('SEPTEMBRE 2026', 'OCTOBRE 2026'));
    KQ.viewCards(page, KQ.parse(page), memory, () => {}, fetch);
    await flush();
    expect(memory.views['1275_1'].state).toBe('error');
    expect(warn).toHaveBeenCalledWith('[kiosque-plugin] could not load activity', CANTINE);
  });

  it('rejects an answer for another activity', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const page = fixtureDocument();
    const memory = {};
    KQ.viewCards(page, KQ.parse(page), memory, () => {}, fakeFetch(reservationsHtml()));
    await flush();
    expect(memory.views['1275_1'].state).toBe('error');
  });

  it('fetches every activity on a household member page', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const page = membreDocument();
    const fetch = fakeFetch(cantineHtml());
    const cards = KQ.viewCards(page, KQ.parse(page), {}, () => {}, fetch);
    expect(cards.map((c) => c.state)).toEqual(['loading', 'loading']);
    expect(fetch.mock.calls.map(([, init]) => init.body.get('service_calend_visu'))).toEqual(['1250_1', '1275_1']);
    await flush(); // let both answers settle while console.warn is still mocked
  });

  it('stays off with a single activity', () => {
    const page = fixtureDocument();
    page.querySelector('#service_calend_visu option[value="1275_1"]').remove();
    expect(KQ.viewCards(page, KQ.parse(page), {}, () => {}, fakeFetch(cantineHtml()))).toBeNull();
  });

  it('picks the page own activity from the selected option, when it is the second one', () => {
    const page = new DOMParser().parseFromString(cantineHtml(), 'text/html');
    const select = page.getElementById('service_calend_visu');
    select.querySelector('option[value="1250_1"]').removeAttribute('selected');
    select.querySelector('option[value="1275_1"]').setAttribute('selected', '');
    select.value = '1275_1';
    const planning = KQ.parse(page);
    const memory = {};
    const fetch = fakeFetch(reservationsHtml());
    const cards = KQ.viewCards(page, planning, memory, () => {}, fetch);
    expect(cards.map((c) => [c.label, c.state])).toEqual([[SOIR, 'loading'], [CANTINE, 'ready']]);
    expect(cards[1].planning).toBe(planning);
    expect(fetch.mock.calls[0][1].body.get('service_calend_visu')).toBe('1250_1');
  });

  it('does not confirm the page activity when the selected option disagrees with the displayed rows', () => {
    // The select's real selection is the canteen, but the rows shown are the evening care
    // ones (e.g. a stale snapshot): the label alone must not be enough to trust it.
    const page = fixtureDocument();
    const select = page.getElementById('service_calend_visu');
    select.querySelector('option[value="1250_1"]').removeAttribute('selected');
    select.querySelector('option[value="1275_1"]').setAttribute('selected', '');
    const planning = KQ.parse(page);
    const memory = {};
    const fetch = fakeFetch(cantineHtml());
    const cards = KQ.viewCards(page, planning, memory, () => {}, fetch);
    expect(cards.map((c) => c.state)).toEqual(['loading', 'loading']);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("refreshes the page's own card on every call, not only the first", () => {
    const page = fixtureDocument();
    const memory = {};
    const fetch = fakeFetch(cantineHtml());
    const first = KQ.parse(page);
    KQ.viewCards(page, first, memory, () => {}, fetch);
    const second = KQ.parse(page);
    const cards = KQ.viewCards(page, second, memory, () => {}, fetch);
    expect(cards[0].planning).toBe(second);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('viewRequest with a month', () => {
  it('asks for that month', () => {
    const request = KQ.viewRequest(fixtureDocument(), '1275_1', { year: 2026, month: 10 });
    expect(request.body.get('mois')).toBe('10');
    expect(request.body.get('year')).toBe('2026');
    expect(request.body.get('service_calend_visu')).toBe('1275_1');
  });

  it('still refuses when a save flag is set', () => {
    const doc = fixtureDocument();
    doc.getElementById('modif_calendrier_v3').value = '1';
    expect(KQ.viewRequest(doc, '1275_1', { year: 2026, month: 10 })).toBeNull();
    expect(KQ.canFetch(doc)).toBe(false);
    expect(KQ.canFetch(fixtureDocument())).toBe(true);
  });
});

describe('fetchMonth', () => {
  const SOIR_OPTION = { value: '1250_1', label: SOIR };
  const CANTINE_OPTION = { value: '1275_1', label: CANTINE };
  const OCTOBER = { year: 2026, month: 10 };

  it('parses the month and reads the month buttons', async () => {
    const fetch = pagesFetch({ '1250_1|10': octobreHtml() });
    const result = await KQ.fetchMonth(fixtureDocument(), SOIR_OPTION, OCTOBER, { fetch });
    expect(result.planning.month).toEqual(OCTOBER);
    expect(result.hasPrev).toBe(true);
    expect(result.hasNext).toBe(true);
    const ended = await KQ.fetchMonth(fixtureDocument(), SOIR_OPTION, OCTOBER, {
      fetch: pagesFetch({ '1250_1|10': withoutButton(octobreHtml(), 'btn_mois_suivant') }),
    });
    expect(ended.hasNext).toBe(false);
  });

  it('rejects another month or another activity', async () => {
    const wrongMonth = pagesFetch({ '1250_1|10': reservationsHtml() });
    expect(await KQ.fetchMonth(fixtureDocument(), SOIR_OPTION, OCTOBER, { fetch: wrongMonth })).toBeNull();
    const wrongActivity = pagesFetch({ '1275_1|10': octobreHtml() });
    expect(await KQ.fetchMonth(fixtureDocument(), CANTINE_OPTION, OCTOBER, { fetch: wrongActivity })).toBeNull();
    const renamed = pagesFetch({ '1275_1|10': withActivity(octobreHtml(), CANTINE) });
    expect((await KQ.fetchMonth(fixtureDocument(), CANTINE_OPTION, OCTOBER, { fetch: renamed })).planning.activity).toBe(CANTINE);
  });

  it('sends nothing when aborted or guarded', async () => {
    const fetch = pagesFetch({ '1250_1|10': octobreHtml() });
    const controller = new AbortController();
    controller.abort();
    expect(await KQ.fetchMonth(fixtureDocument(), SOIR_OPTION, OCTOBER, { fetch, signal: controller.signal })).toBeNull();
    const doc = fixtureDocument();
    doc.getElementById('edit_pdf').value = '1';
    expect(await KQ.fetchMonth(doc, SOIR_OPTION, OCTOBER, { fetch })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('returns null on an HTTP error', async () => {
    expect(await KQ.fetchMonth(fixtureDocument(), SOIR_OPTION, OCTOBER, { fetch: pagesFetch({}) })).toBeNull();
  });
});

describe('monthKey', () => {
  it('pads the month', () => {
    expect(KQ.monthKey({ year: 2026, month: 9 })).toBe('2026-09');
  });
});
