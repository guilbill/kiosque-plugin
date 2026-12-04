(function () {
  const KQ = (globalThis.KQ = globalThis.KQ || {});

  const MARK = { reserve: '✓', libre: '', fige_reserve: '🔒✓', fige: '🔒', ferme: '–' };
  const LABEL = {
    reserve: 'réservé',
    libre: 'libre',
    fige_reserve: 'réservé, non modifiable',
    fige: 'non modifiable',
    ferme: 'fermé',
  };
  const isBooked = (state) => state === 'reserve' || state === 'fige_reserve';
  const isClickable = (state) => state === 'reserve' || state === 'libre';

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(className, text) {
    const node = el('button', className, text);
    node.type = 'button';
    return node;
  }

  const longDate = (date) => new Date(`${date}T00:00:00Z`)
    .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });

  function inMonth(date, month) {
    const [year, m] = date.split('-').map(Number);
    return year === month.year && m === month.month;
  }

  // A change is a day whose booking differs from the page-load snapshot.
  function pendingChanges(planning, initial) {
    return planning.days
      .filter((d) => d.inputId && d.inputId in initial && initial[d.inputId] !== isBooked(d.state))
      .map((d) => ({ day: d, add: isBooked(d.state) }));
  }

  function tile(day, planning, { today, initial }) {
    if (!inMonth(day.date, planning.month)) return el('span', 'kq-tile kq-out');
    const booked = isBooked(day.state);
    const was = day.inputId && day.inputId in initial ? initial[day.inputId] : booked;
    const clickable = isClickable(day.state);
    const t = clickable ? button(`kq-tile kq-${day.state}`) : el('span', `kq-tile kq-${day.state}`);
    let mark = MARK[day.state];
    if (!was && booked) {
      t.classList.add('kq-add');
      mark = '+';
    }
    if (was && !booked) {
      t.classList.add('kq-del');
      mark = '✓';
    }
    if (clickable) t.dataset.inputId = day.inputId;
    if (day.date === today) t.classList.add('kq-today');
    t.dataset.date = day.date;
    t.title = `${longDate(day.date)} : ${LABEL[day.state]}`;
    t.textContent = `${Number(day.date.slice(8))} ${mark}`.trim();
    return t;
  }

  function calendar(planning, context) {
    const open = [0, 1, 2, 3, 4, 5, 6].filter((wd) =>
      planning.days.some((d) => d.weekday === wd && d.state !== 'ferme'));
    const cal = el('div', 'kq-cal');
    cal.style.gridTemplateColumns = `auto repeat(${open.length}, 1fr)`;
    cal.append(el('div'));
    for (const wd of open) cal.append(el('div', 'kq-cal-head', KQ.WEEKDAY[wd]));
    for (let i = 0; i < planning.days.length; i += 7) {
      const week = planning.days.slice(i, i + 7);
      const [, m, d] = week[0].date.split('-');
      cal.append(el('div', 'kq-cal-week', `${d}/${m}`));
      for (const day of week) if (open.includes(day.weekday)) cal.append(tile(day, planning, context));
    }
    return cal;
  }

  function recap(planning, initial) {
    const changes = pendingChanges(planning, initial);
    const box = el('aside', 'kq-recap');
    box.append(el('h3', 'kq-recap-title', 'À enregistrer'));
    if (!changes.length) {
      box.append(el('p', 'kq-empty', 'Aucun changement'));
    } else {
      const list = el('ul', 'kq-changes');
      for (const { day, add } of changes) {
        const item = el('li', `kq-change ${add ? 'kq-change-add' : 'kq-change-del'}`);
        item.append(el('span', 'kq-change-label', `${add ? '+' : '−'} ${longDate(day.date)}`));
        // A day the site locked meanwhile cannot be undone from here.
        if (isClickable(day.state)) {
          const undo = button('kq-undo', '✕');
          undo.title = 'Annuler ce changement';
          undo.dataset.inputId = day.inputId;
          item.append(undo);
        }
        list.append(item);
      }
      box.append(list, el('p', 'kq-unsaved', 'Non enregistré'));
    }
    const save = button('kq-save', 'Enregistrer');
    save.dataset.action = 'save';
    save.disabled = !changes.length;
    box.append(save);
    return box;
  }

  function editRender(planning, { today, initial }) {
    const view = el('section', 'kq-view kq-edit');
    const header = el('div', 'kq-header');
    const title = `${KQ.displayName(planning.child)} · ${KQ.shortActivity(planning.activity)} · ${KQ.monthLabel(planning.month)}`;
    header.append(el('h2', 'kq-title', title), button('kq-toggle', "Voir l'original"));
    const body = el('div', 'kq-edit-body');
    body.append(calendar(planning, { today, initial }), recap(planning, initial));
    view.append(header, body);
    return view;
  }

  KQ.editRender = editRender;
})();
