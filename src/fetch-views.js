(function () {
  const KQ = (globalThis.KQ = globalThis.KQ || {});

  const SAVE_FLAGS = ['enreg_calendrier_v3', 'modif_calendrier_v3', 'edit_pdf'];
  const LOAD_WARNING = '[kiosque-plugin] could not load activity';
  const TIMEOUT = 15000;
  const norm = (text) => text.replace(/\s+/g, ' ').trim();

  function activityOptions(doc) {
    return [...doc.querySelectorAll('#service_calend_visu option')]
      .filter((o) => o.value)
      .map((o) => ({ value: o.value, label: norm(o.textContent) }));
  }

  // A save flag not "0" means a save is in flight or pending: never send anything then.
  function saveGuardOk(form) {
    return SAVE_FLAGS.every((name) => {
      const field = form.elements.namedItem(name);
      return !field || field.value === '0';
    });
  }

  function canFetch(doc) {
    const form = doc.getElementById('formulaire');
    return Boolean(form) && saveGuardOk(form);
  }

  // A read-only view request: the page's own form with another activity picked, as the
  // site's dropdown does, and optionally another month, as its month buttons do
  // (`CalendMois` writes `mois`/`year` then submits). Refused when a save flag is set,
  // so a save can never be sent.
  function viewRequest(doc, value, month) {
    if (!canFetch(doc)) return null;
    const form = doc.getElementById('formulaire');
    const body = new FormData(form);
    body.set('service_calend_visu', value);
    body.set('codenf_calend', '');
    if (month) {
      body.set('mois', String(month.month));
      body.set('year', String(month.year));
    }
    return { url: form.action, body };
  }

  // The landing page has no month or print buttons: opening an activity through the site's
  // own form (exactly what its dropdown does) reloads into the activity view, which has
  // them. Same save-flag guard: never triggered when a save is in flight or pending.
  function openActivity(doc, value) {
    const form = doc.getElementById('formulaire');
    if (!form || !saveGuardOk(form)) return false;
    form.elements.namedItem('service_calend_visu').value = value;
    form.elements.namedItem('codenf_calend').value = '';
    HTMLFormElement.prototype.submit.call(form);
    return true;
  }

  // The site serves ISO-8859-1: trust the header, then a <meta charset>, then windows-1252.
  function decodeHtml(buffer, contentType) {
    const sniffed = new TextDecoder('windows-1252').decode(buffer);
    const charset = /charset=["']?([\w-]+)/i.exec(contentType || '')?.[1]
      ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(sniffed)?.[1];
    if (!charset) return sniffed;
    try {
      return new TextDecoder(charset).decode(buffer);
    } catch {
      return sniffed;
    }
  }

  // POSTs a view request and parses the answer into a document. `signal` (optional)
  // aborts it, as does the timeout.
  async function fetchPage(request, fetch, signal) {
    if (!request || signal?.aborted) return null;
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort);
    const timer = setTimeout(abort, TIMEOUT);
    try {
      const response = await fetch(request.url, {
        method: 'POST',
        body: request.body,
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (!response.ok) return null;
      const html = decodeHtml(await response.arrayBuffer(), response.headers.get('content-type'));
      return new DOMParser().parseFromString(html, 'text/html');
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  async function fetchView(doc, value, fetch) {
    const page = await fetchPage(viewRequest(doc, value), fetch);
    return page && KQ.parse(page);
  }

  const monthKey = (m) => `${m.year}-${String(m.month).padStart(2, '0')}`;

  const sameMonth = (a, b) => a.year === b.year && a.month === b.month;

  // One activity for one month, checked against both. The month buttons only exist inside
  // the activity's range: they tell whether a previous / next month can be asked for.
  async function fetchMonth(doc, option, month, { fetch, signal } = {}) {
    const page = await fetchPage(viewRequest(doc, option.value, month), fetch, signal);
    const planning = page && KQ.parse(page);
    if (!planning || !sameMonth(planning.month, month)) return null;
    if (!planning.children.every((c) => norm(c.activity) === option.label)) return null;
    return {
      planning,
      hasPrev: Boolean(page.getElementById('btn_mois_precedent')),
      hasNext: Boolean(page.getElementById('btn_mois_suivant')),
    };
  }

  // The page's landing state carries the expected month in its own form, not in a calendar.
  function formMonth(doc) {
    const form = doc.getElementById('formulaire');
    if (!form) return null;
    const monthField = form.elements.namedItem('mois');
    const yearField = form.elements.namedItem('year');
    if (!monthField || !yearField) return null;
    const month = Number.parseInt(monthField.value, 10);
    const year = Number.parseInt(yearField.value, 10);
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) return null;
    return { year, month };
  }

  // One card per activity of the dropdown. The page's own activity is shown at once (unless
  // there is none, on the page's empty landing state: planning is then null and every
  // activity is fetched); the others are fetched once per page load (memory.views), and
  // onUpdate() re-renders when each one settles.
  function viewCards(doc, planning, memory, onUpdate, fetch) {
    const options = activityOptions(doc);
    if (options.length < 2) return null;
    const expectedMonth = planning ? planning.month : formMonth(doc);
    if (!expectedMonth) return null;
    // A household member page mixes activities: nothing on it can fill a card. The page's
    // own activity is the one selected in its own dropdown; the label check only confirms
    // it (a stale or mismatched snapshot must never be trusted).
    const rows = planning ? planning.children.map((c) => norm(c.activity)) : [];
    const selectedValue = doc.getElementById('service_calend_visu')?.value;
    const selectedOption = selectedValue && options.find((o) => o.value === selectedValue);
    const current = planning && selectedOption && rows.every((a) => a === selectedOption.label)
      ? selectedOption.value
      : null;
    const firstCall = !memory.views;
    if (firstCall) memory.views = {};
    // Always refreshed, even on a later call: a re-parsed page can never show a stale card.
    if (current) memory.views[current] = { state: 'ready', planning };
    if (firstCall) {
      for (const option of options) {
        if (option.value === current) continue;
        memory.views[option.value] = { state: 'loading' };
        fetchView(doc, option.value, fetch).then((fetched) => {
          const ok = fetched
            && fetched.children.every((c) => norm(c.activity) === option.label)
            && sameMonth(fetched.month, expectedMonth);
          if (!ok) console.warn(LOAD_WARNING, option.label);
          memory.views[option.value] = ok ? { state: 'ready', planning: fetched } : { state: 'error' };
          onUpdate();
        });
      }
    }
    return options.map((o) => ({ label: o.label, ...memory.views[o.value] }));
  }

  KQ.activityOptions = activityOptions;
  KQ.canFetch = canFetch;
  KQ.viewRequest = viewRequest;
  KQ.openActivity = openActivity;
  KQ.decodeHtml = decodeHtml;
  KQ.fetchView = fetchView;
  KQ.fetchMonth = fetchMonth;
  KQ.monthKey = monthKey;
  KQ.formMonth = formMonth;
  KQ.viewCards = viewCards;
})();
