(function () {
  const KQ = (globalThis.KQ = globalThis.KQ || {});

  const MODE_KEY = 'kq-view-mode';
  const OPEN_KEY = 'kq-opened';
  const OPEN_TTL = 30000;
  const WARNING = '[kiosque-plugin] unknown calendar markup';
  const ENTRY_WARNING = '[kiosque-plugin] unknown entry markup';
  const MISSING = '[kiosque-plugin] missing site element';
  const SAVE_BUTTON = 'button[onclick^="LanceEnregCalend"]';
  const pad = (n) => String(n).padStart(2, '0');

  function localToday() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function readMode(storage) {
    try {
      return storage.getItem(MODE_KEY) === 'original' ? 'original' : 'compact';
    } catch {
      return 'compact';
    }
  }

  function writeMode(storage, mode) {
    try {
      storage.setItem(MODE_KEY, mode);
    } catch {
      // The toggle still works for this page.
    }
  }

  function safeStorage() {
    try {
      return globalThis.localStorage;
    } catch {
      return null;
    }
  }

  function safeSession() {
    try {
      return globalThis.sessionStorage;
    } catch {
      return null;
    }
  }

  // The empty landing page has no way to tell "the site answered our submit with the same
  // empty page again" from "this is the very first visit": only this marker can. Any
  // storage failure (missing, blocked, throwing) must never allow opening, or a resubmit
  // loop becomes possible again: it is treated exactly like "recently opened".
  function recentlyOpened(session, clock = Date.now) {
    if (!session) return true;
    try {
      const raw = session.getItem(OPEN_KEY);
      if (!raw) return false;
      const at = Number.parseInt(raw, 10);
      return Number.isFinite(at) && clock() - at < OPEN_TTL;
    } catch {
      return true;
    }
  }

  function markOpened(session, clock = Date.now) {
    if (!session) return;
    try {
      session.setItem(OPEN_KEY, String(clock()));
    } catch {
      // Nothing else to do: the next render still falls back to fetching if this failed.
    }
  }

  function clearOpened(session) {
    if (!session) return;
    try {
      session.removeItem(OPEN_KEY);
    } catch {
      // Best effort: a page with a calendar renders fine either way.
    }
  }

  function viewOriginals(doc) {
    const legend = [...doc.querySelectorAll('.calend_inscription:not([id])')]
      .filter((e) => e.querySelector('.icone_clean'));
    return [...doc.querySelectorAll(KQ.CALENDAR), ...legend];
  }

  // The dropdowns only switch the site's single view: useless once every activity shows.
  function dropdownOriginals(doc) {
    return [...doc.querySelectorAll('.calend_select_membre_foyer, .calend_select_foyer_activite')];
  }

  // Calendars first: the insertion anchor (`originals(doc)[0]`) must stay the calendar block.
  function editOriginals(doc) {
    const calendars = [...doc.querySelectorAll(KQ.CALENDAR)];
    const legend = [...doc.querySelectorAll('.soustitre')]
      .find((e) => e.textContent.trim() === 'Légende')?.parentElement;
    const save = [...doc.querySelectorAll('.div_bt_messageboard_a')]
      .find((e) => e.querySelector(SAVE_BUTTON));
    return [...calendars, ...(legend ? [legend] : []), ...(save ? [save] : [])];
  }

  function entryOriginals(doc) {
    const legend = [...doc.querySelectorAll('.container_info:not(.container_insc_usager)')]
      .filter((e) => e.textContent.includes('Légende'));
    return [
      ...doc.querySelectorAll('.container_insc_usager'),
      ...doc.querySelectorAll('.reservations_famille_usager_haut_ecran'),
      ...legend,
    ];
  }

  // Edit is checked first: its calendar reuses the view's calendar blocks.
  const PAGES = [
    {
      kind: 'edit',
      warning: WARNING,
      // Optional chaining: a test may load main.js with the v1 scripts only.
      detect: (doc) => Boolean(KQ.isEditPage?.(doc)),
      parse: (doc) => KQ.editParse(doc),
      snapshot: (planning) => KQ.editSnapshot(planning),
      render: (planning, context) => KQ.editRender(planning, context),
      originals: editOriginals,
    },
    {
      kind: 'entry',
      warning: ENTRY_WARNING,
      detect: (doc) => Boolean(KQ.isEntryPage?.(doc)),
      parse: (doc) => KQ.entryParse(doc),
      render: (members) => KQ.entryRender(members),
      originals: entryOriginals,
    },
    {
      kind: 'view',
      warning: WARNING,
      detect: (doc) => Boolean(doc.querySelector(KQ.CALENDAR)),
      parse: (doc) => KQ.parse(doc),
      // With a fetch function, the page's other activities are loaded and shown too. A page
      // with a calendar is never the empty landing state: the reload-loop marker is stale.
      render: (planning, { today, doc, context }) => {
        clearOpened(context.session);
        const cards = context.fetch
          ? KQ.viewCards(doc, planning, context.memory, () => safeApply(doc, context), context.fetch)
          : null;
        return cards ? KQ.renderAll(cards, { today, month: planning.month }) : KQ.render(planning, { today });
      },
      originals: (doc) => [
        ...viewOriginals(doc),
        ...(doc.querySelector('.kq-view.kq-all') ? dropdownOriginals(doc) : []),
      ],
    },
    {
      kind: 'overview',
      warning: WARNING,
      // The page's landing state: nothing picked in the dropdowns, no calendar shown. `tr`
      // and both dropdown blocks are required so the insertion anchor (`originals(doc)[0]`)
      // can never be undefined and no other `/moncompte/` page state can match.
      detect: (doc, context) => Boolean(context?.fetch)
        && !doc.querySelector(KQ.CALENDAR)
        && (KQ.activityOptions?.(doc) ?? []).length >= 2
        && doc.getElementById('formulaire')?.elements.namedItem('tr')?.value === '3013'
        && doc.querySelector('.calend_select_membre_foyer') != null
        && doc.querySelector('.calend_select_foyer_activite') != null,
      parse: (doc) => { const month = KQ.formMonth(doc); return month ? { month } : null; },
      // The landing page has no month or print buttons: open the first activity through the
      // site's own form once, so the page reloads into the activity view, which has them.
      // When the guard refuses (a save flag is set), or the site answered a previous submit
      // with this same empty page again (the `kq-opened` marker is still fresh), fall back
      // to fetching every activity instead of resubmitting: a resubmit loop is otherwise
      // possible if the server ever re-serves the empty landing page.
      // Resolved before the render signature so a marker/timeout-driven flip of
      // `memory.opened` (from outside a DOM mutation) is reflected in that signature: this
      // must run whether or not `apply` ends up skipping the render below.
      resolve: (doc, context) => {
        if (context.memory.opened !== undefined) return;
        const blocked = recentlyOpened(context.session, context.clock);
        context.memory.opened = !blocked && KQ.openActivity(doc, KQ.activityOptions(doc)[0].value);
        if (context.memory.opened) {
          markOpened(context.session, context.clock);
          context.scheduleOpenTimeout?.();
        }
      },
      render: (data, { today, doc, context }) => {
        const options = KQ.activityOptions(doc);
        const cards = context.memory.opened
          ? options.map((o) => ({ label: o.label, state: 'loading' }))
          : KQ.viewCards(doc, null, context.memory, () => safeApply(doc, context), context.fetch);
        return KQ.renderAll(cards, { today, month: data.month });
      },
      originals: dropdownOriginals,
    },
  ];

  function setMode(doc, page, mode) {
    const view = doc.querySelector('.kq-view');
    const original = mode === 'original';
    for (const e of page.originals(doc)) e.classList.toggle('kq-hidden', !original);
    if (view) {
      view.classList.toggle('kq-collapsed', original);
      view.querySelector('.kq-toggle').textContent = original ? 'Vue compacte' : "Voir l'original";
    }
    doc.documentElement.classList.toggle('kq-print', Boolean(view) && !original);
  }

  function removeView(doc) {
    doc.querySelector('.kq-view')?.remove();
    for (const e of doc.querySelectorAll('.kq-hidden')) e.classList.remove('kq-hidden');
    doc.documentElement.classList.remove('kq-print');
  }

  function siteTarget(doc, el) {
    if (el.dataset.inputId) return doc.getElementById(el.dataset.inputId);
    if (el.dataset.action === 'save') return doc.querySelector(SAVE_BUTTON);
    return null;
  }

  // The view is a remote control: every action clicks the site's own element.
  // Exception: the entry card's edit link carries the site's own
  // `javascript:` href and is a real `<a>`, not proxied here, because a
  // content script's isolated world cannot make `.click()` run a
  // `javascript:` URL — only a real user click on the link does.
  function proxyClicks(doc, view, options) {
    view.addEventListener('click', (event) => {
      const el = event.target.closest('[data-input-id], [data-action]');
      if (!el || !view.contains(el)) return;
      const target = siteTarget(doc, el);
      if (!target) {
        console.warn(MISSING);
        safeApply(doc, options);
        return;
      }
      target.click();
      if (el.dataset.inputId) {
        // `checked` is a property: no mutation fires. Re-read now and once the site's script settled.
        safeApply(doc, options);
        setTimeout(() => safeApply(doc, options), options.settle ?? 300);
      }
    });
  }

  function apply(doc, options) {
    const { storage, today } = options;
    const memory = options.memory ?? {};
    const context = { ...options, memory };
    const old = doc.querySelector('.kq-view');
    const page = PAGES.find((p) => p.detect(doc, context));
    const data = page?.parse(doc);
    if (!data) {
      removeView(doc);
      if (page) console.warn(page.warning);
      return false;
    }
    if (page.snapshot) memory.initial ??= page.snapshot(data);
    if (page.resolve) page.resolve(doc, context);
    // A fetched activity landing changes its card state: that must re-render.
    const views = memory.views && Object.fromEntries(Object.entries(memory.views).map(([k, v]) => [k, v.state]));
    // `memory.opened` (the overview page) can flip from outside a DOM mutation (the open
    // timeout, a bfcache restore): it must be part of the signature too, or that flip would
    // never be rendered.
    const signature = JSON.stringify({ kind: page.kind, data, today, initial: memory.initial, views, opened: memory.opened });
    if (old && old.dataset.kqSignature === signature) return true;
    const view = page.render(data, { today, initial: memory.initial, doc, context });
    view.dataset.kqSignature = signature;
    view.querySelector('.kq-toggle').addEventListener('click', () => {
      const next = view.classList.contains('kq-collapsed') ? 'compact' : 'original';
      writeMode(storage, next);
      setMode(doc, page, next);
      // Boxes may have been ticked in the original view.
      if (next === 'compact') safeApply(doc, context);
    });
    proxyClicks(doc, view, context);
    // Built at click time: the cards then carry what the view shows right now.
    view.querySelector('.kq-print-btn')?.addEventListener('click', () => {
      const cards = KQ.activityOptions(doc).map((o) => ({ value: o.value, label: o.label, ...memory.views?.[o.value] }));
      KQ.openPrintDialog(doc, { today, month: data.month, cards, memory, fetch: context.fetch });
    });
    if (old) {
      // A re-render replaces the tile/button the user just pressed: carry
      // keyboard focus over to the same element in the new view, if any.
      const active = doc.activeElement;
      const focusAttr = old.contains(active) && (active.dataset.inputId ? 'data-input-id' : active.dataset.action ? 'data-action' : null);
      const focusValue = focusAttr && active.getAttribute(focusAttr);
      old.replaceWith(view);
      if (focusAttr) {
        [...view.querySelectorAll(`[${focusAttr}]`)]
          .find((e) => e.getAttribute(focusAttr) === focusValue)
          ?.focus();
      }
    } else {
      page.originals(doc)[0].before(view);
    }
    setMode(doc, page, old?.classList.contains('kq-collapsed') ? 'original' : readMode(storage));
    return true;
  }

  function safeApply(doc, options) {
    try {
      return apply(doc, options);
    } catch (error) {
      let page;
      try { page = PAGES.find((p) => p.detect(doc, options)); } catch { /* fall back below */ }
      console.warn(page?.warning ?? WARNING, error);
      removeView(doc);
      return false;
    }
  }

  const OWN = '.kq-view, .kq-print-dialog, .kq-print-sheet';
  const isView = (n) => n.nodeType === 1 && n.matches(OWN);

  // Mutations we cause ourselves (the view, the print dialog and sheet) must not trigger
  // a new render.
  function isOwn(mutation) {
    if (mutation.target.closest?.(OWN)) return true;
    const nodes = [...mutation.addedNodes, ...mutation.removedNodes];
    return nodes.length > 0 && nodes.every(isView);
  }

  function start(doc, {
    storage = safeStorage(), session = safeSession(), now = localToday, clock = Date.now,
    delay = 100, settle = 300, fetch = null, openTimeout = 10000,
  } = {}) {
    const memory = {};
    let openTimer;
    // After a successful open, the site is expected to navigate away into the activity
    // view. If it doesn't within `openTimeout` (no navigation happened, e.g. the request
    // failed silently), fetching every activity is a better outcome than a page stuck on
    // "Chargement…" forever.
    const scheduleOpenTimeout = () => {
      clearTimeout(openTimer);
      openTimer = setTimeout(() => {
        memory.opened = false;
        run();
      }, openTimeout);
    };
    const run = () => safeApply(doc, { storage, today: now(), memory, settle, fetch, session, clock, scheduleOpenTimeout });
    run();
    let timer;
    const observer = new MutationObserver((mutations) => {
      if (mutations.every(isOwn)) return;
      clearTimeout(timer);
      timer = setTimeout(run, delay);
    });
    observer.observe(doc.body, { childList: true, subtree: true });

    // Chrome may restore this page from the back/forward cache: content scripts do not
    // re-run, so without this the page stays stuck on whatever it last rendered (e.g. every
    // card as "Chargement…", with the dropdowns still hidden).
    const onPageshow = (event) => {
      if (!event.persisted) return;
      clearTimeout(openTimer);
      delete memory.opened;
      delete memory.views;
      delete memory.months;
      run();
    };
    doc.defaultView?.addEventListener('pageshow', onPageshow);

    // `observer.disconnect()` is the one handle callers already keep: piggyback the
    // pageshow listener and pending open timer onto it, or a `start()` from an earlier
    // test (same shared `document`) would keep firing into a later one's fresh DOM.
    const disconnect = observer.disconnect.bind(observer);
    observer.disconnect = () => {
      disconnect();
      clearTimeout(openTimer);
      doc.defaultView?.removeEventListener('pageshow', onPageshow);
    };

    // The site can refuse a change from a dialog callback, well after the
    // click that opened it (the user's own later "OK"), and that callback
    // only mutates a checkbox's `checked` property: no mutation to observe.
    // Any click or keyup while an edit view is shown re-reads the DOM once
    // things settle, coalescing bursts. Redundant runs are no-ops (signature).
    let settleTimer;
    const scheduleRun = () => {
      if (!doc.querySelector('.kq-view.kq-edit')) return;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(run, settle);
    };
    doc.addEventListener('click', scheduleRun, true);
    doc.addEventListener('keyup', scheduleRun, true);

    return observer;
  }

  KQ.apply = apply;
  KQ.start = start;

  if (globalThis.chrome?.runtime?.id) start(document, { fetch: (url, init) => fetch(url, init) });
})();
