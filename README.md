# Scholar Quick Cite

Scholar Quick Cite is a Manifest V3 extension that adds a small blue **Cite** button below each publication on a Google Scholar author profile. The popup immediately shows the Scholar title, authors, publication, year, and article detail URL. Clicking **Cite** also looks up the publication in Crossref. When the match is strong, the popup displays the source, confidence score, and the deposited metadata, including all available authors, DOI, journal, volume, issue, pages, and publication year. Press **Escape**, click **Close**, or click outside the preview to dismiss it.

## Load the unpacked extension on macOS

1. Open Google Chrome 137 or later.
2. Enter `chrome://extensions` in the address bar and press **Return**.
3. Turn on **Developer mode** in the upper-right corner.
4. Click **Load unpacked**. In the folder picker, press **Command–Shift–G**, enter the path to your `scholar-quick-cite` folder, and press **Return**.
5. Select the folder containing `manifest.json`. Check that **Scholar Quick Cite** appears and is enabled.
6. Open a researcher’s profile on `https://scholar.google.com/citations?user=…`. If the profile was already open, reload it. Click **Cite** below a publication to open the preview.
7. After editing or updating the extension, click **Reload** on its card in `chrome://extensions` and refresh the author profile tab. Phase 2 adds access to `https://api.crossref.org` and local extension storage.

For screenshots of the Extensions page, see [Chrome’s guide to loading unpacked extensions](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked).

## Run the automated tests

From the repository root with Python 3.11 or later, run

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
python -m unittest discover -s tests -v
```

Playwright loads the unpacked extension in headless Chromium, serves local Scholar HTML fixtures, and intercepts Crossref requests from the extension service worker. Phase 1 tests cover the profile interface and existing interactions. Phase 2 tests cover the matching decisions, worker requests, popup states, caching, and rate-limit handling with mocked responses.

## Crossref lookup

- A Manifest V3 service worker sends a bibliographic query containing the title, up to two visible author names, publication text, and year. It queries only Crossref and only on a user-initiated **Cite** click. Successful matches are cached in local storage for up to 30 days, with a maximum of 200 entries. Identical in-flight lookups share one request.
- The matcher compares the first ten Crossref results. It awards up to 55 points for the normalized title, 22 for compatible displayed authors in order, 13 for the journal or repository, and 10 for a matching deposited year. A match needs a valid DOI, at least 85 points, author evidence, venue or year evidence, and a lead of at least 12 points over any similarly plausible record with a different DOI. The score is a heuristic on a 100-point scale.
- The matcher uses Scholar’s visible author prefix, normalizes Unicode and common title markup, and checks a Scholar year against the dates Crossref provides. The popup prefers the deposited issue or print year for a journal article and the posted year for a preprint. It lists deposited online, issue, print, and posted years separately when present.
- Requests use Crossref’s public pool by default, with one lookup in flight and at least 1.1 seconds between request starts. The worker honors `Retry-After` for HTTP 429 and 503 and waits for another user click before trying again. Maintainers can set `CROSSREF_CONTACT` in `background.js` to a real public contact email to use Crossref’s recommended polite pool. Crossref receives that address as the `mailto` parameter. [Crossref access and authentication](https://www.crossref.org/documentation/retrieve-metadata/rest-api/access-and-authentication/)

## Scope and limitations

- The content script runs on author publication lists at `https://scholar.google.com/citations` and reads the visible profile rows. It makes no requests to Scholar.
- Crossref enrichment depends on deposited metadata and the quality of the visible Scholar fields. Works indexed elsewhere, heavily abbreviated titles or venues, and complex formula markup may yield no match. Missing fields display as **Unavailable**. Ambiguous, low-confidence, and missing-DOI candidates stay unresolved.
- Phase 1 was manually verified on live Scholar in Chromium and Google Chrome. Phase 2 was tested with mocked Crossref responses. Citation formatting is outside this phase.
