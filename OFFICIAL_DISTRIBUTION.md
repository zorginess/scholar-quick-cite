# Official distribution policy

The following public identifiers require confirmation before an official release is announced.

| Identifier | Status |
| --- | --- |
| GitHub repository | [zorginess/scholar-quick-cite](https://github.com/zorginess/scholar-quick-cite) |
| Chrome Web Store listing and extension ID | Pending maintainer confirmation |
| Maintainer or publisher public identity and reporting contact | Pending maintainer confirmation |

The official repository and Chrome Web Store listing should cross-link and identify the same publisher. The official GitHub release should link the matching source commit and publish the SHA-256 checksum of the unpacked release ZIP. GitHub and the Chrome Web Store may distribute artifacts in different formats. Compare the published checksum against the linked ZIP.

Forks and modified redistributions are allowed under AGPL-3.0-or-later. Third-party forks are independent unless the verified maintainer expressly identifies one as an official release. Keep copyright, license and attribution notices. Convey the covered work under the applicable license terms and make Corresponding Source available as required. The AGPL's network-source provision applies to modified versions that support remote interaction. The bundled CSL data retains its separate CC BY-SA 3.0 attribution and share-alike terms. [Project license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

A separate name and logo usage policy can ask independent distributors to identify themselves accurately, label modified builds, and avoid suggesting an endorsement or using the official publisher identity. Adopt such a policy only after confirming ownership and reviewing the branding rights. Preserve truthful attribution and all AGPL rights. The project currently grants software rights through its license and uses this document to explain how official releases will be identified.

## Maintainer controls

1. Secure the GitHub and Chrome Web Store publisher accounts with two-step verification, preferably using passkeys or hardware keys, and store recovery material securely. Use the smallest set of publisher and repository roles needed for releases. [GitHub 2FA](https://docs.github.com/en/authentication/securing-your-account-with-two-factor-authentication-2fa/configuring-two-factor-authentication) · [Chrome publisher 2-Step Verification](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification)
2. Apply rulesets to require checks and reviewed changes on the default branch and to restrict creation, modification and deletion of release tags. Keep the release job's token read-only by default and grant write access only to an explicitly approved release step. [GitHub rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)
3. Enable secret scanning, push protection and private vulnerability reporting where available. Keep private signing materials, `.pem` files, tokens, payout data and recovery credentials outside the repository and release archive. [GitHub secret scanning](https://docs.github.com/en/code-security/secret-scanning/introduction/about-secret-scanning)
4. Pin and review dependencies and CI actions, run the release packager twice, compare SHA-256 values, and publish the checksum next to the exact named archive. Use verified publisher controls for Store uploads. [Release instructions](RELEASE.md)
5. Keep URLs, publisher names, extension IDs and screenshots for suspected impersonation. Report deceptive listings through the Chrome Web Store's reporting controls and use the applicable platform's abuse or intellectual-property channel. Distinguish legitimate forks from misleading claims about affiliation. [Chrome impersonation policy](https://developer.chrome.com/docs/webstore/program-policies/impersonation-and-intellectual-property)

These controls help users identify the intended publisher and verify a release archive. Open-source code and branding cues can still be copied.
