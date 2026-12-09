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

    return {
      title: readText(link) ?? '',
      authors: readText(authors) ?? '',
      publication: readText(publication) ?? '',
      year: readText(row.querySelector('.gsc_a_y')) ?? '',
      detailUrl,
    };
  }

  function showFields(list, fields) {
    const entries = fields.flatMap(([label, value]) => {
      const term = document.createElement('dt');
      term.textContent = label;
      const description = document.createElement('dd');
      description.textContent = value || 'Unavailable';
      return [term, description];
    });
    list.replaceChildren(...entries);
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
  const crossref = document.createElement('section');
  crossref.className = 'sqc-crossref';
  const crossrefHeading = document.createElement('h3');
  crossrefHeading.textContent = 'Crossref metadata';
  const crossrefStatus = document.createElement('p');
  crossrefStatus.className = 'sqc-crossref-status';
  crossrefStatus.setAttribute('role', 'status');
  const enrichedDetails = document.createElement('dl');
  crossref.append(crossrefHeading, crossrefStatus, enrichedDetails);
  popup.append(heading, close, details, crossref);
  document.body.append(popup);

  function showLookup(result) {
    const messages = {
      loading: 'Looking up Crossref metadata…',
      success: 'Match found.',
      ambiguous: 'Multiple Crossref records are similarly plausible. No record was selected.',
      'missing-doi': 'The closest Crossref record has no valid DOI. No record was selected.',
      'no-match': 'No high-confidence Crossref match. The Scholar details are shown above.',
      'rate-limited': 'Crossref is temporarily limiting requests. Try again later.',
      busy: 'Several lookups are in progress. Try again shortly.',
      'network-error': 'Could not retrieve Crossref metadata. Close and reopen Cite to try again.',
    };
    crossrefStatus.textContent = messages[result.reason] ?? messages[result.status];
    crossref.dataset.state = result.status;
    enrichedDetails.replaceChildren();
    if (result.status !== 'success') {
      return;
    }
    const metadata = result.metadata;
    const dateFields = [
      ['Online year', metadata.onlineYear],
      ['Issue year', metadata.issueYear],
      ['Print year', metadata.printYear],
      ['Posted year', metadata.postedYear],
      ['Article number', metadata.articleNumber],
    ].filter(([, value]) => value);
    showFields(enrichedDetails, [
      ['Metadata source', 'Crossref REST API'],
      ['Matching confidence', `High (${result.confidence}/100)`],
      ['Title', metadata.title],
      ['Authors', metadata.authors.join(', ')],
      ['DOI', metadata.doi],
      ['Journal', metadata.journal],
      ...(metadata.container ? [['Publication container', metadata.container]] : []),
      ...(metadata.repository ? [['Repository', metadata.repository]] : []),
      ['Record type', metadata.type],
      ['Volume', metadata.volume],
      ['Issue', metadata.issue],
      ['Pages', metadata.pages],
      ['Publication year', metadata.year],
      ...dateFields,
    ]);
  }

  let activeButton = null;
  let lookupId = 0;
  popup.addEventListener('beforetoggle', (event) => {
    if (event.newState === 'closed') {
      activeButton?.setAttribute('aria-expanded', 'false');
      activeButton = null;
      lookupId += 1;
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

    const { detailUrl, ...publication } = readMetadata(row, cell, link);
    showFields(details, [
      ['Title', publication.title],
      ['Authors', publication.authors],
      ['Publication', publication.publication],
      ['Year', publication.year],
      ['Article detail URL', detailUrl],
    ]);
    activeButton = button;
    button.setAttribute('aria-expanded', 'true');

    crossref.hidden = !event.isTrusted;
    if (event.isTrusted) {
      const id = ++lookupId;
      showLookup({ status: 'loading' });
      chrome.runtime.sendMessage({ type: 'lookup-crossref', publication })
        .catch(() => ({ status: 'network-error' }))
        .then((result) => {
          if (id === lookupId && activeButton === button) {
            showLookup(result ?? { status: 'network-error' });
          }
        });
    }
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
