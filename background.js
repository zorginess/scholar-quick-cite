import { findMatch, crossrefRequestUrl } from './crossref-match.js';
import { formatCitation } from './citation-styles.js';
import { projectUrl } from './project-links.js';
import { zoteroItem } from './zotero.js';

const CROSSREF_CONTACT = ''; // A public maintainer email enables Crossref's polite pool.
const CACHE_KEY = 'crossrefMatchesV2';
const CACHE_LIFETIME = 30 * 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const REQUEST_INTERVAL = 1100;
const REQUEST_TIMEOUT = 8000;
const BACKOFF_KEY = 'crossrefBackoffUntil';
const DEFAULT_BACKOFF = 60_000;
const MAX_OUTSTANDING = 4;

const pending = new Map();
const zoteroQueue = new Map();
const zoteroPage = chrome.runtime.getURL('zotero-save.html');
chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});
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
  const cache = values[CACHE_KEY];
  return Array.isArray(cache) ? cache.filter((entry) => entry?.result?.status === 'success') : [];
}

async function saveMatch(key, result) {
  const now = Date.now();
  const cache = await getCache();
  const recent = cache.filter((entry) => entry.key !== key && entry.expires > now);
  const next = [{ key, result, expires: now + CACHE_LIFETIME }, ...recent.slice(0, MAX_CACHE_ENTRIES - 1)];
  await chrome.storage.local.set({ [CACHE_KEY]: next }).catch(() => {});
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
  const response = await fetch(crossrefRequestUrl(publication, CROSSREF_CONTACT), {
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

async function openZoteroSave(record) {
  const item = record && zoteroItem(record);
  if (!item) {
    return false;
  }
  const token = crypto.randomUUID();
  const now = Date.now();
  for (const [id, draft] of zoteroQueue) {
    if (draft.expires <= now) {
      zoteroQueue.delete(id);
    }
  }
  if (zoteroQueue.size >= 10) {
    zoteroQueue.delete(zoteroQueue.keys().next().value);
  }
  zoteroQueue.set(token, { item, expires: now + 60_000 });
  try {
    await chrome.tabs.create({ url: zoteroPage + '#' + token });
    return true;
  } catch {
    zoteroQueue.delete(token);
    return false;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0) {
    return;
  }
  const page = URL.parse(sender.url ?? '');
  if (message?.type === 'get-zotero-item' && sender.url?.split('#')[0] === zoteroPage) {
    const draft = zoteroQueue.get(message.token);
    zoteroQueue.delete(message.token);
    sendResponse(draft?.expires > Date.now() ? draft.item : null);
    return;
  }
  if (page?.origin !== 'https://scholar.google.com' || page.pathname !== '/citations') {
    return;
  }

  if (message?.type === 'format-citation') {
    formatCitation(message.format, message.item, message.language).then(sendResponse, () => sendResponse(null));
    return true;
  }
  if (message?.type === 'lookup-crossref') {
    lookup(readPublication(message.publication)).then(sendResponse, () => sendResponse({ status: 'network-error' }));
    return true;
  }
  if (message?.type === 'open-zotero-save') {
    openZoteroSave(message.record).then(sendResponse, () => sendResponse(false));
    return true;
  }
  if (message?.type === 'open-about') {
    chrome.runtime.openOptionsPage().then(() => sendResponse(true), () => sendResponse(false));
    return true;
  }
  if (message?.type === 'get-project-links') {
    sendResponse({ source: Boolean(projectUrl('source')), store: Boolean(projectUrl('store')) });
    return;
  }
  if (message?.type === 'open-project-link') {
    const url = projectUrl(message.kind);
    if (url) {
      chrome.tabs.create({ url }).then(() => sendResponse(true), () => sendResponse(false));
      return true;
    }
    sendResponse(false);
  }
});
