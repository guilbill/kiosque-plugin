(function () {
  const KQ = (globalThis.KQ = globalThis.KQ || {});

  const CALENDAR = '[id^="calendrier_inscription_"].calend_inscription';
  const MONTHS = {
    JANVIER: 1, FÉVRIER: 2, FEVRIER: 2, MARS: 3, AVRIL: 4, MAI: 5, JUIN: 6,
    JUILLET: 7, AOÛT: 8, AOUT: 8, SEPTEMBRE: 9, OCTOBRE: 10, NOVEMBRE: 11,
    DÉCEMBRE: 12, DECEMBRE: 12,
  };

  const isoDate = (d) => d.toISOString().slice(0, 10);

  // ", du 31 au 06/09/2026" only carries the full end date: Monday is 6 days before.
  function weekMonday(headerText) {
    const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(headerText);
    if (!m) return null;
    const date = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
    date.setUTCDate(date.getUTCDate() - 6);
    return date;
  }

  function parseMonth(text) {
    const m = /^\s*(\S+)\s+(\d{4})\s*$/.exec(text || '');
    const month = m && MONTHS[m[1].toUpperCase()];
    return month ? { year: +m[2], month } : null;
  }

  // The site's own legend tells states apart by icon. The calendusa_legende_<n>
  // classes also encode whether the day is still editable (_0 vs _1), so they vary.
  function dayState(dayEl) {
    if (dayEl.querySelector('.icone_jour_ferme')) return 'ferme';
    const data = dayEl.querySelector('.calendusa_day_data');
    if (data?.querySelector('.icone_valid')) return 'reserve';
    if (data?.querySelector('.icone_cancel')) return 'non_reserve';
    return null;
  }

  // The day number in the cell head and the jour_ hidden input must match the computed date.
  function dateMatches(dayEl, date) {
    const head = /(\d+)\s*$/.exec(dayEl.querySelector('.calendusa_day_head')?.textContent || '');
    if (!head || +head[1] !== date.getUTCDate()) return false;
    const input = dayEl.querySelector('input[id^="jour_"]');
    return !input || input.value === isoDate(date).replaceAll('-', '');
  }

  // Walks the 7-day weeks of a calendar block. readCell(dayEl) returns the day's own
  // fields (at least { state }) or null when the cell is not understood.
  function readDays(block, readCell) {
    const days = [];
    for (const week of block.querySelectorAll('.calend_bloc_semaine')) {
      const monday = weekMonday(week.querySelector('.calend_date_semaine')?.textContent || '');
      const dayEls = week.querySelectorAll('.calendusa_week_day');
      if (!monday || dayEls.length !== 7) return null;
      for (let i = 0; i < 7; i++) {
        const date = new Date(monday);
        date.setUTCDate(monday.getUTCDate() + i);
        const cell = readCell(dayEls[i]);
        if (!cell || !dateMatches(dayEls[i], date)) return null;
        days.push({ date: isoDate(date), weekday: i, ...cell });
      }
    }
    return days.length ? days : null;
  }

  function readViewCell(dayEl) {
    const state = dayState(dayEl);
    return state ? { state } : null;
  }

  function parseChild(block) {
    const name = block.querySelector('.calendusa_line_id_nom')?.textContent.trim();
    const activity = block.querySelector('.calendusa_line_id_lib')?.textContent.trim();
    if (!name || !activity) return null;
    const days = readDays(block, readViewCell);
    return days ? { name, activity, days } : null;
  }

  function parse(root) {
    const blocks = root.querySelectorAll(CALENDAR);
    if (!blocks.length) return null;
    const month = parseMonth(root.querySelector('.titre_calend')?.textContent);
    if (!month) return null;
    const children = [];
    for (const block of blocks) {
      const child = parseChild(block);
      if (!child) return null;
      children.push(child);
    }
    const dates = children[0].days.map((d) => d.date).join();
    if (children.some((c) => c.days.map((d) => d.date).join() !== dates)) return null;
    return {
      activity: children[0].activity,
      month,
      children,
    };
  }

  KQ.CALENDAR = CALENDAR;
  KQ.parse = parse;
  KQ.weekMonday = weekMonday;
  KQ.parseMonth = parseMonth;
  KQ.readDays = readDays;
})();
