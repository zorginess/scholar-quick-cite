<img src="docs/assets/logo.svg" alt="Scholar Quick Cite logo" width="88" height="88">

# Scholar Quick Cite

**Built by a researcher, for researchers.**

Copy citations directly from Google Scholar author profiles. Open **Cite** below a publication to preview a reference, copy its DOI, download a citation file, or save a matched work to Zotero Desktop.

Free and open source. No accounts, ads, or tracking. The project is independent of Google, Google Scholar, and Zotero.

| Citation preview | GOST in Russian |
| --- | --- |
| ![Actual citation dialog showing APA, Zotero, and exports on a demo author profile](docs/assets/citation-dialog.png) | ![Actual citation dialog showing a Russian GOST bibliography entry on a demo author profile](docs/assets/gost-dialog.png) |

The screenshots show the running extension in Chromium with local demonstration records and simulated Crossref responses.

## Install in Chrome

1. From this repository’s **Releases** tab, download the extension ZIP and its SHA-256 file from the same release. Extract the ZIP.
2. In Chrome 137 or later, open `chrome://extensions`, turn on **Developer mode**, and choose **Load unpacked**.
3. Select the extracted folder containing `manifest.json`. Open or refresh a Google Scholar author profile and click **Cite** under a publication.

For a source checkout, load the repository root in step 3. After updating an unpacked installation, select **Reload** on the Extensions page and refresh Scholar. [Chrome’s unpacked installation guide](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)

## Citation formats

- APA 7th edition, MLA 9th edition, and Chicago 18th edition author-date
- Harvard Cite Them Right 12th edition
- GOST R 7.0.5–2008 in English or Russian
- UTF-8 BibTeX and RIS, as previews and downloadable files

The GOST selector changes reference terms and preserves the source language and spelling of publication metadata. The extension uses a single-entry adaptation of the upstream numeric CSL style. It omits list numbering, retains available author surnames, and includes deposited DOIs. The tests cover common reference examples. Specialized sources and full standards validation remain outside that coverage. [GOST reference standard and examples](https://lib.susu.ru/wp-content/uploads/2022/11/gost7.0.5-2008.pdf) · [Style attribution](THIRD_PARTY_NOTICES.md)

## Zotero

For direct saving, open **Zotero Desktop 10 or later**. In **Settings → Advanced**, enable **Allow other applications on this computer to communicate with Zotero**. Open a supported, high-confidence Crossref match, select **Save to Zotero…**, review the title, and approve the Chrome localhost and Zotero write prompts when shown. The record goes to **My Library**. The Zotero Connector is optional.

For older versions or file-based workflows, download **BibTeX** or **RIS**, then choose **File → Import → A file** in Zotero. Zotero also accepts raw citation data through **File → Import from Clipboard**. [Zotero Local API](https://www.zotero.org/support/dev/web_api/v3/local_api) · [Zotero file import](https://www.zotero.org/support/kb/importing_standardized_formats)

## Privacy and limitations

- A **Cite** click may send a limited bibliographic query to Crossref. Successful matches can be cached on the device for up to 30 days. Citation rendering, clipboard writes, and file generation run locally.
- Direct Zotero saving uses optional localhost access and Zotero’s own write authorization. Its duplicate check compares normalized DOIs in the personal library and can stop if a consistent scan cannot be completed.
- Scholar may provide abbreviated or incomplete authors. High-confidence Crossref matches use the deposited author list and original order. Otherwise, the extension uses visible Scholar fields and omits missing details.
- Verify complex notation and incomplete references against the source. Zotero may import preprints from plain BibTeX or RIS as manuscripts. Direct saving uses the native Preprint type.

[Privacy policy](PRIVACY.md) · [Security policy](SECURITY.md) · [Metadata evaluation](METADATA_SOURCES.md)

## Enjoying Scholar Quick Cite?

- [⭐ Star on GitHub](https://github.com/zorginess/scholar-quick-cite)

## Report a bug or suggest an improvement

On GitHub, choose **Bug report** or **Feature request**. Include the extension and browser versions and concise reproduction steps. Use public example records where possible and redact private profile, library, or credential details. [Project issues](https://github.com/zorginess/scholar-quick-cite/issues) · [Private security reporting instructions](SECURITY.md)

## License and development

The project is licensed under [AGPL-3.0-or-later](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for bundled licenses and attribution.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
python -m unittest discover -s tests -v
```

[Changelog](CHANGELOG.md) · [Validation benchmark](benchmark/README.md) · [Release and acceptance instructions](RELEASE.md) · [Official distribution policy](OFFICIAL_DISTRIBUTION.md)
