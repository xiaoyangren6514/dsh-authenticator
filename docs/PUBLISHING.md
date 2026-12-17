# Publishing BlueSec Authenticator 0.2.0

This document separates repository preparation that is already complete from
external actions that require the maintainer's GitHub/npm account. The project
has not been pushed, published to npm, or submitted to an external directory.

## Final identity

| Item | Value |
|---|---|
| npm and GitHub repository | `dsh-authenticator` |
| version | `0.2.0` |
| author | `fly <longquankey@126.com>` |
| license | MIT (`LICENSE`) |
| homepage / repository | `https://github.com/xiaoyangren6514/dsh-authenticator` |
| local Git remote `origin` | `git@github.com:xiaoyangren6514/dsh-authenticator.git` |
| Chinese title | 蓝秒验证器 |
| English title | BlueSec Authenticator |
| DSH compatibility | `^0.3.0-rc.3` |
| marketplace keywords | `MFA`, `2FA`, `TOTP`, `OTP`, `authenticator`, `验证器`, `身份验证器`, `动态口令`, `双因素认证`, `多因素认证`, `二次验证` |
| persistent storage identifiers | package-independent `dsh-totp-v1` IndexedDB, `dsh-totp` panel/locale id, DS01/BS01 envelopes |

The package was renamed from the unpublished local name `dsh-totp` to
`dsh-authenticator`. Package-independent runtime storage identifiers did not
change, so accounts created in earlier local builds remain readable after the
new package is installed. Do not rename `dsh-totp-v1` in future releases
without a migration plan.

## Completed in the repository

- [x] Public package metadata, license, author, repository links and npm
  publish configuration; `private` removed.
- [x] Local Git `origin` configured to
  `git@github.com:xiaoyangren6514/dsh-authenticator.git`; npm manifest follows
  the `dsh-cleanup` convention with `git+https://…` repository metadata.
- [x] English primary README and Chinese README, changelog, security policy,
  contributing guide and GitHub Actions CI.
- [x] Localized DSH plugin descriptions with MFA/2FA/TOTP keywords and
  single-image detail documents (`docs/DETAIL.md`, `docs/DETAIL.zh.md`).
- [x] Self-contained, text-free feature illustration `docs/preview.svg`
  (with a 2x raster `docs/preview.png` for directories that require PNG) and
  matching marketplace icon.
- [x] Native DSH market index staging artifact under `marketplace/` with
  declared category, labels and searchable keywords.
- [x] Automated release metadata checks, official DSH index validation and
  packed-file inspection (see [acceptance.md](acceptance.md)).

## External actions requiring the maintainer

These steps are intentionally **not** executed by the coding agent because they
need the owner's GitHub/npm authentication or an explicit public-release
approval. Run from the project root after reviewing the final diff.

1. Confirm the public GitHub repository is reachable at the configured
   `origin` (`git@github.com:xiaoyangren6514/dsh-authenticator.git`); if using a
   different owner/name, update the remote and the links in `package.json`,
   README files, SECURITY/CHANGELOG and `marketplace/index.json` first.
2. Set repository description and topics:
   `dsh`, `dsh-plugin`, `deepseek-harness`, `authenticator`, `totp`, `2fa`,
   `mfa`, `security`, `privacy`, `local-first`.
3. Push the reviewed `main` branch and create/push tag `v0.2.0`.
4. Sign in to npm (`npm login`, then `npm whoami`), publish with
   `npm publish --access public`. The `prepublishOnly` hook runs `npm run check`
   (rebuild plus 77 automated tests). Never commit an npm token.
5. Verify `npm view dsh-authenticator@0.2.0` shows the correct description,
   keywords, license, repository and tarball. Test installing the published
   package from a clean DSH test profile.
6. Enable GitHub Pages (or another static HTTPS host) for `/marketplace`.
   Replace the staging `publishTimestamp` in `marketplace/index.json` with the
   actual Unix publish time and validate the index again before sharing its URL.
7. Add the HTTPS index URL in **Plugins → Discover → Manage index sources…**.
   Verify searches `mfa`, `2fa`, `totp`, `验证器`, `动态口令` and install from
   the index on a clean profile.
8. For external plugin directories, submit the repository/npm package and the
   copy in [marketplace-listing.md](marketplace-listing.md). Prefer replacing or
   supplementing the illustrative preview with real authenticated screenshots
   after completing the manual UI checklist in [acceptance.md](acceptance.md).
9. Create a GitHub release for tag `v0.2.0` and attach the verified
   `dist/dsh-authenticator-0.2.0.tgz`, `dist/dsh-authenticator-0.2.0.zip` and
   `dist/SHA256SUMS.txt`.

GitHub Pages is optional; any static host serving `marketplace/index.json` and
its sibling `icon.svg` over HTTPS without redirects works. DSH's built-in
Discover tab requires the optional **Custom plugin indexes** bundle and does
not ship an official directory itself. Other directories such as the one shown
in the project discussion choose their own metadata and screenshot formats, so
use the prepared listing copy and repository assets there without assuming
automatic ingestion.

## Release preflight

```sh
npm ci --ignore-scripts
npm run check
npm audit --audit-level=moderate
npm pack --dry-run --ignore-scripts
git status --short
git tag -s v0.2.0 -m "BlueSec Authenticator 0.2.0"   # optional signed tag
```

Do not tag or publish from a dirty working tree. After npm publication, move tag
`v0.2.0` only if the npm artifact and Git commit hash match.
