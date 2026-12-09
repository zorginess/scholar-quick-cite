# Scholar Quick Cite

Scholar Quick Cite is a Manifest V3 extension that adds a small blue **Cite** button below each publication’s bibliographic details on a Google Scholar author profile. The button opens an in-page preview of the title, authors, publication, year, and Scholar article detail URL. Press **Escape**, click **Close**, or click anywhere outside the preview to dismiss it.

## Load the unpacked extension on macOS

1. Open Google Chrome 137 or later.
2. Enter `chrome://extensions` in the address bar and press **Return**.
3. Turn on **Developer mode** in the upper-right corner.
4. Click **Load unpacked**. In the folder picker, press **Command–Shift–G**, enter the path to your `scholar-quick-cite` folder, and press **Return**.
5. Select the folder containing `manifest.json`. Check that **Scholar Quick Cite** appears and is enabled.
6. Open a researcher’s profile on `https://scholar.google.com/citations?user=…`. If the profile was already open, reload it. Click **Cite** below a publication to open the preview.
7. After editing the extension, click **Reload** on its card in `chrome://extensions` and refresh the author profile tab.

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

Playwright loads the unpacked extension in headless Chromium. It serves synthetic Scholar profile HTML from `tests/fixtures/` through request interception and blocks external traffic. The suite covers page detection, button placement, metadata extraction and missing values, sorting, **Show more**, list replacement, duplicate prevention, keyboard focus, and popup dismissal. It also verifies that the original article link still works in the fixture.

## Scope and limitations

- The content script is scoped to the HTTPS `scholar.google.com/citations` route. It runs on author publication lists with a `user` parameter, including sorted views. The manifest declares no additional API permissions or host access.
- Extraction depends on Scholar’s profile table markup and the order of its author and publication lines. The preview uses metadata already present in the row. Blank fields and unrecognized detail URLs appear as **Unavailable**. Text may be abbreviated by Scholar.
- The extension makes no network requests. Phase 1 is limited to metadata preview. Crossref and citation formatting are outside its scope.
- Compatibility has been verified against local fixtures only. Live Google Scholar markup, appearance, and behavior remain unverified.
