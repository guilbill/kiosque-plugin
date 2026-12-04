(function () {
  const KQ = (globalThis.KQ = globalThis.KQ || {});

  const utc = (date) => new Date(`${date}T00:00:00Z`);
  const iso = (d) => d.toISOString().slice(0, 10);

  function addDays(date, n) {
    const d = utc(date);
    d.setUTCDate(d.getUTCDate() + n);
    return iso(d);
  }

  const monthOf = (date) => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) });

  // The week containing today; on Saturday and Sunday that week is over: the next one.
  function activeWeek(today) {
    const weekday = (utc(today).getUTCDay() + 6) % 7;
    return addDays(today, weekday >= 5 ? 7 - weekday : -weekday);
  }

  function monthsOfWeek(monday) {
    const first = monthOf(monday);
    const last = monthOf(addDays(monday, 6));
    return KQ.monthKey(first) === KQ.monthKey(last) ? [first] : [first, last];
  }

  // A month grid pads its first and last weeks with `ferme` placeholders: each day of the
  // week must come from the planning of its own month.
  function weekPlanning(monday, plannings) {
    const byMonth = new Map(plannings.map((p) => [KQ.monthKey(p.month), p]));
    const dates = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
    const sources = dates.map((date) => byMonth.get(KQ.monthKey(monthOf(date))));
    if (sources.some((p) => !p)) return null;
    const children = [];
    for (const child of sources[0].children) {
      const days = dates.map((date, i) => sources[i].children
        .find((c) => c.name === child.name)?.days.find((d) => d.date === date));
      if (days.some((d) => !d)) return null;
      children.push({ name: child.name, activity: child.activity, days });
    }
    return { activity: sources[0].activity, month: monthOf(monday), children };
  }

  const MAX_MONTHS = 14;

  function shiftMonth({ year, month }, n) {
    const i = year * 12 + (month - 1) + n;
    return { year: Math.floor(i / 12), month: (i % 12) + 1 };
  }

  // Cards of the displayed page fill the cache for free. Their month buttons are the
  // page's own, which only exist when a calendar is shown: on the empty landing state
  // nothing is seeded and the displayed month is fetched like any other.
  function seed(doc, { cards, month, memory }) {
    memory.months ??= {};
    if (!doc.querySelector(KQ.CALENDAR)) return;
    const hasPrev = Boolean(doc.getElementById('btn_mois_precedent'));
    const hasNext = Boolean(doc.getElementById('btn_mois_suivant'));
    for (const card of cards) {
      const key = `${card.value}|${KQ.monthKey(month)}`;
      if (card.state === 'ready') {
        memory.months[key] = { planning: card.planning, hasPrev, hasNext };
      }
    }
  }

  // One activity for one month, from the cache or from the site. Null when aborted: an
  // aborted request is never cached, so a later retry sends it again. A failure is never
  // cached either: it only lives in the run's counter, so the next run asks again.
  // `retries` extra attempts are made after a failure.
  async function loadMonth(doc, card, month, source, counter, retries = 0) {
    const key = `${card.value}|${KQ.monthKey(month)}`;
    if (key in source.memory.months) return source.memory.months[key];
    if (counter.failed.has(key)) return counter.failed.get(key);
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      const result = await KQ.fetchMonth(doc, card, month, source);
      if (source.signal?.aborted) return null;
      counter.count += 1;
      source.onProgress?.(counter.count);
      if (result) {
        source.memory.months[key] = result;
        return result;
      }
    }
    const failure = { error: true };
    counter.failed.set(key, failure);
    return failure;
  }

  const toCard = (label, entry) => (entry.error ? { label, state: 'error' } : { label, state: 'ready', planning: entry.planning });

  async function loadWeek(doc, source) {
    seed(doc, source);
    const monday = activeWeek(source.today);
    const counter = { count: 0, failed: new Map() };
    const cards = [];
    for (const card of source.cards) {
      const entries = [];
      for (const month of monthsOfWeek(monday)) {
        const entry = await loadMonth(doc, card, month, source, counter);
        if (!entry) return null;
        entries.push(entry);
      }
      const planning = entries.every((e) => !e.error) && weekPlanning(monday, entries.map((e) => e.planning));
      cards.push(planning ? { label: card.label, state: 'ready', planning } : { label: card.label, state: 'error' });
    }
    return { monday, cards };
  }

  // Walks each activity's range from the displayed month: back while the site offers a
  // previous month, then forward while it offers a next one. Strictly one request at a
  // time. An activity has no card on a month outside its range.
  async function loadYear(doc, source) {
    seed(doc, source);
    const counter = { count: 0, failed: new Map() };
    const found = new Map(); // monthKey -> { month, entries: Map(value -> entry) }
    const keep = (card, month, entry) => {
      const key = KQ.monthKey(month);
      if (!found.has(key)) found.set(key, { month, entries: new Map() });
      found.get(key).entries.set(card.value, entry);
    };
    for (const card of source.cards) {
      const start = await loadMonth(doc, card, source.month, source, counter, 1);
      if (!start) return null;
      keep(card, source.month, start);
      let budget = MAX_MONTHS - 1;
      for (const step of [-1, 1]) {
        let entry = start;
        let month = source.month;
        while (budget > 0 && !entry.error && (step < 0 ? entry.hasPrev : entry.hasNext)) {
          month = shiftMonth(month, step);
          entry = await loadMonth(doc, card, month, source, counter, 1);
          if (!entry) return null;
          budget -= 1;
          keep(card, month, entry);
        }
      }
    }
    return [...found.keys()].sort().map((key) => {
      const { month, entries } = found.get(key);
      const cards = source.cards
        .filter((card) => entries.has(card.value))
        .map((card) => toCard(card.label, entries.get(card.value)));
      return { month, cards };
    });
  }

  KQ.addDays = addDays;
  KQ.monthOf = monthOf;
  KQ.activeWeek = activeWeek;
  KQ.monthsOfWeek = monthsOfWeek;
  KQ.weekPlanning = weekPlanning;
  KQ.loadWeek = loadWeek;
  KQ.loadYear = loadYear;
})();
