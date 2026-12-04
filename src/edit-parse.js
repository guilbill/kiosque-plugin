(function () {
  const KQ = (globalThis.KQ = globalThis.KQ || {});

  // Day checkboxes only: the week and month ones (ck_week_…, ck_month_…) sit outside the day cells.
  const DAY_BOX = 'input[type="checkbox"][id^="ck_"]';

  const isBooked = (state) => state === 'reserve' || state === 'fige_reserve';

  // A cell without checkbox is a closed day when it holds nothing but hidden inputs and blanks.
  function isBlank(data) {
    const clone = data.cloneNode(true);
    for (const hidden of clone.querySelectorAll('input[type="hidden"]')) hidden.remove();
    return clone.children.length === 0 && clone.textContent.trim() === '';
  }

  function readEditCell(dayEl) {
    const data = dayEl.querySelector('.calendusa_day_data');
    if (!data) return null;
    const box = data.querySelector(DAY_BOX);
    if (box) {
      const state = box.disabled
        ? (box.checked ? 'fige_reserve' : 'fige')
        : (box.checked ? 'reserve' : 'libre');
      return { state, inputId: box.id };
    }
    if (data.querySelector('.icone_jour_ferme') || isBlank(data)) return { state: 'ferme' };
    return null;
  }

  function isEditPage(root) {
    return Boolean(root.querySelector(`${KQ.CALENDAR} .calendusa_day_data ${DAY_BOX}`));
  }

  function editParse(root) {
    const blocks = root.querySelectorAll(KQ.CALENDAR);
    if (blocks.length !== 1) return null;
    const child = blocks[0].querySelector('.calendusa_line_id_nom')?.textContent.trim();
    const activity = blocks[0].querySelector('.calendusa_line_id_lib')?.textContent.trim();
    const month = KQ.parseMonth(root.querySelector('.titre_calend')?.textContent);
    if (!child || !activity || !month) return null;
    const days = KQ.readDays(blocks[0], readEditCell);
    return days ? { child, activity, month, days } : null;
  }

  // inputId -> booked, as the page loaded: the summary compares against it.
  function editSnapshot(planning) {
    return Object.fromEntries(
      planning.days.filter((d) => d.inputId).map((d) => [d.inputId, isBooked(d.state)]),
    );
  }

  KQ.isEditPage = isEditPage;
  KQ.editParse = editParse;
  KQ.editSnapshot = editSnapshot;
})();
