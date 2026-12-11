# Chrome Web Store submission worksheet

## Listing

**Name**

Scholar Quick Cite

**Short description**

Copy and export citations from Google Scholar author profiles.

**Detailed description**

Scholar Quick Cite adds a **Cite** button beneath publications on Google Scholar author profiles. Preview and copy a bibliography entry, download a reference file, or copy the DOI when one is available.

- APA 7, MLA 9, Chicago 18 author-date, Harvard Cite Them Right 12, and GOST R 7.0.5–2008 with English and Russian reference terms
- UTF-8 BibTeX and RIS previews and downloads
- Expandable publication metadata and Crossref match status
- Optional direct saving to Zotero Desktop 10 or later with local authorization

The extension is free and open source, with no accounts, advertising, or tracking. Clicking **Cite** may send a bibliographic query to Crossref. Successful results can be cached locally. If you choose to save to Zotero, the extension connects to the Zotero desktop app on your computer.

Scholar Quick Cite is independent of Google, Google Scholar, and Zotero.

## Upload assets

| Field | File | Dimensions |
| --- | --- | --- |
| Production package | [scholar-quick-cite-1.0.0.zip](dist/scholar-quick-cite-1.0.0.zip) | Manifest V3 |
| Release checksum for verification | [scholar-quick-cite-1.0.0.zip.sha256](dist/scholar-quick-cite-1.0.0.zip.sha256) | SHA-256 |
| Store icon, included in ZIP | [icon-128.png](assets/icon-128.png) | 128 × 128 PNG, transparent padding |
| Screenshot 1 | [citation-dialog.png](docs/assets/citation-dialog.png) | 1280 × 800 PNG |
| Screenshot 2 | [gost-dialog.png](docs/assets/gost-dialog.png) | 1280 × 800 PNG |
| Small promo tile | [promo-small.png](release-assets/promo-small.png) | 440 × 280 PNG |
| Marquee promo tile | [promo-marquee.png](release-assets/promo-marquee.png) | 1400 × 560 PNG |

The two screenshots were captured from the running extension in Chromium on a local demo profile with simulated Crossref responses. The promotional tiles use original project artwork. Chrome’s current image guide requires the packaged 128 × 128 icon and at least one screenshot. Both optional promotional sizes are supplied. [Official image specifications](https://developer.chrome.com/docs/webstore/images) · [Listing fields](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)

## Privacy practices fields

**Single purpose**

Create, copy, export, and save bibliographic references for publications listed on Google Scholar author profiles.

| Manifest access | Justification |
| --- | --- |
| Content script access to `https://scholar.google.com/citations?*` | Places the Cite button on supported public author profiles and reads the visible publication fields needed to construct a citation. |
| Required host `https://api.crossref.org/*` | Looks up bibliographic metadata when a user clicks Cite. Only the bibliographic query is sent, with no Scholar profile URL, cookies, or referrer. |
| `storage` | Stores successful Crossref matches on the device and temporary rate-limit state so repeated actions use fewer requests. |
| Optional host `http://localhost/*` | Prompts for access when the user chooses direct Zotero saving. The extension connects only to the documented Zotero API at localhost port 23119. Chrome grants host-level access. |

**Remote code**

No. JavaScript, citation styles, and locale assets are bundled in the ZIP. Crossref responses are bibliographic data.

**Data usage**

Disclose website content because on-demand lookup transmits selected public publication fields. Disclose author names as personally identifiable information where the dashboard category covers names. Explain that those names belong to authors of the selected publication and form part of the bibliographic query, rather than identifying the extension user. The runtime reads a selected row after a Cite click. It does not collect browsing history, track interactions, or send Scholar profile URLs. Zotero bibliographic records travel only to the user’s loopback Zotero service. There are no sale or transfer for advertising, creditworthiness, or uses unrelated to the single purpose. Review the live dashboard categories and confirm the Limited Use declarations against the published policy.

**Privacy policy URL**

Use the verified HTTPS GitHub Pages URL ending in `/privacy.html` once live. The policy text is in [PRIVACY.md](PRIVACY.md). [Chrome privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [Chrome User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies)

## Draft and Unlisted distribution

1. After approval, open the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole/), choose **New item**, and upload the checksum-verified v1.0.0 ZIP. Keep the item in draft while filling the forms.
2. In **Store listing**, use the description and verified image assets above. Set **Homepage URL** to `https://zorginess.github.io/scholar-quick-cite/` after deployment and **Support URL** to `https://github.com/zorginess/scholar-quick-cite/issues`. Verify both in the listing preview. [Chrome listing documentation](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)
3. In **Privacy**, enter the single purpose, permission justifications, data disclosures, and the deployed policy URL `https://zorginess.github.io/scholar-quick-cite/privacy.html`. In **Test instructions**, add the reviewer steps below.
4. In **Distribution**, select **Unlisted** and confirm free distribution and intended regions. Anyone with the Store URL can install the approved Unlisted item, and it goes through the standard review. Preview the saved draft before requesting approval to submit. [Chrome distribution documentation](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution)
5. After submission is approved by the maintainer, choose **Submit for review**. In the confirmation dialog, clear the checkbox for publishing automatically after review. After Google approves it, verify the saved visibility and publish only at the agreed time. Google gives staged items 30 days to be published before they return to draft. [Chrome publishing guide](https://developer.chrome.com/docs/webstore/publish)

## Reviewer instructions

1. Open a public Google Scholar author profile at `https://scholar.google.com/citations?user=…` in Chrome. If you open Scholar’s search results first, follow the author link to the publications list. The extension shows Cite below each listed work. No extension account or test credentials are required.
2. On a public profile containing **Deep Residual Learning for Image Recognition** by Kaiming He and colleagues, try the conference publication. Its publisher DOI is `10.1109/CVPR.2016.90`. Use a Scholar row that names the CVPR venue for the published version. If Crossref declines a match, the preview and file exports still work with visible fields. [Public conference citation](https://openaccess.thecvf.com/content_cvpr_2016/html/He_Deep_Residual_Learning_CVPR_2016_paper.html)
3. Select a citation format and choose **Copy citation**. Try the separate **BibTeX** and **RIS** download buttons and **Copy DOI** where available. GOST has an English and Russian terminology selector. Press Escape to close.
4. For optional direct saving, use a disposable profile in Zotero Desktop 10 or later. Enable **Allow other applications on this computer to communicate with Zotero** in **Settings → Advanced**. In the Cite dialog for a high-confidence supported match, click **Save to Zotero…**, then **Save to Zotero** in the extension tab. Grant the optional Chrome localhost permission and approve the local Zotero prompt. The item appears in **My Library**. Repeat to check duplicate handling. Zotero Connector is optional.
5. If Zotero is unavailable, use the downloaded files, or use Zotero’s **File → Import** to verify compatibility. The browser-side features continue to work independently.

The Test instructions tab may become editable after the draft item is first created.
