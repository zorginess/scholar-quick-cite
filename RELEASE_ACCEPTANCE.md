# Scholar Quick Cite v1.0.0 acceptance

The 15 December 2026 production candidate has SHA-256 `f3326352a50aa88fa541c708000c6ea38ba3b190485a00dbea5b5c5e471f7893`.

On 11 December 2026, the maintainer tested Chrome 159.0.8154.58 and Zotero 10.0.10 using the initial candidate `ca03519435b87feeb9efcf961ba5d114aa29c6bc516c76508f2b9237f729bf7c` and the Crossref venue-matching rebuild `1f16d4b444056bb7c018d1f681a1fa90f7342a9706fba2357eee4275e5964baf`. The live observations below came from those builds. The current ZIP adds community support links to the About page and citation dialog.

## Automated results

- All 55 regression tests passed against the extracted ZIP using Chrome for Testing 159.0.8154.6 and Playwright 1.65.3. A separate temporary build verified that a configured **Rate on Chrome** link is keyboard-accessible and opens its validated URL at a 290-pixel viewport.
- Two production builds produced identical ZIP and checksum files. The archive passed its integrity check, all 30 entries matched the working sources, and all vendor checksums verified.
- The offline Crossref replay returned 53 correct DOI matches and zero false matches across 63 cases, with all 441 citation format checks passing.
- The release audit passed. Gitleaks found no secrets in the working files or history reachable from local branches and tags. [OSV](https://google.github.io/osv.dev/api/) returned no matching advisories for citeproc 2.5.0 or the installed Playwright 1.65.3 and greenlet 3.5.6 test dependencies.
- A local Liquid render verified the GitHub Pages rating link is omitted with no listing URL and appears when one is configured.

## Manual results

The confirmed results below apply to the builds tested on 11 December. As of GitHub publication approval on 15 December, manual checks against the final ZIP remain pending.

| Check | Status | Evidence or pass criteria |
| --- | --- | --- |
| Install the exact ZIP in regular Chrome | Pending for the current candidate. | Extract the current checksum-verified ZIP into a clean profile, confirm Chrome’s **Loaded from** path, and check the icon, version, and permissions. The maintainer confirmed the exact installation paths for the two earlier candidates. |
| About page and citation dialog community support | Regular Chrome check pending. | Tab to **Star on GitHub**, press Enter, and confirm the official repository opens in a separate tab from both views. Verify the rating action is absent from both views and the tab order. [About screenshot](docs/assets/about-community-support.png) · [Citation dialog screenshot](docs/assets/citation-dialog.png) |
| Live Scholar integration and journal metadata | Journal metadata verified from the maintainer’s live result. Page behavior pending. | Hinton’s **Deep learning** citation matched the expected author order, title, venue, year, volume, issue, pages, and DOI. The DOI link was present. The match indicator, destination click, **Show more**, and sort behavior still need observations. |
| Conference metadata and a fallback case | Conference fix verified. Live fallback check pending. | After loading the earlier Crossref rebuild, the Scholar CVPR row displayed `10.1109/cvpr.2016.90`. Open an unmatched Scholar row and confirm the citation uses visible fields. The automated regression also checks that a workshop row stays distinct. |
| Citation formats, clipboard and file downloads | APA plain-text copy and both downloaded files verified. | “LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521(7553), 436–444. https://doi.org/10.1038/nature14539” matched the expected citation. Both UTF-8 downloads contained the correct DOI, title, all full author names in order, year, issue, and pages. BibTeX declared `@article` and RIS declared `JOUR`. Rich-text paste and the remaining styles await live checks. |
| First-time Chrome localhost permission and Zotero authorization | Zotero’s first-time prompt and successful save verified in the separate test profile. | The maintainer observed **Allow**, **Always Allow**, and **Deny**, and reported **Saved to Zotero.** after approving the write. A read-only localhost query then found exactly one matching conference paper in **My Library** with the title **Deep Residual Learning for Image Recognition** and DOI `10.1109/cvpr.2016.90`. The initial Chrome localhost prompt was not confirmed. |
| Zotero duplicate and export import | Duplicate detection verified on the earlier Crossref rebuild. File import and refusal paths remain pending. | Retrying the same DOI returned **This DOI already appears on a matching item in My Library.** Test permission refusal and Zotero closed. Import BibTeX and RIS in separate disposable import sessions to check imported item data independently. |
| Keyboard and narrow-window layout | Live check pending. | Tab through both citation action rows, close the dialog with Escape and by clicking outside, and check the layout in a narrow window. |
| Public GitHub support and releases | Public repository verified on 15 December 2026. | GitHub reported no remote branches or tags. Verify the v1.0.0 release and downloadable checksum after publication. |
| GitHub Pages homepage and privacy | Pending deployment. | GitHub reports Pages disabled. After deployment, verify the homepage, **Star on GitHub** link, and privacy policy. The local project and Pages copies of the policy have identical body text. |

## Live references and expected metadata

- **Geoffrey Hinton**. “Deep learning,” by Yann LeCun, Yoshua Bengio, and Geoffrey Hinton, *Nature*, vol. 521, issue 7553, pp. 436–444 (2015), DOI `10.1038/nature14539`. Expected APA text: “LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. *Nature, 521*(7553), 436–444. https://doi.org/10.1038/nature14539” [Scholar profile](https://scholar.google.com/citations?hl=en&user=JicYPdAAAAAJ) · [Nature record](https://www.nature.com/articles/nature14539) · [Crossref record](https://api.crossref.org/works/10.1038/nature14539)
- **Kaiming He**. “Deep Residual Learning for Image Recognition,” by Kaiming He, Xiangyu Zhang, Shaoqing Ren, and Jian Sun, CVPR 2016, pp. 770–778, DOI `10.1109/CVPR.2016.90`. Select a row that identifies the conference version. [Scholar profile](https://scholar.google.com/citations?hl=en&user=DhtAFkwAAAAJ) · [CVF record](https://openaccess.thecvf.com/content_cvpr_2016/html/He_Deep_Residual_Learning_CVPR_2016_paper.html) · [IEEE DOI](https://doi.org/10.1109/CVPR.2016.90)

For the Zotero authorization test, quit any normal Zotero instance before launching the test profile so the extension’s fixed localhost port reaches the disposable library. On macOS, use `/Applications/Zotero.app/Contents/MacOS/zotero -P` to choose or create a test profile, then verify its separate data directory in **Settings → Advanced → Files and Folders**. Leave sync signed out and enable local access only in the test profile. [Zotero profiles](https://www.zotero.org/support/kb/multiple_profiles) · [Local API authorization](https://www.zotero.org/support/dev/web_api/v3/local_api)
