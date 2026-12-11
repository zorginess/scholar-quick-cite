import { namedEntities } from './title-entities.js';

const MINIMUM_SCORE = 85;
const MINIMUM_LEAD = 12;
const BOOK_TYPES = new Set(['book', 'edited-book', 'reference-book', 'monograph']);
const PREPRINT_VENUE = /\b(?:pre[ -]?prints?|arxiv|biorxiv|medrxiv|chemrxiv|ssrn|research square|techrxiv|europe pmc preprints)\b/iu;
const RUSSIAN_PREPRINT = /(?<!\p{L})препринт(?:ы)?(?!\p{L})/iu;
const TRUNCATED_AUTHORS = /(?:\.{3}|…|\bet\s+al\.?|(?<!\p{L})и\s+др\.?)\s*$/iu;
const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾';
const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎';
const SCRIPT_CHARACTERS = '0123456789+-=()';
const TEX_SYMBOLS = { le: '≤', ge: '≥', neq: '≠', pm: '±', mp: '∓', cdot: '·', infty: '∞' };
const CHEMICAL_ELEMENTS = new Set(('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr ' +
  'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt ' +
  'Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' '));

function text(value) {
  return typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : '';
}

function array(value) {
  return Array.isArray(value) ? value : [];
}

function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/giu, (entity, name) => {
    if (name[0] !== '#') {
      return Object.hasOwn(namedEntities, name) ? namedEntities[name] : entity;
    }
    const hex = name[1].toLowerCase() === 'x';
    const point = parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)
      ? String.fromCodePoint(point)
      : entity;
  });
}

function scriptText(value, alphabet, marker) {
  const visible = decodeEntities(value).trim();
  if (/^[0-9+\-=()]+$/.test(visible)) {
    return Array.from(visible, (character) => alphabet[SCRIPT_CHARACTERS.indexOf(character)]).join('');
  }
  return marker + '(' + visible + ')';
}

function renderSimpleTex(value) {
  return value.replace(/\$([^$]+)\$/gu, (original, formula) => {
    if (!/[\\^_=]/u.test(formula)) {
      return original;
    }
    const math = formula
      .replace(/\\(?:mathrm|mathit|text)\{([^{}]+)\}/gu, '$1')
      .replace(/\\([a-z]+)\b/giu, (command, name) => {
        if (Object.hasOwn(TEX_SYMBOLS, name)) {
          return TEX_SYMBOLS[name];
        }
        return Object.hasOwn(namedEntities, name) ? namedEntities[name] : command;
      })
      .replace(/([_^])\{([\p{L}\p{N}+\-=]+)\}/gu, '$1$2');
    if (/[\\{}]/u.test(math)) {
      return original;
    }
    return math.replace(/([_^])([0-9]+)/gu, (_, marker, number) =>
      scriptText(number, marker === '^' ? SUPERSCRIPTS : SUBSCRIPTS, marker));
  });
}

function plainTitle(value) {
  // Crossref titles can contain JATS inline markup and straightforward MathML.
  const markup = (typeof value === 'string' ? value : '')
    .replace(/<(?:[\w-]+:)?annotation(?:-xml)?\b[^>]*>[\s\S]*?<\/(?:[\w-]+:)?annotation(?:-xml)?>/gi, '')
    .replace(/<\/?(?:jats:)?(?:i|b|em|strong|italic|bold|sc|small-caps|monospace|underline|inline-formula)\b[^>]*>/gi, '')
    .replace(/<(?:[\w-]+:)?(msubsup|msub|msup|mfrac|msqrt)\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?\1>/gi, (match, kind, body) => {
      const leaf = /<(?:[\w-]+:)?(mi|mn|mo)\b[^>]*>([^<]*)<\/(?:[\w-]+:)?\1>/gi;
      const children = Array.from(body.matchAll(leaf), (part) => part[2]);
      if (body.replace(leaf, '').trim()) {
        return match;
      }
      const [base, script, upper] = children;
      const operator = kind.toLowerCase();
      if (operator === 'msqrt' && children.length) {
        return '√(' + children.join('') + ')';
      }
      if (operator === 'msubsup' && children.length === 3) {
        return base + scriptText(script, SUBSCRIPTS, '_') + scriptText(upper, SUPERSCRIPTS, '^');
      }
      if (children.length !== 2 || operator === 'msubsup' || operator === 'msqrt') {
        return match;
      }
      if (operator === 'mfrac') {
        return base + '/' + script;
      }
      return base + (operator === 'msup'
        ? scriptText(script, SUPERSCRIPTS, '^')
        : scriptText(script, SUBSCRIPTS, '_'));
    })
    .replace(/<(?:[\w-]+:)?(sup|sub)\b[^>]*>([^<]*)<\/(?:[\w-]+:)?\1>/gi, (_, kind, script) =>
      kind.toLowerCase() === 'sup' ? scriptText(script, SUPERSCRIPTS, '^') : scriptText(script, SUBSCRIPTS, '_'))
    .replace(/<\/?(?:(?:mml|mathml):)?(?:math|mrow|mi|mo|mn|mtext|semantics)\b[^>]*>/gi, '');
  return text(renderSimpleTex(decodeEntities(markup)));
}

function foldLatin(value) {
  return value.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC');
}

function titleKey(value) {
  return value
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾]+/gu, (run) =>
      '^' + Array.from(run, (character) => SCRIPT_CHARACTERS[SUPERSCRIPTS.indexOf(character)]).join(''))
    .replace(/[₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎]+/gu, (run) =>
      '_' + Array.from(run, (character) => SCRIPT_CHARACTERS[SUBSCRIPTS.indexOf(character)]).join(''))
    .normalize('NFKC')
    .replace(/[‐‑‒–−]/gu, '-')
    .replace(/[‘’]/gu, "'")
    .replace(/[“”]/gu, '"')
    .replace(/[\u200b\u2061\u2062\u2063]/gu, '')
    .replace(/\s*([+\-=<>±×÷/\\^_≤≥])\s*/gu, '$1')
    .replace(/\.(?=\s*$)/u, '')
    .replace(/[\p{L}\p{M}\p{N}_]+/gu, (token, offset, key) => {
      const elements = token.match(/[A-Z][a-z]?/g) ?? [];
      const formula = /^(?:[A-Z][a-z]?(?:_?\d+)?){1,8}$/.test(token) &&
        (elements.length > 1 || /\d/u.test(token)) && elements.every((element) => CHEMICAL_ELEMENTS.has(element));
      if (formula) {
        return token.replace(/_/g, '');
      }
      const adjacent = (key[offset - 1] ?? '') + (key[offset + token.length] ?? '');
      if (token.length === 1 && /^[a-z]$/i.test(token) && /[=+^<>−]/u.test(adjacent)) {
        return token;
      }
      return token.toLowerCase();
    })
    .trim();
}

function relaxedTitle(value) {
  return foldLatin(value).replace(/(?<=\p{L}{2})[.,:;](?=\s)/gu, '').replace(/"/g, '');
}

function words(value) {
  return foldLatin(value.normalize('NFKC').toLowerCase())
    .replace(/['’]/gu, '')
    .match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
}

function readVisibleAuthors(value) {
  const truncated = TRUNCATED_AUTHORS.test(value);
  const names = value.replace(TRUNCATED_AUTHORS, '')
    .split(/[,;]+/u)
    .map(text)
    .filter(Boolean);
  if (truncated && /^\p{L}\.?$/u.test(names.at(-1) ?? '')) {
    names.pop();
  }
  return names;
}

function givenNameMatch(visible, given) {
  return visible.length > 0 && given.length > 0 && (
    (visible.length === 1 && visible[0] === given.map((part) => Array.from(part)[0]).join('')) ||
    (visible.length <= given.length && visible.every((part, index) =>
      part === given[index] || (Array.from(part).length === 1 && given[index].startsWith(part))))
  );
}

function matchesAuthor(visible, author) {
  const name = words(visible);
  const family = words(text(author?.family));
  const given = words(text(author?.given));
  if (!name.length) {
    return false;
  }
  if (!family.length || !given.length) {
    return name.join(' ') === words(text(author?.name) || text(author?.family)).join(' ');
  }
  const suffix = words(text(author.suffix)).join(' ');
  if (suffix && name.at(-1) === suffix) {
    name.pop();
  }
  const familyName = family.join(' ');
  return (
    (name.slice(-family.length).join(' ') === familyName && givenNameMatch(name.slice(0, -family.length), given)) ||
    (name.slice(0, family.length).join(' ') === familyName && givenNameMatch(name.slice(family.length), given))
  );
}

function yearOf(date) {
  const year = date?.['date-parts']?.[0]?.[0];
  return Number.isInteger(year) && year >= 1000 && year <= 2999 ? year : null;
}

function workYears(work) {
  const issue = work['journal-issue'];
  return {
    posted: yearOf(work.posted),
    online: yearOf(work['published-online']),
    print: yearOf(work['published-print']),
    issue: yearOf(issue?.['published-print']) ?? yearOf(issue?.published) ??
      yearOf(issue?.['published-online']) ?? yearOf(issue?.issued),
    published: yearOf(work.published),
    issued: yearOf(work.issued),
  };
}

function venues(work, isPosted) {
  const containers = [...array(work['container-title']), ...array(work['short-container-title'])];
  const repositories = [...array(work.institution).map((entry) => entry?.name), work['group-title']];
  if (isPosted) {
    return [...repositories, ...containers];
  }
  if (work.type === 'proceedings-article') {
    const names = [...containers, work.event?.name];
    // Scholar can omit IEEE's leading year and "Conference on" from an
    // acronym-qualified venue. Keep the full venue name and acronym together.
    const aliases = names.map((name) => plainTitle(name)
      .match(/^(?:\d{4} )?IEEE Conference on (.+ \([A-Z][A-Z0-9-]+\))$/u)?.[1]);
    return [...names, ...aliases];
  }
  return BOOK_TYPES.has(work.type) ? [...containers, work.publisher] : containers;
}

function venueMatches(publication, venue, posted) {
  const expected = words(plainTitle(venue));
  const actual = words(publication);
  if (!expected.length || !expected.every((word, index) => word === actual[index])) {
    return false;
  }
  // A row typically appends volume, issue and pagination after the venue.
  const next = actual[expected.length];
  return !next || /^(?:[a-zа-я]?\d|vol$|volume$|issue$|no$|pp?$|том$|т$|вып$|номер$|с$|стр$)/u.test(next) ||
    (posted && /^(?:preprints?|препринты?|doi|arxiv)$/u.test(next));
}

function scoreWork(row, work) {
  if (!work || typeof work !== 'object') {
    return null;
  }
  const titles = array(work.title).map(plainTitle).filter(Boolean);
  const subtitle = plainTitle(array(work.subtitle)[0]);
  const combined = titles.map((title) => subtitle ? title + ': ' + subtitle : title);
  const candidateKeys = [...titles, ...combined].map(titleKey);
  const exactTitle = candidateKeys.includes(row.title);
  const normalizedMatch = candidateKeys.some((title) => relaxedTitle(title) === relaxedTitle(row.title));
  if (!exactTitle && !normalizedMatch) {
    return null;
  }

  const posted = work.type === 'posted-content';
  if ((row.preprint && !posted) || (row.publication && !row.preprint && posted)) {
    return null;
  }
  // A designated edited volume may appear on its editor's profile under the editor's name.
  const authors = array(work.author).length || !['edited-book', 'reference-book'].includes(work.type)
    ? array(work.author)
    : array(work.editor);
  if (row.authors.length && authors.length &&
      !row.authors.every((name, index) => matchesAuthor(name, authors[index]))) {
    return null;
  }
  const authorMatch = row.authors.length > 0 && authors.length >= row.authors.length;
  const names = venues(work, posted).filter((name) => text(name));
  const venueMatch = names.some((venue) => venueMatches(row.publication, venue, posted));
  const genericPreprint = /^(?:pre[ -]?prints?|препринты?)$/iu.test(row.publication);
  if (row.publication && names.length && !venueMatch && !genericPreprint) {
    return null;
  }
  const years = workYears(work);
  const availableYears = Object.values(years).filter(Boolean);
  const yearMatch = availableYears.includes(row.year);
  if (row.year && availableYears.length && !yearMatch) {
    return null;
  }

  const score = (exactTitle ? 55 : 50) + (authorMatch ? 22 : 0) +
    (venueMatch ? 13 : 0) + (yearMatch ? 10 : 0);
  const doi = text(work.DOI);
  const validDoi = /^10\.\d{4,9}\/\S+$/u.test(doi) ? doi : '';
  const title = [...combined, ...titles].find((candidate) => titleKey(candidate) === row.title) ?? titles[0];
  return { work, score, doi: validDoi, title, years, posted, authorMatch, venueMatch, yearMatch };
}

function formatAuthor(author) {
  return text(author?.name) ||
    [text(author?.given), text(author?.family), text(author?.suffix)].filter(Boolean).join(' ');
}

function creators(values) {
  return array(values).flatMap((value) => {
    const literal = text(value?.name);
    const given = text(value?.given);
    const family = text(value?.family);
    const suffix = text(value?.suffix);
    if (literal || (!family && given)) {
      return [{ literal: literal || given }];
    }
    return family ? [{ family, ...(given && { given }), ...(suffix && { suffix }) }] : [];
  });
}

function publicationUrl(value) {
  const url = URL.parse(text(value));
  return url && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
}

function enrichedMetadata({ work, score, doi, title, years, posted }) {
  const repository = array(work.institution).map((institution) => text(institution?.name)).find(Boolean);
  const container = plainTitle(array(work['container-title'])[0]);
  const isJournal = text(work.type).startsWith('journal-');
  const issue = work['journal-issue'];
  return {
    status: 'success',
    confidence: score,
    metadata: {
      title,
      authors: array(work.author).map(formatAuthor).filter(Boolean),
      creators: creators(work.author),
      editors: creators(work.editor),
      doi,
      journal: isJournal ? container : '',
      container: !posted && !isJournal ? container : '',
      repository: posted ? repository || text(work['group-title']) || container : '',
      type: text(work.subtype) || text(work.type),
      publicationType: BOOK_TYPES.has(work.type) ? 'book'
        : posted && work.subtype === 'preprint' ? 'preprint' : text(work.type),
      publisher: plainTitle(work.publisher),
      publisherPlace: text(work['publisher-location']),
      event: plainTitle(work.event?.name),
      eventPlace: text(work.event?.location),
      isbn: array(work.ISBN).map(text).find(Boolean),
      issn: array(work.ISSN).map(text).find(Boolean),
      language: text(work.language),
      url: publicationUrl(work.URL),
      volume: text(work.volume) || text(issue?.volume) || text(issue?.['journal-volume']?.volume),
      issue: text(work.issue) || text(issue?.issue),
      pages: text(work.page),
      articleNumber: text(work['article-number']),
      year: (posted ? years.posted : years.issue ?? years.print) ??
        years.published ?? years.issued ?? years.online,
      onlineYear: years.online,
      issueYear: years.issue,
      printYear: years.print,
      postedYear: years.posted,
    },
  };
}

export function firstVisibleAuthors(value) {
  return readVisibleAuthors(value).slice(0, 2).join(' ');
}

export function crossrefRequestUrl(publication, contact = '') {
  const url = new URL('https://api.crossref.org/works');
  const query = [
    [publication.title, 350],
    [firstVisibleAuthors(publication.authors), 120],
    [publication.publication, 160],
    [publication.year, 4],
  ].map(([value, limit]) => Array.from(value).slice(0, limit).join('')).filter(Boolean);
  url.searchParams.set('query.bibliographic', query.join(' '));
  url.searchParams.set('rows', '10');
  if (contact) {
    url.searchParams.set('mailto', contact);
  }
  return url;
}

export function findMatch(publication, works) {
  const year = /^\d{4}$/u.test(publication.year) ? Number(publication.year) : null;
  const row = {
    title: titleKey(renderSimpleTex(publication.title)),
    authors: readVisibleAuthors(publication.authors),
    publication: publication.publication,
    preprint: PREPRINT_VENUE.test(publication.publication) || RUSSIAN_PREPRINT.test(publication.publication),
    year,
  };
  const candidates = works.map((work) => scoreWork(row, work)).filter(Boolean)
    .sort((left, right) => right.score - left.score);
  const best = candidates[0];
  if (!best || best.score < MINIMUM_SCORE || !best.authorMatch ||
      (!best.venueMatch && !best.yearMatch)) {
    return { status: 'no-match', reason: 'low-confidence' };
  }

  const rival = candidates.find((other) =>
    other !== best && (!best.doi || other.doi.toLowerCase() !== best.doi.toLowerCase()));
  if (rival && best.score - rival.score < MINIMUM_LEAD) {
    return { status: 'no-match', reason: 'ambiguous' };
  }
  if (!best.doi) {
    return { status: 'no-match', reason: 'missing-doi' };
  }
  return enrichedMetadata(best);
}
