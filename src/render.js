(function () {
  const KQ = (globalThis.KQ = globalThis.KQ || {});

  const SYMBOL = { reserve: '✓', non_reserve: '✗', ferme: '–' };
  const LABEL = { reserve: 'réservé', non_reserve: 'non réservé', ferme: 'fermé' };
  const WEEKDAY = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];
  const MONTH = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
    'août', 'septembre', 'octobre', 'novembre', 'décembre'];

  const monthLabel = (month) => `${MONTH[month.month - 1]} ${month.year}`;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function displayName(name) {
    const words = name.split(/\s+/);
    const first = words.findIndex((w) => w !== w.toUpperCase());
    return first > 0 ? words.slice(first).join(' ') : name;
  }

  // The trailing "2026/2027" is the school year, the same on every row.
  function shortActivity(activity) {
    const text = activity.replace(/\s*\d{4}\s*[/-]\s*\d{4}\s*$/, '').trim().toLowerCase();
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  const allSame = (values) => values.every((v) => v === values[0]);

  // The site shows either one activity for several children (activity picked in its
  // dropdown) or several activities for one child (household member picked).
  function labels(planning) {
    const month = monthLabel(planning.month);
    const rows = planning.children;
    if (allSame(rows.map((c) => c.activity))) {
      return { title: `${rows[0].activity} · ${month}`, row: (c) => [displayName(c.name)] };
    }
    if (allSame(rows.map((c) => c.name))) {
      return { title: `${displayName(rows[0].name)} · ${month}`, row: (c) => [shortActivity(c.activity), c.activity] };
    }
    return { title: month, row: (c) => [`${displayName(c.name)} · ${shortActivity(c.activity)}`, c.activity] };
  }

  function openWeekdays(planning) {
    return [0, 1, 2, 3, 4, 5, 6].filter((wd) =>
      planning.children.some((c) => c.days.some((d) => d.weekday === wd && d.state !== 'ferme')));
  }

  function weeks(days) {
    const out = [];
    for (let i = 0; i < days.length; i += 7) out.push(days.slice(i, i + 7));
    return out;
  }

  function tile(day, planning, today) {
    const [year, month, dd] = day.date.split('-').map(Number);
    const t = el('span', `kq-day kq-${day.state}`);
    if (year !== planning.month.year || month !== planning.month.month) t.classList.add('kq-out');
    if (day.date === today) t.classList.add('kq-today');
    t.dataset.date = day.date;
    t.dataset.weekday = String(day.weekday);
    t.title = `${WEEKDAY[day.weekday]} ${String(dd).padStart(2, '0')}/${String(month).padStart(2, '0')} : ${LABEL[day.state]}`;
    t.textContent = SYMBOL[day.state];
    return t;
  }

  function legend() {
    const box = el('div', 'kq-legend');
    for (const state of ['reserve', 'non_reserve', 'ferme']) {
      box.append(el('span', `kq-${state}`, `${SYMBOL[state]} ${LABEL[state]}`));
    }
    return box;
  }

  function header(title, print) {
    const box = el('div', 'kq-header');
    const toggle = el('button', 'kq-toggle', "Voir l'original");
    toggle.type = 'button';
    box.append(el('h2', 'kq-title', title));
    if (print) box.append(print);
    box.append(toggle);
    return box;
  }

  // Opens the print dialog (print-render.js), wired by main.js.
  function printButton(ready) {
    const button = el('button', 'kq-print-btn', 'Imprimer');
    button.type = 'button';
    button.disabled = !ready;
    return button;
  }

  function grid(planning, today) {
    const open = openWeekdays(planning);
    const weekCount = planning.children[0].days.length / 7;
    const { row } = labels(planning);
    const box = el('div', 'kq-grid');
    box.style.gridTemplateColumns = `auto repeat(${weekCount}, 1fr)`;
    // Every row shares the same days: the header carries each column's date once.
    box.append(el('div'));
    for (const week of weeks(planning.children[0].days)) {
      const head = el('div', 'kq-weekdays');
      for (const day of week) {
        if (!open.includes(day.weekday)) continue;
        const [year, month, dd] = day.date.split('-').map(Number);
        const wd = el('span', 'kq-wd');
        if (year !== planning.month.year || month !== planning.month.month) wd.classList.add('kq-out');
        if (day.date === today) wd.classList.add('kq-today-head');
        wd.append(el('span', 'kq-wd-name', WEEKDAY[day.weekday]), el('span', 'kq-wd-date', String(dd)));
        head.append(wd);
      }
      box.append(head);
    }
    for (const child of planning.children) {
      const [text, hover] = row(child);
      const label = el('div', 'kq-kid', text);
      if (hover) label.title = hover;
      box.append(label);
      for (const week of weeks(child.days)) {
        const cell = el('div', 'kq-week');
        for (const day of week) if (open.includes(day.weekday)) cell.append(tile(day, planning, today));
        box.append(cell);
      }
    }
    return box;
  }

  function render(planning, { today }) {
    const view = el('section', 'kq-view');
    view.append(header(labels(planning).title), grid(planning, today), legend());
    return view;
  }

  function activityIcon(name) {
    if (/\bSOIR\b/i.test(name)) return '🌙';
    if (/RESTAURATION|CANTINE/i.test(name)) return '🍽';
    return '';
  }

  function activityCard(card, today) {
    const box = el('div', 'kq-activity-card');
    box.append(el('h3', 'kq-activity-title', `${activityIcon(card.label)} ${shortActivity(card.label)}`.trim()));
    if (card.state === 'ready') box.append(grid(card.planning, today));
    else if (card.state === 'loading') box.append(el('p', 'kq-loading', 'Chargement…'));
    else box.append(el('p', 'kq-error', 'Impossible de charger cette activité.'));
    return box;
  }

  // One card per activity of the month; a card waits for its page or shows its failure.
  function renderAll(cards, { today, month }) {
    const view = el('section', 'kq-view kq-all');
    const list = el('div', 'kq-activity-cards');
    for (const card of cards) list.append(activityCard(card, today));
    const print = printButton(cards.every((c) => c.state !== 'loading'));
    view.append(header(`Réservations · ${monthLabel(month)}`, print), list, legend());
    return view;
  }

  KQ.displayName = displayName;
  KQ.shortActivity = shortActivity;
  KQ.render = render;
  KQ.WEEKDAY = WEEKDAY;
  KQ.monthLabel = monthLabel;
  KQ.activityIcon = activityIcon;
  KQ.renderAll = renderAll;
  KQ.grid = grid;
  KQ.legend = legend;
  KQ.activityCard = activityCard;
})();
