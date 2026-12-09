import { findMatch, firstVisibleAuthors } from './crossref-match.js';

const CROSSREF_WORKS = 'https://api.crossref.org/works';
const CROSSREF_CONTACT = ''; // A public maintainer email enables Crossref's polite pool.
const CACHE_KEY = 'crossrefMatchesV1';
const CACHE_LIFETIME = 30 * 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const REQUEST_INTERVAL = 1100;
const REQUEST_TIMEOUT = 8000;
const BACKOFF_KEY = 'crossrefBackoffUntil';
const DEFAULT_BACKOFF = 60_000;
const MAX_OUTSTANDING = 4;

const pending = new Map();
let queue = Promise.resolve();
let lastRequestAt = 0;
let backoffUntil = 0;

function readPublication(value) {
  const fields = { title: 1200, authors: 1200, publication: 600, year: 16 };
  return Object.fromEntries(Object.entries(fields).map(([field, limit]) => {
    const raw = value?.[field];
    return [field, typeof raw === 'string' ? Array.from(raw.trim()).slice(0, limit).join('') : ''];
  }));
}

async function getCache() {
  const values = await chrome.storage.local.get(CACHE_KEY).catch(() => ({}));
  return values[CACHE_KEY] ?? [];
}

async function saveMatch(key, result) {
  const now = Date.now();
  const cache = await getCache();
  const recent = cache.filter((entry) => entry.key !== key && entry.expires > now);
  const next = [{ key, result, expires: now + CACHE_LIFETIME }, ...recent.slice(0, MAX_CACHE_ENTRIES - 1)];
  await chrome.storage.local.set({ [CACHE_KEY]: next }).catch(() => {});
}

function requestUrl(publication) {
  const url = new URL(CROSSREF_WORKS);
  const query = [
    [publication.title, 350],
    [firstVisibleAuthors(publication.authors), 120],
    [publication.publication, 160],
    [publication.year, 4],
  ].map(([value, limit]) => Array.from(value).slice(0, limit).join('')).filter(Boolean);
  url.searchParams.set('query.bibliographic', query.join(' '));
  url.searchParams.set('rows', '10');
  if (CROSSREF_CONTACT) {
    url.searchParams.set('mailto', CROSSREF_CONTACT);
  }
  return url;
}

async function pauseRequests(response) {
  const retryAfter = response.headers.get('Retry-After');
  const delay = /^\d+$/.test(retryAfter ?? '')
    ? Number(retryAfter) * 1000
    : Date.parse(retryAfter) - Date.now();
  backoffUntil = Date.now() + Math.max(DEFAULT_BACKOFF, Number.isFinite(delay) ? delay : 0);
  await chrome.storage.session.set({ [BACKOFF_KEY]: backoffUntil }).catch(() => {});
}

async function search(publication) {
  const session = await chrome.storage.session.get(BACKOFF_KEY).catch(() => ({}));
  if (Date.now() < Math.max(backoffUntil, session[BACKOFF_KEY] ?? 0)) {
    return { status: 'network-error', reason: 'rate-limited' };
  }
  const wait = REQUEST_INTERVAL - (Date.now() - lastRequestAt);
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait));
  }

  const name = 'ScholarQuickCite/' + chrome.runtime.getManifest().version;
  const agent = CROSSREF_CONTACT ? name + ' (mailto:' + CROSSREF_CONTACT + ')' : name;
  lastRequestAt = Date.now();
  const response = await fetch(requestUrl(publication), {
    headers: { Accept: 'application/json', Agent: agent },
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT),
  });

  if (response.status === 429 || response.status === 503) {
    await pauseRequests(response);
    return { status: 'network-error', reason: 'rate-limited' };
  }
  if (!response.ok) {
    return { status: 'network-error' };
  }
  const payload = await response.json();
  const works = payload?.message?.items;
  if (payload?.status !== 'ok' || !Array.isArray(works)) {
    return { status: 'network-error' };
  }
  return findMatch(publication, works);
}

async function readOrSearch(key, publication) {
  const cache = await getCache();
  const cached = cache.find((entry) => entry.key === key && entry.expires > Date.now());
  if (cached) {
    return cached.result;
  }
  if (pending.size > MAX_OUTSTANDING) {
    return { status: 'network-error', reason: 'busy' };
  }
  const result = queue.then(async () => {
    const match = await search(publication);
    if (match.status === 'success') {
      await saveMatch(key, match);
    }
    return match;
  }).catch(() => ({ status: 'network-error' }));
  queue = result;
  return result;
}

function lookup(publication) {
  if (!publication.title) {
    return Promise.resolve({ status: 'no-match', reason: 'low-confidence' });
  }

  const key = JSON.stringify(Object.values(publication).map((value) => value.normalize('NFC')));
  if (pending.has(key)) {
    return pending.get(key);
  }
  const result = readOrSearch(key, publication).finally(() => pending.delete(key));
  pending.set(key, result);
  return result;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const page = URL.parse(sender.url ?? '');
  if (message?.type !== 'lookup-crossref' || sender.id !== chrome.runtime.id ||
      page?.origin !== 'https://scholar.google.com' || page.pathname !== '/citations' || sender.frameId !== 0) {
    return;
  }

  lookup(readPublication(message.publication)).then(sendResponse, () => sendResponse({ status: 'network-error' }));
  return true;
});
