# Third-party dependencies

Scholar Quick Cite source is distributed under AGPL-3.0-or-later. The bundled styles and locales retain their separate license and attribution.

| Dependency | Version or revision | License |
| --- | --- | --- |
| citeproc-js | npm `citeproc@2.5.0` | Bundled under the AGPL-3.0-or-later option from its upstream source and license notice. |
| Citation Style Language styles | `df0f8b62d64dccc09ccf4ce1a315ebd5c475310b` | CC BY-SA 3.0 Unported. |
| Citation Style Language English locales | `1d8cae8dcf374f0afc637d4b2085ccba99efde97` | CC BY-SA 3.0 Unported. |
| Playwright for Python | `1.65.3` | Apache-2.0, used for tests only. Its Python dependencies and Chromium test browser are installed separately. |
| greenlet | `3.5.6` in the verified environment | MIT AND PSF-2.0, installed as a Playwright dependency for tests. |

The [upstream citeproc-js project](https://github.com/Juris-M/citeproc-js) distributes the processor with no runtime package dependencies. The local copy differs from the npm source only at its final export statement, adapted from CommonJS to an ES module for the Manifest V3 worker. The upstream copyright notice and dual-license terms are in [vendor/CITEPROC-NOTICE.txt](vendor/CITEPROC-NOTICE.txt). The GNU license text is in [LICENSE](LICENSE). The npm package metadata says AGPL-1.0, while its source and LICENSE explicitly grant AGPL version 3 or later.

The [pinned CSL styles](https://github.com/citation-style-language/styles/tree/df0f8b62d64dccc09ccf4ce1a315ebd5c475310b) are `apa.csl` (APA 7), `modern-language-association.csl` (MLA 9), `chicago-author-date.csl` (Chicago 18 author-date), and `harvard-cite-them-right.csl` (Cite Them Right 12). The [pinned locales](https://github.com/citation-style-language/locales/tree/1d8cae8dcf374f0afc637d4b2085ccba99efde97) are `locales-en-US.xml` and `locales-en-GB.xml`. The original four styles and two English locales are included unmodified under [vendor/csl](vendor/csl) with their embedded author and contributor credits. See [CC BY-SA 3.0](vendor/CC-BY-SA-3.0.txt).

The Russian locale `locales-ru-RU.xml` is included unmodified from the same pinned locale revision. The derivative `gost-r-7-0-5-2008-sqc.csl` is adapted from the pinned [Russian GOST numeric style by Maxim Yurkin and Andrew Voynov](https://github.com/citation-style-language/styles/blob/df0f8b62d64dccc09ccf4ce1a315ebd5c475310b/gost-r-7-0-5-2008-numeric.csl) under CC BY-SA 3.0. It removes single-entry bibliography numbering and truncation, includes DOI, avoids a dangling access label, and supports explicit English and Russian localization. Vendor file hashes are recorded in [vendor/SHA256SUMS](vendor/SHA256SUMS).

## Alternatives evaluated

- [Citation.js](https://citation.js.org/) provides CSL formatting through citeproc-js and plugins for ingesting or converting many reference formats. This extension already has a small Crossref and Scholar data model, so it uses citeproc-js directly for bibliography formatting and small UTF-8 exporters for BibTeX and RIS.
- The [CSL repository](https://github.com/citation-style-language/styles) supplies maintained styles, including several Harvard variants. This extension explicitly uses Cite Them Right 12th edition so that “Harvard” identifies a specific ruleset.
- Zotero's public [RIS translator](https://github.com/zotero/translators/blob/master/RIS.js) and [BibTeX translator](https://github.com/zotero/translators/blob/master/BibTeX.js) were used to verify import field and type mappings. The extension ships its own exporters and includes no Zotero translator code.
