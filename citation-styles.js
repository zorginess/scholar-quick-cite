import CSL from './vendor/citeproc.js';

const styles = {
  apa: 'apa.csl',
  mla: 'modern-language-association.csl',
  chicago: 'chicago-author-date.csl',
  harvard: 'harvard-cite-them-right.csl',
  gost: 'gost-r-7-0-5-2008-sqc.csl',
};
const assets = new Map();
const notation = /\$[^$\n<>]+\$|[\p{L}\p{N}]+(?:[¹²³\u2070-\u209f]+[\p{L}\p{N}]*|[_^](?:\([^()]*\)|[\p{L}\p{N}]+))+/gu;

function readAsset(name) {
  if (!assets.has(name)) {
    assets.set(name, fetch(chrome.runtime.getURL('vendor/csl/' + name))
      .then((response) => {
        if (!response.ok) {
          throw new Error('Could not read bundled CSL data');
        }
        return response.text();
      })
      .catch((error) => {
        assets.delete(name);
        throw error;
      }));
  }
  return assets.get(name);
}

export async function formatCitation(format, item, language) {
  if (!Object.hasOwn(styles, format) || item?.id !== 'publication') {
    return null;
  }
  const locale = format === 'gost' && language === 'ru' ? 'ru-RU' : format === 'harvard' ? 'en-GB' : 'en-US';
  const [style, enUS, selectedLocale] = await Promise.all([
    readAsset(styles[format]), readAsset('locales-en-US.xml'), readAsset('locales-' + locale + '.xml'),
  ]);
  // APA labels article numbers explicitly. Other selected styles use a page/e-locator slot.
  const entry = format !== 'apa' && item.type === 'article-journal' && item.number
    ? { ...item, page: item.page || item.number, number: undefined }
    : { ...item };
  if (format === 'gost' && locale === 'ru-RU' && entry.type === 'article' && entry.genre === 'Preprint') {
    entry.genre = 'Препринт';
  }
  // CSL styles can apply title case. Keep the case of formula and script tokens.
  for (const field of ['title', 'container-title']) {
    if (entry[field]) {
      entry[field] = entry[field].replace(notation, '<span class="nocase">$&</span>');
    }
  }
  const sys = {
    retrieveItem: () => entry,
    retrieveLocale: (requested) => requested === locale ? selectedLocale : enUS,
  };
  const processor = new CSL.Engine(sys, style, locale, format === 'gost');
  processor.updateItems([item.id]);
  processor.setOutputFormat('html');
  const html = processor.makeBibliography()[1][0].trim();
  processor.setOutputFormat('text');
  const text = processor.makeBibliography()[1][0].trim();
  return { html, text };
}
