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

  function readTitle(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue;
    }
    const value = Array.from(node.childNodes, readTitle).join('');
    const scripts = {
      sub: '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎',
      sup: '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾',
    };
    const alphabet = scripts[node.localName];
    if (!alphabet) {
      return value;
    }
    return /^[0-9+=()-]+$/u.test(value)
      ? Array.from(value, (character) => alphabet['0123456789+-=()'.indexOf(character)]).join('')
      : (node.localName === 'sup' ? '^(' : '_(') + value + ')';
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
      title: readTitle(link).replace(/\s+/gu, ' ').trim(),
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

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) {
      node.textContent = text;
    }
    return node;
  }

  function action(className, label, onClick) {
    const button = element('button', className, label);
    button.type = 'button';
    button.addEventListener('click', onClick);
    return button;
  }

  const heading = element('h2', '', 'Cite publication');
  heading.id = 'sqc-popup-heading';

  const close = action('sqc-close', 'Close', () => popup.hidePopover());
  close.autofocus = true;
  const header = element('header', 'sqc-header');
  const headerTitles = element('div', 'sqc-header-titles');
  headerTitles.append(element('p', 'sqc-brand', 'Scholar Quick Cite'), heading);
  header.append(headerTitles, close);

  const format = element('select', 'sqc-format');
  for (const [value, name] of Object.entries(citations.formats)) {
    const option = element('option', '', name);
    option.value = value;
    format.append(option);
  }
  format.addEventListener('change', showCitation);
  const label = element('label', 'sqc-label', 'Citation format');
  label.append(format);
  const language = element('select', 'sqc-format');
  for (const [value, name] of [['en', 'English'], ['ru', 'Русский']]) {
    const option = element('option', '', name);
    option.value = value;
    option.lang = value;
    language.append(option);
  }
  language.addEventListener('change', showCitation);
  const languageLabel = element('label', 'sqc-format-language', 'GOST language');
  languageLabel.append(language);
  const preview = element('div', 'sqc-preview');
  preview.setAttribute('aria-label', 'Citation preview');
  preview.setAttribute('role', 'region');
  preview.tabIndex = 0;
  const feedback = element('p', 'sqc-feedback');
  feedback.setAttribute('role', 'status');

  const copy = action('sqc-primary', 'Copy citation', (event) =>
    event.isTrusted && copyValue(previewValue, 'Citation copied.'));
  const bib = action('', 'BibTeX', (event) => event.isTrusted && download('bib'));
  bib.setAttribute('aria-label', 'Download BibTeX');
  const ris = action('', 'RIS', (event) => event.isTrusted && download('ris'));
  ris.setAttribute('aria-label', 'Download RIS');
  const zotero = action('sqc-zotero', 'Save to Zotero…', async (event) => {
    if (!event.isTrusted || zotero.hidden) {
      return;
    }
    const id = lookupId;
    const opened = await chrome.runtime.sendMessage({ type: 'open-zotero-save', record }).catch(() => false);
    if (!opened && id === lookupId) {
      feedback.textContent = 'Could not open Zotero saving. You can still download a citation file.';
    }
  });
  const actions = element('div', 'sqc-primary-actions');
  actions.setAttribute('role', 'group');
  actions.setAttribute('aria-label', 'Citation actions');
  actions.append(copy, zotero);

  const doiRow = element('div', 'sqc-doi');
  const doi = element('a', '');
  doi.target = '_blank';
  doi.rel = 'noopener noreferrer';
  const copyDoi = action('', 'Copy DOI', (event) =>
    event.isTrusted && copyValue({ text: record?.doi }, 'DOI copied.'));
  doiRow.append(doi);
  const secondaryActions = element('div', 'sqc-secondary-actions');
  secondaryActions.setAttribute('role', 'group');
  secondaryActions.setAttribute('aria-label', 'Downloads and DOI');
  secondaryActions.append(bib, ris, copyDoi);

  const source = element('p', 'sqc-source');
  source.setAttribute('aria-live', 'polite');
  const matchIcon = element('span', 'sqc-match-icon', '✓');
  matchIcon.setAttribute('aria-hidden', 'true');
  const sourceText = element('span', '');
  source.append(matchIcon, sourceText);
  const crossref = element('section', 'sqc-crossref');
  const crossrefStatus = element('p', 'sqc-crossref-status');
  crossrefStatus.setAttribute('role', 'status');
  crossref.append(source, crossrefStatus);

  const metadataPanel = element('details', 'sqc-metadata');
  const metadataSummary = element('summary', '', 'Detailed metadata');
  const details = element('dl', 'sqc-scholar-fields');
  const enrichedDetails = element('dl', 'sqc-crossref-fields');
  metadataPanel.append(metadataSummary, details, enrichedDetails);
  const about = action('sqc-about', 'About Scholar Quick Cite', (event) => {
    if (event.isTrusted) {
      chrome.runtime.sendMessage({ type: 'open-about' }).catch(() => {});
    }
  });
  const footer = element('footer', 'sqc-footer');
  footer.append(metadataPanel, about);
  const community = element('p', 'sqc-community', 'Like this extension?');
  community.hidden = true;
  const communityLinks = [
    ['source', 'Star on GitHub', '· ⭐ '],
    ['store', 'Rate on Chrome', '· '],
  ].map(([kind, title, prefix]) => {
    const link = action('sqc-community-link', title, (event) => {
      if (event.isTrusted) {
        chrome.runtime.sendMessage({ type: 'open-project-link', kind }).catch(() => {});
      }
    });
    link.setAttribute('role', 'link');
    const decoration = element('span', '', prefix);
    decoration.setAttribute('aria-hidden', 'true');
    link.prepend(decoration);
    link.hidden = true;
    community.append(' ', link);
    return [kind, link];
  });
  footer.append(community);
  popup.append(header, label, languageLabel, preview, actions, secondaryActions, feedback, doiRow, crossref, footer);
  document.body.append(popup);

  let record;
  let previewValue;
  let previewId = 0;

  const allowedTags = new Set(['i', 'b', 'em', 'strong', 'sup', 'sub']);
  function appendFormatted(target, parent) {
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        target.append(node.nodeValue);
      } else if (allowedTags.has(node.localName)) {
        const safe = document.createElement(node.localName);
        appendFormatted(safe, node);
        target.append(safe);
      } else if (['div', 'span', 'a'].includes(node.localName)) {
        appendFormatted(target, node);
      }
    }
  }

  async function showCitation() {
    const id = ++previewId;
    const selected = format.value;
    languageLabel.hidden = selected !== 'gost';
    const isExport = selected === 'bib' || selected === 'ris';
    previewValue = null;
    copy.disabled = true;
    feedback.textContent = '';
    preview.dataset.format = selected;
    if (!record?.title) {
      preview.textContent = 'Citation unavailable. The publication title is missing.';
      return;
    }
    if (isExport) {
      previewValue = citations.exportFile(record, selected);
      preview.textContent = previewValue.text;
    } else {
      preview.textContent = 'Formatting citation…';
      const result = await chrome.runtime.sendMessage({
        type: 'format-citation', format: selected, language: language.value, item: citations.toCsl(record),
      }).catch(() => null);
      if (id !== previewId) {
        return;
      }
      if (!result?.text) {
        preview.textContent = 'Could not format this citation. Try BibTeX or RIS.';
        return;
      }
      preview.replaceChildren();
      try {
        const parsed = document.createElement('template');
        parsed.innerHTML = result.html;
        appendFormatted(preview, parsed.content);
      } catch {
        preview.textContent = result.text;
      }
      previewValue = { text: result.text, html: preview.innerHTML };
    }
    copy.disabled = false;
  }

  async function copyValue(value, message) {
    if (!value?.text) {
      return;
    }
    const id = previewId;
    try {
      if (value.html && globalThis.ClipboardItem) {
        const item = new ClipboardItem({
          'text/plain': new Blob([value.text], { type: 'text/plain' }),
          'text/html': new Blob([value.html], { type: 'text/html' }),
        });
        await navigator.clipboard.write([item]);
      } else {
        await navigator.clipboard.writeText(value.text);
      }
      if (id === previewId) {
        feedback.textContent = message;
      }
    } catch {
      if (id === previewId) {
        feedback.textContent = 'Clipboard access failed. Select and copy the text manually.';
      }
    }
  }

  function download(kind) {
    if (!record?.title) {
      return;
    }
    const file = citations.exportFile(record, kind);
    const mime = kind === 'bib' ? 'application/x-bibtex' : 'application/x-research-info-systems';
    const url = URL.createObjectURL(new Blob([file.text], { type: mime + ';charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = file.filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    feedback.textContent = kind === 'bib' ? 'BibTeX download started.' : 'RIS download started.';
  }

  function showRecord(publication, match) {
    record = citations.fromMetadata(publication, match?.metadata);
    doiRow.hidden = !record.doi;
    copyDoi.hidden = !record.doi;
    doi.href = citations.doiLink(record.doi);
    doi.textContent = record.doi ?? '';
    bib.disabled = ris.disabled = !record.title;
    zotero.hidden = !match || !record.title || record.type === 'other';
    matchIcon.hidden = !match;
    sourceText.textContent = match ? 'Crossref · High-confidence match' : 'Google Scholar · Visible profile details';
    showCitation();
  }

  function showLookup(result) {
    const messages = {
      loading: 'Looking up Crossref metadata…',
      ambiguous: 'Multiple Crossref records are similarly plausible. No record was selected.',
      'missing-doi': 'The closest Crossref record has no valid DOI. No record was selected.',
      'no-match': 'No high-confidence Crossref match. The Scholar details are shown above.',
      'rate-limited': 'Crossref is temporarily limiting requests. Try again later.',
      busy: 'Several lookups are in progress. Try again shortly.',
      'network-error': 'Could not retrieve Crossref metadata. Close and reopen Cite to try again.',
    };
    crossrefStatus.textContent = messages[result.reason] ?? messages[result.status] ?? '';
    crossref.dataset.state = result.status;
    enrichedDetails.replaceChildren();
    enrichedDetails.hidden = result.status !== 'success';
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
      ...[
        ['Editors', metadata.editors.map(({ literal, given, family, suffix }) =>
          literal || [given, family, suffix].filter(Boolean).join(' ')).join(', ')],
        ['Publisher', metadata.publisher],
        ['Place of publication', metadata.publisherPlace],
        ['Conference', metadata.event],
        ['Conference location', metadata.eventPlace],
        ['ISBN', metadata.isbn],
        ['ISSN', metadata.issn],
        ['Language', metadata.language],
        ['Record URL', metadata.url],
      ].filter(([, value]) => value),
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
      previewId += 1;
    } else if (community.hidden) {
      chrome.runtime.sendMessage({ type: 'get-project-links' }).then((links) => {
        for (const [kind, link] of communityLinks) {
          link.hidden = !links?.[kind];
        }
        community.hidden = communityLinks.every(([, link]) => link.hidden);
      }).catch(() => {});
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

    metadataPanel.open = false;
    showRecord(publication);
    showLookup({ status: event.isTrusted ? 'loading' : '' });
    if (event.isTrusted) {
      const id = ++lookupId;
      showLookup({ status: 'loading' });
      chrome.runtime.sendMessage({ type: 'lookup-crossref', publication })
        .catch(() => ({ status: 'network-error' }))
        .then((result) => {
          if (id === lookupId && activeButton === button) {
            showLookup(result ?? { status: 'network-error' });
            if (result?.status === 'success') {
              showRecord(publication, result);
            }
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
