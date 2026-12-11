const citations = (() => {
  const formats = {
    apa: 'APA 7th edition',
    mla: 'MLA 9th edition',
    chicago: 'Chicago 18th edition (author-date)',
    harvard: 'Harvard (Cite Them Right, 12th edition)',
    gost: 'GOST R 7.0.5–2008',
    bib: 'BibTeX',
    ris: 'RIS',
  };

  const types = {
    'journal-article': { csl: 'article-journal', bib: 'article', ris: 'JOUR' },
    'proceedings-article': { csl: 'paper-conference', bib: 'inproceedings', ris: 'CONF' },
    book: { csl: 'book', bib: 'book', ris: 'BOOK' },
    'book-chapter': { csl: 'chapter', bib: 'incollection', ris: 'CHAP' },
    preprint: { csl: 'article', bib: 'unpublished', ris: 'UNPD' },
    other: { csl: 'document', bib: 'misc', ris: 'GEN' },
  };

  function fromMetadata(scholar, matched) {
    if (matched) {
      const type = Object.hasOwn(types, matched.publicationType) ? matched.publicationType : 'other';
      return { ...matched, type, authors: matched.creators, venue: matched.journal || matched.container };
    }
    // Scholar publishes initials and a potentially truncated author list.
    const truncation = /(?:\.{3}|…|\bet\s+al\.?|(?<!\p{L})и\s+др\.?)\s*$/iu;
    const names = scholar.authors.replace(truncation, '').split(/[,;]+/u)
      .map((name) => name.trim()).filter(Boolean);
    if (truncation.test(scholar.authors) && /^\p{L}\.?$/u.test(names.at(-1) ?? '')) {
      names.pop();
    }
    const arxiv = /^arXiv(?:\s+preprint\s+arXiv)?\s*:\s*((?:\d{4}\.\d{4,5}|[a-z.-]+\/\d{7})(?:v\d+)?)(?=$|[\s,.])/iu
      .exec(scholar.publication);
    return {
      title: scholar.title,
      authors: names.map((literal) => ({ literal })),
      venue: arxiv ? undefined : scholar.publication,
      repository: arxiv ? 'arXiv' : undefined,
      articleNumber: arxiv ? 'arXiv:' + arxiv[1] : undefined,
      year: /^\d{4}$/u.test(scholar.year) ? Number(scholar.year) : undefined,
      type: arxiv ? 'preprint' : 'other',
    };
  }

  function doiLink(doi) {
    return doi ? 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/') : '';
  }

  function toCsl(record) {
    const preprint = record.type === 'preprint';
    const article = record.type === 'journal-article';
    return {
      id: 'publication',
      type: types[record.type].csl,
      title: record.title,
      author: record.authors,
      editor: record.editors,
      issued: record.year ? { 'date-parts': [[record.year]] } : undefined,
      'container-title': record.venue,
      'event-title': record.event,
      'event-place': record.eventPlace,
      publisher: record.repository || record.publisher,
      'publisher-place': record.publisherPlace,
      genre: preprint ? 'Preprint' : undefined,
      volume: record.volume,
      issue: record.issue,
      page: record.pages,
      number: preprint || article ? record.articleNumber : undefined,
      DOI: record.doi,
      URL: record.url,
      ISBN: record.isbn,
      ISSN: record.issn,
      language: record.language,
    };
  }

  const texCharacters = {
    '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '&': '\\&',
    '%': '\\%', '$': '\\$', '#': '\\#', '_': '\\_',
    '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
  };

  function escapeBib(value) {
    return String(value).replace(/[\\{}&%$#_~^]/gu, (character) => texCharacters[character]);
  }

  function bibNames(names) {
    return names?.map(({ literal, given, family, suffix }) => {
      if (literal || !given) {
        return '{' + escapeBib(literal || [family, suffix].filter(Boolean).join(', ')) + '}';
      }
      return [family, suffix, given].filter(Boolean).map((part) =>
        escapeBib(part).replace(/\band\b|,/giu, (value) => '{' + value + '}')).join(', ');
    }).join(' and ');
  }

  function bibtex(record, key) {
    const article = record.type === 'journal-article';
    const contained = ['proceedings-article', 'book-chapter'].includes(record.type);
    const preprint = record.type === 'preprint';
    const fields = {
      title: record.title && '{' + escapeBib(record.title) + '}',
      author: bibNames(record.authors),
      editor: bibNames(record.editors),
      year: record.year,
      journal: article ? record.venue : undefined,
      booktitle: contained ? record.venue : undefined,
      publisher: record.publisher,
      address: record.publisherPlace,
      volume: record.volume,
      number: record.issue,
      pages: record.pages?.replace(/([\p{L}\p{N}])\s*[-–—]\s*(?=[\p{L}\p{N}])/gu, '$1--'),
      eid: article ? record.articleNumber : undefined,
      isbn: record.isbn,
      issn: record.issn,
      language: record.language,
      note: preprint ? ['Preprint', record.repository, record.articleNumber].filter(Boolean).join(', ')
        : record.type === 'other' ? record.venue : undefined,
      doi: record.doi,
      url: record.url,
    };
    const entries = Object.entries(fields).filter(([, value]) => value).map(([field, value]) => {
      const rendered = ['title', 'author', 'editor'].includes(field) ? value : escapeBib(value);
      return '  ' + field + ' = {' + rendered + '}';
    });
    return '@' + types[record.type].bib + '{' + key + ',\n' + entries.join(',\n') + '\n}\n';
  }

  function ris(record) {
    const conference = record.type === 'proceedings-article';
    const preprint = record.type === 'preprint';
    const pageRange = /^([\p{L}\p{N}]+)\s*[-–—]+\s*([\p{L}\p{N}]+)$/u;
    const [firstPage, lastPage] = pageRange.exec(record.pages ?? '')?.slice(1) ?? [record.pages];
    const names = (tag, creators) => (creators ?? []).map(({ literal, family, given, suffix }) =>
      [tag, literal || [family, [given, suffix].filter(Boolean).join(', ')].filter(Boolean).join(', ')]);
    const fields = [
      ['TY', types[record.type].ris],
      ['TI', record.title],
      ...names('AU', record.authors),
      ...names(record.type === 'book' ? 'A3' : 'A2', record.editors),
      [conference ? 'C3' : 'T2', record.venue],
      ['PY', record.year],
      ['VL', record.volume],
      ['IS', record.issue],
      ['SP', firstPage || (!preprint ? record.articleNumber : undefined)],
      ['EP', lastPage],
      ['C7', firstPage ? record.articleNumber : undefined],
      ['CY', conference ? record.eventPlace : record.publisherPlace],
      ['C1', conference ? record.publisherPlace : undefined],
      ['T2', conference ? record.event : undefined],
      ['PB', record.publisher],
      ['M3', preprint ? 'Preprint' : undefined],
      ['DB', record.repository],
      ['AN', preprint ? record.articleNumber : undefined],
      ['SN', record.isbn || record.issn],
      ['LA', record.language],
      ['DO', record.doi],
      ['UR', record.url],
    ];
    return fields.filter(([, value]) => value)
      .map(([tag, value]) => tag + '  - ' + String(value).replace(/[\n\r\u0085\u2028\u2029]+/gu, ' '))
      .concat('ER  - ', '').join('\r\n');
  }

  function citationKey(record) {
    const first = record.authors[0];
    const source = [first?.family || first?.literal, record.year, record.title]
      .filter(Boolean).join('-');
    // A stable suffix distinguishes titles that produce the same ASCII filename.
    let hash = 2166136261;
    for (const character of record.doi || source) {
      hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
    }
    const stem = source.normalize('NFKD').replace(/\p{M}/gu, '')
      .replace(/[^a-z0-9]+/giu, '-').slice(0, 68).replace(/^-+|-+$/gu, '').toLowerCase();
    return (stem || 'publication') + '-' + (hash >>> 0).toString(36);
  }

  function exportFile(record, format) {
    const key = citationKey(record);
    return {
      filename: key + '.' + format,
      text: format === 'bib' ? bibtex(record, key) : ris(record),
    };
  }

  return { formats, fromMetadata, doiLink, toCsl, exportFile };
})();
