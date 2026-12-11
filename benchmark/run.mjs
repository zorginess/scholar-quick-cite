import { readFile, rename, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import { crossrefRequestUrl, findMatch } from '../crossref-match.js';
import { formatCitation } from '../citation-styles.js';

const here = (name) => new URL(name, import.meta.url);
const jsonLines = (value) => value.trim().split('\n').map(JSON.parse);
const cases = jsonLines(await readFile(here('cases.jsonl'), 'utf-8'));
const capture = here('crossref-responses.jsonl');
const fields = [
  'DOI', 'ISBN', 'ISSN', 'URL', 'article-number', 'author', 'container-title', 'editor',
  'event', 'group-title', 'institution', 'issue', 'issued', 'journal-issue', 'language',
  'page', 'posted', 'published', 'published-online', 'published-print', 'publisher',
  'publisher-location', 'short-container-title', 'subtitle', 'subtype', 'title', 'type', 'volume',
];

if (process.argv.includes('--refresh')) {
  const snapshots = [];
  for (const { id, publication } of cases) {
    const response = await fetch(crossrefRequestUrl(publication), {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ScholarQuickCite/1.0.0 public benchmark',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      throw new Error('Crossref returned HTTP ' + response.status + ' for ' + id + '. Existing snapshot kept.');
    }
    const { message, status } = await response.json();
    if (status !== 'ok' || !Array.isArray(message?.items)) {
      throw new Error('Unexpected Crossref response for ' + id + '. Existing snapshot kept.');
    }
    const works = message.items.map((item) => {
      const work = Object.fromEntries(fields.filter((field) => Object.hasOwn(item, field))
        .map((field) => [field, item[field]]));
      for (const role of ['author', 'editor']) {
        if (Array.isArray(work[role])) {
          work[role] = work[role].map((creator) => Object.fromEntries(['name', 'given', 'family', 'suffix']
            .filter((field) => Object.hasOwn(creator, field)).map((field) => [field, creator[field]])));
        }
      }
      return work;
    });
    snapshots.push({ id, works });
    console.error('Captured ' + snapshots.length + '/' + cases.length);
    await delay(1200);
  }
  const staged = here('crossref-responses.jsonl.tmp');
  await writeFile(staged, snapshots.map((entry) => JSON.stringify(entry)).join('\n') + '\n');
  await rename(staged, capture);
}

const responses = new Map(jsonLines(await readFile(capture, 'utf-8')).map(({ id, works }) => [id, works]));
if (responses.size !== cases.length || cases.some(({ id }) => !responses.has(id))) {
  throw new Error('Snapshot IDs must match all benchmark cases.');
}

// The benchmark loads the actual extension sources and bundled assets locally.
globalThis.chrome = { runtime: { getURL: (name) => new URL('../' + name, import.meta.url) } };
globalThis.fetch = async (url) => new Response(await readFile(url, 'utf-8'));
const recordSource = await readFile(here('../citation-record.js'), 'utf-8');
const citations = runInNewContext(recordSource + '\ncitations;', {});
const formats = [
  ['apa'], ['mla'], ['chicago'], ['harvard'], ['gost', 'en'], ['gost', 'ru'],
];

const stats = {};
function count(key, increment = 1) {
  stats[key] = (stats[key] ?? 0) + increment;
}

const report = [];
for (const { id, category, publication, expected } of cases) {
  const result = findMatch(publication, responses.get(id));
  const metadata = result.metadata;
  const found = metadata?.doi.toLowerCase() ?? null;
  const expectedDoi = expected.doi;
  const correct = found === expectedDoi;
  count('cases');
  count('expectedCrossrefDoi', Number(Boolean(expectedDoi)));
  count('correctDoi', Number(Boolean(found) && correct));
  count('falseMatches', Number(Boolean(found) && !correct));
  count('correctAbstentions', Number(!found && !expectedDoi));
  count('unresolved', Number(!found));
  count('ambiguous', Number(result.reason === 'ambiguous'));
  const record = citations.fromMetadata(publication, metadata);
  const detail = { id, category, result: result.reason ?? 'success', expectedDoi, found };

  if (correct && found) {
    detail.metadata = {
      title: metadata.title === expected.title,
      fullAuthorsInOrder: JSON.stringify(metadata.authors) === JSON.stringify(expected.authors),
      year: metadata.year === expected.year,
      venue: (metadata.journal || metadata.container || metadata.repository || '') === expected.venue,
      event: expected.event ? metadata.event === expected.event : null,
    };
    for (const [field, pass] of Object.entries(detail.metadata)) {
      if (pass !== null) {
        count(field + 'Checked');
        count(field + 'Correct', Number(pass));
      }
    }
  }

  detail.formats = {};
  for (const [format, language] of formats) {
    const reference = await formatCitation(format, citations.toCsl(record), language).catch(() => null);
    // Check nonempty formatted text and transport of a known year. Layout is tested against
    // separate hand-authored expectations in browser tests, not inferred from the formatter.
    detail.formats[language ? format + '-' + language : format] =
      Boolean(reference?.text && (!record.year || reference.text.includes(String(record.year))));
  }
  const bib = citations.exportFile(record, 'bib').text;
  const ris = citations.exportFile(record, 'ris').text;
  const risAuthors = [...ris.matchAll(/^AU  - /gmu)].length;
  detail.formats.exports = bib.startsWith('@') && ris.startsWith('TY  - ') && ris.endsWith('ER  - \r\n')
    && risAuthors === record.authors.length
    && (record.doi ? ris.includes('DO  - ' + record.doi + '\r\n') && bib.includes('doi = {') :
      !ris.includes('DO  - ') && !bib.includes('doi = {'));
  count('formatChecks', Object.keys(detail.formats).length);
  count('formatChecksPassed', Object.values(detail.formats).filter(Boolean).length);
  report.push(detail);
}
console.log(JSON.stringify({ stats, cases: report }, null, 2));
