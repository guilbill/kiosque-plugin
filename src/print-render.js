(function () {
  const KQ = (globalThis.KQ = globalThis.KQ || {});

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const dayMonth = (date) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

  const monthPage = (month, cards) => ({ title: `Réservations · ${KQ.monthLabel(month)}`, cards });

  function weekPage(monday, cards) {
    const sunday = KQ.addDays(monday, 6);
    return { title: `Semaine du ${dayMonth(monday)} au ${dayMonth(sunday)}/${sunday.slice(0, 4)}`, cards, week: true };
  }

  // Hidden on screen, alone on paper (style.css). One `.kq-sheet-page` per printed page.
  function printSheet(pages, { today }) {
    const sheet = el('div', 'kq-print-sheet');
    for (const page of pages) {
      const box = el('section', page.week ? 'kq-sheet-page kq-sheet-week' : 'kq-sheet-page');
      const list = el('div', 'kq-activity-cards');
      for (const card of page.cards) list.append(KQ.activityCard(card, today));
      box.append(el('h2', 'kq-title', page.title), list, KQ.legend());
      // A week mixes two months: no day of it is "outside the month".
      if (page.week) for (const t of box.querySelectorAll('.kq-out')) t.classList.remove('kq-out');
      sheet.append(box);
    }
    return sheet;
  }

  function printPages(doc, pages, { today }) {
    doc.querySelector('.kq-print-sheet')?.remove();
    const sheet = printSheet(pages, { today });
    const win = doc.defaultView;
    const cleanup = () => {
      sheet.remove();
      doc.documentElement.classList.remove('kq-sheet');
      win.removeEventListener('afterprint', cleanup);
    };
    doc.body.append(sheet);
    doc.documentElement.classList.add('kq-sheet');
    win.addEventListener('afterprint', cleanup);
    try {
      win.print();
    } catch (error) {
      cleanup();
      throw error;
    }
  }

  function choice(text, onClick, disabled = false) {
    const button = el('button', '', text);
    button.type = 'button';
    button.disabled = disabled;
    button.addEventListener('click', onClick);
    return button;
  }

  // A native dialog on `body`, outside the view: a re-render of the view never destroys
  // it. jsdom has no showModal/close, hence the fallbacks.
  function openPrintDialog(doc, source) {
    doc.querySelector('.kq-print-dialog')?.remove();
    const dialog = el('dialog', 'kq-print-dialog');
    const status = el('p', 'kq-print-status');
    const actions = el('div', 'kq-print-choices');
    let controller = null;
    const close = () => {
      controller?.abort();
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      dialog.remove();
    };
    // Escape closes a native modal dialog: treat it as "Annuler".
    dialog.addEventListener('close', close);

    const print = (pages) => {
      close();
      KQ.printPages(doc, pages, { today: source.today });
    };

    async function load(kind) {
      if (!KQ.canFetch(doc)) {
        status.textContent = 'Impression impossible pendant un enregistrement.';
        actions.replaceChildren(choice('Fermer', close));
        return;
      }
      controller = new AbortController();
      const progress = (count) => {
        status.textContent = kind === 'year' ? `Chargement de l'année… ${count} ${count > 1 ? 'pages chargées' : 'page chargée'}` : 'Chargement de la semaine…';
      };
      progress(0);
      actions.replaceChildren(choice('Annuler', close));
      const options = { ...source, signal: controller.signal, onProgress: progress };
      if (kind === 'week') {
        const week = await KQ.loadWeek(doc, options);
        if (week) print([KQ.weekPage(week.monday, week.cards)]);
      } else {
        const months = await KQ.loadYear(doc, options);
        if (months) print(months.map((m) => KQ.monthPage(m.month, m.cards)));
      }
    }

    const loading = source.cards.some((c) => c.state === 'loading');
    actions.append(
      choice('Cette semaine', () => load('week')),
      choice('Ce mois', () => print([KQ.monthPage(source.month, source.cards)]), loading),
      choice('Année scolaire', () => load('year')),
      choice('Fermer', close),
    );
    dialog.append(el('h2', 'kq-title', 'Imprimer'), status, actions);
    doc.body.append(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    return dialog;
  }

  KQ.monthPage = monthPage;
  KQ.weekPage = weekPage;
  KQ.printSheet = printSheet;
  KQ.printPages = printPages;
  KQ.openPrintDialog = openPrintDialog;
})();
