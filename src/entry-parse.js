(function () {
  const KQ = (globalThis.KQ = globalThis.KQ || {});

  const EDIT_LINK = 'a[href^="javascript:ChargeCalendEnfService("]';

  function readPattern(row) {
    const images = row.querySelectorAll('.tab_jour_calend_hebdo img');
    if (images.length !== 7) return null;
    const pattern = [];
    for (const img of images) {
      if (img.classList.contains('img_jour_reserve_hebdo')) pattern.push(true);
      else if (img.classList.contains('img_jour_non_reserve_hebdo')) pattern.push(false);
      else return null;
    }
    return pattern;
  }

  function readActivity(row) {
    const name = row.querySelector('.inscription_board_col_libact .container_tableau:last-child')?.textContent.trim();
    const link = row.querySelector(EDIT_LINK)?.getAttribute('href');
    const pattern = readPattern(row);
    return name && link && pattern ? { name, pattern, link } : null;
  }

  // "DURAND Louis (6 ans)" or "MARTIN Paul (Adulte)".
  function readMember(block) {
    const m = /^(.+?)\s*\(([^)]+)\)$/.exec(block.querySelector('legend')?.textContent.trim() || '');
    if (!m) return null;
    const activities = [];
    for (const row of block.querySelectorAll('.inscription_activite')) {
      const activity = readActivity(row);
      if (!activity) return null;
      activities.push(activity);
    }
    return { child: m[1], age: m[2], activities };
  }

  function entryParse(root) {
    const blocks = root.querySelectorAll('.container_insc_usager');
    if (!blocks.length) return null;
    const members = [];
    for (const block of blocks) {
      const member = readMember(block);
      if (!member) return null;
      members.push(member);
    }
    return members;
  }

  function isEntryPage(root) {
    return Boolean(root.querySelector(`.container_insc_usager ${EDIT_LINK}`));
  }

  KQ.isEntryPage = isEntryPage;
  KQ.entryParse = entryParse;
})();
