// Maintainer-confirmed canonical URLs. Null keeps a link inactive.
const configured = Object.freeze({
  source: 'https://github.com/zorginess/scholar-quick-cite',
  store: null,
});

const destinations = Object.freeze({
  source: /^https:\/\/github\.com\/[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+$/iu,
  store: /^https:\/\/chromewebstore\.google\.com\/detail\/(?:[a-z0-9-]+\/)?[a-p]{32}$/u,
});

export function validateProjectUrl(kind, value) {
  if (!Object.hasOwn(destinations, kind) || typeof value !== 'string' || !destinations[kind].test(value)) {
    return null;
  }
  // Exact canonical URLs exclude query, fragment, credentials, ports and browser path normalization.
  const url = URL.parse(value);
  return url?.href === value ? value : null;
}

export function projectUrl(kind) {
  return Object.hasOwn(configured, kind) ? validateProjectUrl(kind, configured[kind]) : null;
}
