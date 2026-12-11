---
layout: default
title: Privacy policy
permalink: /privacy.html
---
# Scholar Quick Cite privacy policy

Version 1.0.0

Scholar Quick Cite reads the visible publication rows on Google Scholar author profile pages. The extension works without an account, subscription, analytics, advertising, or a project backend.

| When | Destination | Data and purpose |
| --- | --- | --- |
| You click **Cite** on a publication without a valid cached match | `https://api.crossref.org/works` | A bibliographic query containing a limited title, up to two visible author names, publication or venue text, and year, where present. Crossref uses this query to find candidates. The request identifies the extension and version. A maintainer may configure a public contact email for Crossref's polite pool. |
| You confirm **Save to Zotero** and grant localhost access | `http://localhost:23119/api/` | The extension checks DOI fields in pages of your personal Zotero library, asks Zotero for write authorization, and sends the selected bibliographic record to the running desktop app. The extension compares results in memory. Zotero may sync a saved item according to your own Zotero settings. |
| You explicitly follow a DOI or an enabled project link | The DOI resolver or the configured external site | Your browser opens the destination, which may receive normal browser network information such as your IP address. The extension sends no publication fields to the About-page links and suppresses the referrer on these navigations. |

Crossref receives no Scholar profile URL, cookies or referrer from the extension. Crossref is a separate service and can see your network address and bibliographic query. Page browsing and Scholar's own requests are managed by Chrome and Scholar. [Crossref privacy policy](https://www.crossref.org/privacy/)

Successful Crossref matches are eligible for reuse for up to 30 days in a local cache limited to 200 entries. The cache key contains the normalized query inputs. Expired entries are ignored and pruned on the next successful cache write. Chrome removes extension storage when the extension is uninstalled. A rate-limit timestamp may be kept in browser-session storage. The selected Zotero record is temporarily held in extension memory for the confirmation tab. Zotero keys are used only during the write and are kept out of persistent extension storage.

Zotero's duplicate-check responses can include other bibliographic fields from the personal library. The extension discards them locally after each check.

Citation rendering, clipboard writing, and BibTeX or RIS generation run locally. Copy and download actions occur when you click the corresponding control. Files and copied text are managed by Chrome and your operating system after the action.

Scholar Quick Cite uses and transfers information it receives from Google in accordance with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including its Limited Use requirements.
