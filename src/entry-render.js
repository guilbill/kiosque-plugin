(function () {
  const KQ = (globalThis.KQ = globalThis.KQ || {});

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

  function activityRow(activity, open) {
    const row = el('div', 'kq-act');
    const name = el('span', 'kq-act-name', `${KQ.activityIcon(activity.name)} ${KQ.shortActivity(activity.name)}`.trim());
    name.title = activity.name;
    const pattern = el('span', 'kq-pattern');
    for (const wd of open) {
      pattern.append(el('span', `kq-pat ${activity.pattern[wd] ? 'kq-yes' : 'kq-no'}`, KQ.WEEKDAY[wd]));
    }
    // A content script's isolated world cannot make a `javascript:` href
    // navigate via `.click()`: the site's own href is rendered on a real
    // link instead, so the user's own click runs it.
    const edit = el('a', 'kq-edit-btn', 'Modifier');
    edit.href = activity.link;
    row.append(name, pattern, edit);
    return row;
  }

  function entryRender(members) {
    const kids = members.filter((m) => m.activities.length);
    // The weekly pattern has no "closed" marker: show the weekdays booked somewhere.
    const open = [0, 1, 2, 3, 4, 5, 6].filter((wd) =>
      kids.some((k) => k.activities.some((a) => a.pattern[wd])));

    const view = el('section', 'kq-view kq-entry');
    const header = el('div', 'kq-header');
    header.append(el('h2', 'kq-title', 'Modifier mes réservations'), button('kq-toggle', "Voir l'original"));

    const cards = el('div', 'kq-cards');
    for (const kid of kids) {
      const card = el('div', 'kq-card');
      const title = el('h3', 'kq-card-title');
      title.append(el('span', 'kq-card-name', KQ.displayName(kid.child)), ' ', el('small', 'kq-age', kid.age));
      card.append(title);
      for (const activity of kid.activities) card.append(activityRow(activity, open));
      cards.append(card);
    }

    view.append(header, cards);
    return view;
  }

  KQ.entryRender = entryRender;
})();
