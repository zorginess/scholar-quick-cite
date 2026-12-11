const endpoint = 'http://localhost:23119/api/';
const itemTypes = {
  'journal-article': 'journalArticle',
  'proceedings-article': 'conferencePaper',
  book: 'book',
  'book-chapter': 'bookSection',
  preprint: 'preprint',
};

export function zoteroItem(record) {
  const itemType = Object.hasOwn(itemTypes, record.type) && itemTypes[record.type];
  if (!record.title || !itemType) {
    return null;
  }
  const creators = (list, creatorType) => (list ?? []).map(({ given, family, literal, suffix }) =>
    literal ? { creatorType, name: literal } : {
      creatorType,
      firstName: [given, suffix].filter(Boolean).join(', '),
      lastName: family,
    });
  const fields = {
    itemType,
    title: record.title,
    creators: [...creators(record.authors, 'author'), ...creators(record.editors, 'editor')],
    DOI: record.doi,
    date: record.year,
    url: record.url,
    language: record.language,
    place: record.publisherPlace,
  };
  if (itemType === 'preprint') {
    Object.assign(fields, { genre: 'Preprint', repository: record.repository, archiveID: record.articleNumber });
  } else {
    Object.assign(fields, { publisher: record.publisher, volume: record.volume, ISSN: record.issn });
  }
  if (itemType === 'journalArticle') {
    Object.assign(fields, { publicationTitle: record.venue, issue: record.issue,
      pages: record.pages || record.articleNumber,
      extra: record.pages && record.articleNumber ? 'Article Number: ' + record.articleNumber : undefined });
  } else if (itemType === 'conferencePaper') {
    Object.assign(fields, { proceedingsTitle: record.venue, conferenceName: record.event,
      eventPlace: record.eventPlace, issue: record.issue, pages: record.pages, ISBN: record.isbn });
  } else if (itemType === 'book' || itemType === 'bookSection') {
    Object.assign(fields, { ISBN: record.isbn });
    if (itemType === 'bookSection') {
      Object.assign(fields, { bookTitle: record.venue, pages: record.pages });
    }
  }
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value).map(([key, value]) =>
    [key, key === 'date' ? String(value) : value]));
}

function request(path, options = {}) {
  const { headers, timeout = 5000, ...init } = options;
  return fetch(endpoint + path, {
    ...init,
    headers: { 'Zotero-Allowed-Request': '1', 'Zotero-API-Version': '3', ...headers },
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(timeout),
  });
}

export function normalizeDoi(value) {
  if (typeof value !== 'string') {
    return '';
  }
  let doi = value.normalize('NFC').trim().replace(/^doi:\s*/iu, '');
  const resolver = /^https?:\/\/(?:dx\.)?doi\.org\//iu;
  if (resolver.test(doi)) {
    try {
      doi = decodeURIComponent(doi.replace(resolver, '').split(/[?#]/u)[0]);
    } catch {
      return '';
    }
  }
  return /^10\.\d{4,9}\/\S+$/u.test(doi) ? doi.toLowerCase() : '';
}

function recordHasDoi(data, target) {
  const extra = typeof data?.extra === 'string' ? data.extra.matchAll(/^DOI:[ \t]*(.+)$/gimu) : [];
  return normalizeDoi(data?.DOI) === target || Array.from(extra).some(([, doi]) => normalizeDoi(doi) === target);
}

async function hasMatchingDoi(item, headers) {
  const target = normalizeDoi(item.DOI);
  if (!target) {
    return false;
  }
  // Local quick search cannot filter DOI exactly. Scan the personal library in a stable order.
  const pageSize = 100;
  const query = new URLSearchParams({ include: 'data', sort: 'dateAdded', direction: 'asc', limit: String(pageSize) });
  const checkError = 'Could not finish checking Zotero for an existing DOI. Try again or import a citation file.';
  let libraryVersion;
  for (let start = 0; start < 10_000; start += pageSize) {
    query.set('start', String(start));
    const response = await request('users/0/items/top?' + query, { headers }).catch(() => null);
    if (!response?.ok || response.headers.get('Zotero-Server-ID') !== headers['Zotero-Server-ID']) {
      throw new Error(checkError);
    }
    const version = response.headers.get('Last-Modified-Version');
    if (start > 0 && version !== libraryVersion) {
      throw new Error(checkError);
    }
    libraryVersion = version;
    const items = await response.json().catch(() => null);
    if (!Array.isArray(items)) {
      throw new Error(checkError);
    }
    if (items.some(({ data }) => recordHasDoi(data, target))) {
      return true;
    }
    const total = Number.parseInt(response.headers.get('Total-Results'), 10);
    if (items.length < pageSize || start + items.length >= total) {
      return false;
    }
  }
  throw new Error(checkError);
}

export async function saveToZotero(item, onAuthorize) {
  const server = await request('').catch(() => null);
  if (!server) {
    throw new Error('Could not reach Zotero. Open Zotero Desktop and try again.');
  }
  if (server.status === 403) {
    throw new Error('Enable local application access in Zotero → Settings → Advanced, then try again.');
  }
  const serverId = server.headers.get('Zotero-Server-ID');
  const version = Number.parseInt(server.headers.get('X-Zotero-Version'), 10);
  if (!server.ok || !serverId || !Number.isInteger(version) || version < 10) {
    throw new Error('Direct saving requires Zotero Desktop 10 or later.');
  }

  const headers = { 'Zotero-Server-ID': serverId };
  if (await hasMatchingDoi(item, headers)) {
    return 'duplicate';
  }
  headers['Content-Type'] = 'application/json';
  onAuthorize();
  const authorization = await request('local/authorize', {
    method: 'POST',
    headers,
    body: JSON.stringify({ appName: 'Scholar Quick Cite' }),
    timeout: 90_000,
  }).catch(() => null);
  if (!authorization) {
    throw new Error('Zotero authorization did not complete. Check Zotero and try again.');
  }
  if (authorization.status === 403) {
    throw new Error('Zotero declined write access. Check the authorization prompt and local API setting.');
  }
  if (authorization.status === 429) {
    throw new Error('Zotero is limiting authorization attempts. Wait a minute before trying again.');
  }
  const key = authorization.ok && (await authorization.json().catch(() => null))?.key;
  if (typeof key !== 'string' || !/^[a-z0-9]{32}$/iu.test(key)) {
    throw new Error('Zotero did not authorize this save. Try again from an up-to-date Zotero desktop app.');
  }

  const write = await request('users/0/items', {
    method: 'POST',
    headers: {
      ...headers,
      'Zotero-API-Key': key,
      'Zotero-Write-Token': crypto.randomUUID().replaceAll('-', ''),
    },
    body: JSON.stringify([item]),
  }).catch(() => null);
  if (!write) {
    return 'uncertain';
  }
  if (write.status === 412) {
    throw new Error('The Zotero instance changed during the save. Reopen the save page and try again.');
  }
  if (!write.ok) {
    throw new Error('Zotero rejected the save. Check Zotero or import the RIS or BibTeX file.');
  }
  const result = await write.json().catch(() => null);
  if (!result) {
    return 'uncertain';
  }
  if (!result.successful?.[0] && !result.success?.[0]) {
    throw new Error('Zotero did not accept this record. Import the RIS or BibTeX file instead.');
  }
  return 'saved';
}
