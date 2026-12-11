# Public publication benchmark

The corpus contains 63 publicly identifiable publications across physical and life sciences, computer science, economics, language and mathematics. It includes journal articles, conference papers, books, chapters, preprints, Cyrillic and Spanish titles, longer author lists and missing metadata. Four controls cover arXiv versions and historical books with no expected Crossref DOI match for the specific version or edition.

`cases.jsonl` records a public source URL, a simulated Scholar row, and the expected bibliographic values where known. For the 59 Crossref cases the label is a separately retrieved public DOI deposit, with title and visible author initials transcribed into the short row. The source pages for the four controls are Project Gutenberg and arXiv. The input uses realistic truncation but is constructed from public records. It does not collect or automate Google Scholar profiles.

`crossref-responses.jsonl` captures candidate order from the public Crossref search endpoint on 2026-12-10. Only matcher fields are kept, with author and editor entries limited to name parts. Offline replay makes no network request. Use a current Node.js version with built-in fetch and support for ES modules and `URL.parse` (for example, Node 24 or later).

```sh
node benchmark/run.mjs > /tmp/sqc-benchmark-report.json
```

To refresh from the live Crossref endpoint, use `node benchmark/run.mjs --refresh`. It sends one request at a time and waits at least 1.2 seconds between requests. An HTTP error stops the refresh and keeps the previous capture. Compare results with the same frozen case file and record the collection date. DOI and publisher metadata may change over time. [Crossref public pool access and limits](https://www.crossref.org/documentation/retrieve-metadata/rest-api/access-and-authentication)

## Measured run

| Check | Result |
| --- | --- |
| Correct Crossref DOI | 53 of 59 expected |
| Wrong accepted matches | 0 of 53 accepted |
| Correct abstentions | 4 of 4 controls |
| Unresolved total | 10 of 63, including 6 missed Crossref works and all 4 controls |
| Ambiguous outcomes | 0 in the final run. A Phase 3 regression fixture independently exercises this state. |
| Title, full author order, year and venue | 53 of 53 each among correctly matched records |
| Deposited conference names | 10 of 10 applicable correctly matched records |
| Citation rendering and export checks | 441 of 441 across all 63 inputs, including partial records |

The 441 checks are six bibliography render and available-year checks plus a structured BibTeX/RIS check per input. They check that output is usable and metadata survives the pipeline. Independent format assertions are in the browser regression tests and use hand-authored expected references. The record labels and candidate lists share a provider for most rows, which favors internal agreement over independently measured bibliographic accuracy. Metadata deposited by publishers can still be incomplete or inaccurate. The corpus is neither a representative Scholar sample nor certification of citation-style compliance.
