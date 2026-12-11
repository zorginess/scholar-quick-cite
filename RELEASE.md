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

Two v1.0.0 builds matched byte for byte, and release and vendor checksums verified. The current release audit passed. Earlier release preparation also reproduced the offline 63-case benchmark and found no matching secrets in its Gitleaks scan. The Chromium regression suite uses local fixtures. Regular Chrome on live Scholar and the first-time Zotero permission and import flows remain manual acceptance checks.

Use the [acceptance record](RELEASE_ACCEPTANCE.md) to record the exact build, observations, and any failed checks before publishing.

## Manual acceptance in regular Chrome

1. Extract the final ZIP and install it using **Load unpacked** in a clean Chrome profile. Verify the icon, version 1.0.0, and extension permissions on `chrome://extensions`.
2. Open a live public Google Scholar author profile. Check that **Cite** appears once per publication after **Show more** and sorting. Open one known published work and one unmatched work. Check Crossref status, DOI navigation and copying, and full available authors in **Detailed metadata**.
3. Switch through all seven formats and both GOST languages. Check original titles, author order, italics and scientific notation. Test rich and plain clipboard paste and inspect both download files. Narrow the window, tab through the two action rows, and test Escape and outside click.
4. From About, activate **Source code** with the keyboard and verify it opens the confirmed GitHub repository. The Chrome Web Store button stays hidden until the official listing URL is verified.
5. In a disposable Zotero Desktop 10+ library, test the first Chrome localhost prompt and Zotero authorization prompt. Save a record, rename it and retry to check duplicate detection by DOI. Test permission refusal, Zotero closed, and file import for both BibTeX and RIS. Use the published DOI example in the [Store worksheet](STORE_LISTING.md#reviewer-instructions).
6. Verify the extracted package matches the checksum and record the Chrome version, Zotero version, and acceptance results. The documented automated browser tests use fixtures and mocked external responses.

## Account and repository setup

1. Use the existing public repository [zorginess/scholar-quick-cite](https://github.com/zorginess/scholar-quick-cite). Enable GitHub 2FA, use a confirmed public Git identity or GitHub no-reply email, and enable GitHub’s email exposure protection. Set the local Git author name and email using your confirmed public values. [GitHub email guidance](https://docs.github.com/en/account-and-profile/concepts/email-addresses)
2. Register the chosen Chrome Web Store publisher account. Complete publisher verification and two-step verification, pay the one-time developer registration fee if the account is new, and choose the publisher name and public support details. Keep account credentials outside the repo. [Chrome developer registration](https://developer.chrome.com/docs/webstore/register) · [Two-step verification](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification)
3. Review the [official distribution policy](OFFICIAL_DISTRIBUTION.md). The About page links to the confirmed GitHub repository. Keep the Chrome Web Store link inactive until its official listing URL is verified.

## Authorized publication commands

Run these only after acceptance and explicit authorization. Enter GitHub credentials only through the GitHub CLI browser flow.

```sh
git switch phase3-citation-engine
python tools/audit_release.py
git add -- .gitignore .github/ISSUE_TEMPLATE \
  README.md CHANGELOG.md LICENSE PRIVACY.md SECURITY.md RELEASE.md RELEASE_ACCEPTANCE.md \
  STORE_LISTING.md OFFICIAL_DISTRIBUTION.md METADATA_SOURCES.md THIRD_PARTY_NOTICES.md \
  manifest.json about.html about.js background.js citation-record.js citation-styles.js \
  content.css content.js crossref-match.js project-links.js zotero-save.html zotero-save.js zotero.js \
  assets benchmark docs release-assets tests tools vendor
git diff --cached --name-status
git diff --cached --check -- . ':(exclude)vendor/**'
git commit -m "Prepare Scholar Quick Cite v1.0.0"
git switch main
git merge --ff-only phase3-citation-engine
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

After pushing `main`, an authorized repository administrator can create the GitHub Pages site from `/docs` using these commands. If Pages is already configured, inspect the current configuration with the GET command before making any change. The equivalent dashboard setting is **Settings → Pages → Deploy from a branch → main → /docs**. [GitHub Pages REST API](https://docs.github.com/en/rest/pages/pages#create-a-github-pages-site)

```sh
gh api --method POST "repos/$sqc_public_repo/pages" --input - <<'JSON'
{"source":{"branch":"main","path":"/docs"}}
JSON
gh api "repos/$sqc_public_repo/pages" --jq '{status, html_url, source}'
```

When GitHub reports a successful build, check the deployed homepage and privacy policy, and open the support link. Use the reported Pages address if it differs from the default below.

```sh
curl -fsSL https://zorginess.github.io/scholar-quick-cite/ -o /dev/null
curl -fsSL https://zorginess.github.io/scholar-quick-cite/privacy.html -o /dev/null
curl -fsSL https://github.com/zorginess/scholar-quick-cite/issues -o /dev/null
```

In repository settings, enable **Private vulnerability reporting** and available secret-scanning and push-protection controls. Protect `main` and `v*` tags with rulesets that allow the authorized maintainer to release. [Private vulnerability reporting](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository)

Build from the clean main branch, verify the result, then create the tag and release.

```sh
git status --short
python tools/package_release.py --output-dir dist
(cd dist && shasum -a 256 -c scholar-quick-cite-1.0.0.zip.sha256)
git tag -a v1.0.0 -m "Scholar Quick Cite v1.0.0"
git push origin refs/tags/v1.0.0
gh release create v1.0.0 \
  dist/scholar-quick-cite-1.0.0.zip dist/scholar-quick-cite-1.0.0.zip.sha256 \
  --repo "$sqc_public_repo" --verify-tag --title "Scholar Quick Cite v1.0.0" \
  --notes "First stable release. See CHANGELOG.md for citation formats, Zotero support, and release details."
```

[GitHub release command](https://cli.github.com/manual/gh_release_create)

Follow the [Chrome Web Store draft and Unlisted distribution steps](STORE_LISTING.md#draft-and-unlisted-distribution). Submission for review and release of the approved item require maintainer approval. Once the official listing exists, record its verified URL and extension ID in the distribution policy.
