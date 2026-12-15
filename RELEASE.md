# Publish Scholar Quick Cite v1.0.0

This runbook prepares the first stable release. Publication actions require maintainer approval of the release report, repository owner and name, public publisher identity, and acceptance results.

## Build and validate locally

From the repository root, use the Python environment in [README.md](README.md). Offline benchmark replay requires Node 24 or later.

```sh
python -m unittest discover -s tests -v
node benchmark/run.mjs > "${TMPDIR:-/tmp}/sqc-benchmark-report.json"
python tools/package_release.py --output-dir dist
sqc_recheck="$(mktemp -d)"
python tools/package_release.py --output-dir "$sqc_recheck"
cmp dist/scholar-quick-cite-1.0.0.zip "$sqc_recheck/scholar-quick-cite-1.0.0.zip"
cmp dist/scholar-quick-cite-1.0.0.zip.sha256 "$sqc_recheck/scholar-quick-cite-1.0.0.zip.sha256"
(cd dist && shasum -a 256 -c scholar-quick-cite-1.0.0.zip.sha256)
python tools/audit_release.py
```

The packager includes a fixed set of extension files, upstream license notices, the privacy policy and the 128-pixel icon. Test tools, benchmark data, developer configuration, website sources and promotional assets stay outside the ZIP. The source repository is the corresponding source for the release.

The [acceptance record](RELEASE_ACCEPTANCE.md) identifies the current candidate and records the automated and manual results. The Chromium regression suite uses local fixtures.

For the additional secret scan, run `gitleaks git --redact=100 --log-opts='--branches --tags' .` and `gitleaks dir --redact=100` against a copy of the files intended for publication.

## Manual acceptance in regular Chrome

1. Extract the final ZIP and install it using **Load unpacked** in a clean Chrome profile. Verify the icon, version 1.0.0, and extension permissions on `chrome://extensions`.
2. Open a live public Google Scholar author profile. Check that **Cite** appears once per publication after **Show more** and sorting. Open one known published work and one unmatched work. Check Crossref status, DOI navigation and copying, and full available authors in **Detailed metadata**.
3. Switch through all seven formats and both GOST languages. Check original titles, author order, italics and scientific notation. Test rich and plain clipboard paste and inspect both download files. Narrow the window, tab through the two action rows, and test Escape and outside click.
4. In the citation dialog and on the About page, activate **Star on GitHub** with the keyboard and verify it opens the official repository in a separate tab. Confirm the Chrome rating action is absent from both views and their tab order for this candidate.
5. In a disposable Zotero Desktop 10+ library, test the first Chrome localhost prompt and Zotero authorization prompt. Save a record, rename it and retry to check duplicate detection by DOI. Test permission refusal, Zotero closed, and file import for both BibTeX and RIS. Use the published DOI example in the [Store worksheet](STORE_LISTING.md#reviewer-instructions).
6. Verify the extracted package matches the checksum and record the Chrome version, Zotero version, and acceptance results. The documented automated browser tests use fixtures and mocked external responses.

## Account and repository setup

1. Use the existing public repository [zorginess/scholar-quick-cite](https://github.com/zorginess/scholar-quick-cite). Enable GitHub 2FA, use a confirmed public Git identity or GitHub no-reply email, and enable GitHub’s email exposure protection. Set the local Git author name and email using your confirmed public values. [GitHub email guidance](https://docs.github.com/en/account-and-profile/concepts/email-addresses)
2. Register the chosen Chrome Web Store publisher account. Complete publisher verification and two-step verification, pay the one-time developer registration fee if the account is new, and choose the publisher name and public support details. Keep account credentials outside the repo. [Chrome developer registration](https://developer.chrome.com/docs/webstore/register) · [Two-step verification](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification)
3. Review the [official distribution policy](OFFICIAL_DISTRIBUTION.md). The About page links to the confirmed GitHub repository. Keep the Chrome Web Store link inactive until its official listing URL is verified.

## Authorized publication commands

Run these only after acceptance and explicit authorization. Enter GitHub credentials only through the GitHub CLI browser flow.

```sh
git switch main
python tools/audit_release.py
git add -- about.html background.js content.js content.css README.md CHANGELOG.md RELEASE.md RELEASE_ACCEPTANCE.md \
  docs/index.html docs/style.css docs/assets/about-community-support.png \
  docs/assets/citation-dialog.png docs/assets/gost-dialog.png \
  tests/test_citations.py tests/test_security.py tools/capture_release_assets.py
git diff --cached --name-status
git diff --cached --check
git commit -m "Finish Scholar Quick Cite v1.0.0 release preparation"
python tools/audit_release.py

gh auth login --hostname github.com --git-protocol https --web
gh auth status --hostname github.com
gh auth setup-git
sqc_public_repo=zorginess/scholar-quick-cite
sqc_remote_url="https://github.com/$sqc_public_repo.git"
if git remote get-url origin >/dev/null 2>&1; then
  test "$(git remote get-url origin)" = "$sqc_remote_url" || exit 1
else
  git remote add origin "$sqc_remote_url"
fi
git ls-remote --heads --tags origin
git -c push.followTags=false push --dry-run origin main
git remote -v
git -c push.followTags=false push -u origin main
```

Run commands in order and stop on any error. Inspect the remote refs before pushing. If the dry run reports divergence, inspect the histories before proceeding. Push only the named branch and release tag. Local tool checkpoint refs can contain development snapshots and must stay local.

After pushing `main`, an authorized repository administrator can deploy GitHub Pages from `/docs`. First check whether a site already exists. Use the POST command only if the GET returns HTTP 404. The equivalent dashboard setting is **Settings → Pages → Deploy from a branch → main → /docs**. [GitHub Pages REST API](https://docs.github.com/en/rest/pages/pages#create-a-github-pages-site)

```sh
gh api "repos/$sqc_public_repo/pages" --jq '{status, html_url, source}'
```

```sh
gh api --method POST "repos/$sqc_public_repo/pages" --input - <<'JSON'
{"source":{"branch":"main","path":"/docs"}}
JSON
gh api "repos/$sqc_public_repo/pages" --jq '{status, html_url, source}'
```

When GitHub reports a successful build, check the deployed homepage and privacy policy, and open **Star on GitHub** and the Issues support page. Use the Pages address returned by GitHub.

```sh
curl -fsSL https://zorginess.github.io/scholar-quick-cite/ -o /dev/null
curl -fsSL https://zorginess.github.io/scholar-quick-cite/privacy.html -o /dev/null
curl -fsSL https://github.com/zorginess/scholar-quick-cite/issues -o /dev/null
```

In repository settings, enable **Private vulnerability reporting** and available secret-scanning and push-protection controls. Protect `main` and `v*` tags with rulesets that allow the authorized maintainer to release. [Private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository)

Build from the committed main branch, verify the result against the accepted checksum, then create the tag and release. The original app icon PNG can stay untracked.

```sh
git status --short
git diff --exit-code HEAD --
python tools/package_release.py --output-dir dist
(cd dist && shasum -a 256 -c scholar-quick-cite-1.0.0.zip.sha256)
test "$(cut -d ' ' -f 1 dist/scholar-quick-cite-1.0.0.zip.sha256)" = \
  "f3326352a50aa88fa541c708000c6ea38ba3b190485a00dbea5b5c5e471f7893"
git tag -a v1.0.0 -m "Scholar Quick Cite v1.0.0"
git push origin refs/tags/v1.0.0
gh release create v1.0.0 \
  dist/scholar-quick-cite-1.0.0.zip dist/scholar-quick-cite-1.0.0.zip.sha256 \
  --repo "$sqc_public_repo" --verify-tag --title "Scholar Quick Cite v1.0.0" \
  --notes "First stable release. See CHANGELOG.md for citation formats, Zotero support, and release details."
```

[GitHub release command](https://cli.github.com/manual/gh_release_create)

Follow the [Chrome Web Store draft and Unlisted distribution steps](STORE_LISTING.md#draft-and-unlisted-distribution). Submission for review and release of the approved item require maintainer approval. Once the official listing exists, record its verified URL and extension ID in the distribution policy, add **⭐ Rate on the Chrome Web Store** to the README, and set `chrome_web_store_url` in `docs/_config.yml`. Set `store` in `project-links.js` to the verified listing URL for the next extension build. Keep the published v1.0.0 artifacts tied to their accepted checksum.
