(() => {
  const profileUrl = new URL(location.href);
  const view = profileUrl.searchParams.get('view_op');
  if (profileUrl.origin !== 'https://scholar.google.com' ||
      profileUrl.pathname !== '/citations' ||
      !profileUrl.searchParams.get('user')?.trim() ||
      profileUrl.searchParams.has('citation_for_view') ||
      (view && view !== 'list_works')) {
    return;
  }

  const listSelector = '#gsc_a_b';
  const rowSelector = `${listSelector} .gsc_a_tr`;
  const titleSelector = 'a.gsc_a_at';
  const buttonClass = 'sqc-cite';
  const popupId = 'sqc-publication-details';

  function syncButtons() {
    for (const row of document.querySelectorAll(rowSelector)) {
      const cell = row.querySelector('.gsc_a_t');
      if (!cell?.querySelector(titleSelector) || cell.querySelector(`.${buttonClass}`)) {
        continue;
      }

      const button = document.createElement('button');
      button.type = 'button';
      button.className = buttonClass;
      button.textContent = 'Cite';
      button.setAttribute('popovertarget', popupId);
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', popupId);
      button.setAttribute('aria-expanded', 'false');
      cell.append(button);
    }
  }

  function readMetadata(row, cell, link) {
    const [authors, publication] = cell.querySelectorAll(':scope > .gs_gray');
    const readText = (element) => element?.textContent.replace(/\s+/g, ' ').trim();
    const href = link.getAttribute('href');
    const url = href ? URL.parse(href, document.baseURI) : null;
    const detailUrl = url?.origin === profileUrl.origin && url.pathname === '/citations' &&
      (url.searchParams.get('view_op') === 'view_citation' || url.searchParams.has('citation_for_view'))
      ? url.href
      : '';

    return [
      ['Title', readText(link)],
      ['Authors', readText(authors)],
      ['Publication', readText(publication)],
      ['Year', readText(row.querySelector('.gsc_a_y'))],
      ['Article detail URL', detailUrl],
    ];
  }

  const popup = document.createElement('div');
  popup.id = popupId;
  popup.className = 'sqc-popup';
  popup.popover = 'hint';
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-labelledby', 'sqc-popup-heading');

  const heading = document.createElement('h2');
  heading.id = 'sqc-popup-heading';
  heading.textContent = 'Publication details';

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'sqc-close';
  close.textContent = 'Close';
  close.autofocus = true;
  close.addEventListener('click', () => popup.hidePopover());

  const details = document.createElement('dl');
  popup.append(heading, close, details);
  document.body.append(popup);

  let activeButton = null;
  popup.addEventListener('beforetoggle', (event) => {
    if (event.newState === 'closed') {
      activeButton?.setAttribute('aria-expanded', 'false');
      activeButton = null;
    }
  });

  document.addEventListener('click', (event) => {
    const button = event.target.closest?.(`button.${buttonClass}`);
    const row = button?.closest(rowSelector);
    const cell = button?.closest('.gsc_a_t');
    const link = cell?.querySelector(titleSelector);
    if (!row || !link) {
      return;
    }

    if (activeButton === button) {
      return;
    }
    if (activeButton) {
      popup.hidePopover();
    }

    details.replaceChildren();
    for (const [label, value] of readMetadata(row, cell, link)) {
      const term = document.createElement('dt');
      term.textContent = label;
      const description = document.createElement('dd');
      description.textContent = value || 'Unavailable';
      details.append(term, description);
    }

    activeButton = button;
    button.setAttribute('aria-expanded', 'true');
  });

  syncButtons();

  const observer = new MutationObserver((records) => {
    const listChanged = records.some(({ target, addedNodes, removedNodes }) =>
      target.closest(listSelector) ||
      [...addedNodes, ...removedNodes].some((node) =>
        node instanceof Element && (node.matches(listSelector) || node.querySelector(listSelector))
      )
    );
    if (listChanged) {
      if (activeButton && (!activeButton.isConnected || !activeButton.closest(rowSelector))) {
        popup.hidePopover();
      }
      syncButtons();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
