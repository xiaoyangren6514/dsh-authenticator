# Publishing BlueSec Authenticator 0.2.3

This guide covers the source release, npm package and optional Discover index.
Keep the index offline until the exact npm version is available. See the
[acceptance record](acceptance.md) for the checks completed on the candidate.

## Final identity

| Item | Value |
|---|---|
| npm and GitHub repository | `dsh-authenticator` |
| version | `0.2.3` |
| author | `fly <longquankey@126.com>` |
| license | MIT (`LICENSE`) |
| homepage / repository | `https://github.com/xiaoyangren6514/dsh-authenticator` |
| local Git remote `origin` | `git@github.com:xiaoyangren6514/dsh-authenticator.git` |
| Chinese title | 蓝秒验证器 |
| English title | BlueSec Authenticator |
| DSH compatibility | `>=0.3.0-rc.3 <0.5.0-0` |
| marketplace keywords | 31 entries shared by `package.json` and `marketplace/index.json`, including brand names and Chinese search phrases |
| persistent storage identifiers | package-independent `dsh-totp-v1` IndexedDB, `dsh-totp` panel/locale id, DS01/BS01 envelopes |

The package was renamed from the unpublished local name `dsh-totp` to
`dsh-authenticator`. Package-independent runtime storage identifiers did not
change, so accounts created in earlier local builds remain readable after the
new package is installed. Do not rename `dsh-totp-v1` in future releases
without a migration plan.

## Completed in the repository

- [x] Public package metadata, license, author, repository links and npm
  publish configuration.
- [x] Local Git `origin` configured to
   `git@github.com:xiaoyangren6514/dsh-authenticator.git` and corresponding
   `git+https://…` repository metadata in the npm manifest.
- [x] English primary README and Chinese README, changelog, security policy,
  contributing guide and GitHub Actions CI.
- [x] Localized DSH plugin descriptions with MFA/2FA/TOTP keywords and
  single-image detail documents (`docs/DETAIL.md`, `docs/DETAIL.zh.md`).
- [x] Self-contained, text-free feature illustration `docs/preview.svg`
  (with a 2x raster `docs/preview.png` for directories that require PNG) and
  matching marketplace icon.
- [x] Native DSH market index under `marketplace/` with declared category,
  labels, searchable keywords and the registry publication timestamp.
- [x] Automated release metadata checks, validation of packed resources and
  relative links, and a DSH Discover search check for 26 queries.

## Release order

Complete the preflight and the browser checklist before tagging a release.

1. Confirm the public GitHub repository is reachable at the configured
   `origin` (`git@github.com:xiaoyangren6514/dsh-authenticator.git`); if using a
   different owner/name, update the remote and the links in `package.json`,
   README files, SECURITY/CHANGELOG and `marketplace/index.json` first.
2. Use the description and topics in [the listing](marketplace-listing.md).
   Limit compatibility claims to standard TOTP enrollment. Enable private
   vulnerability reporting in the repository security settings.
3. Push the reviewed `main` branch, confirm it is the default, and create
   and push tag `v0.2.3` at the reviewed commit.
4. Sign in to npm (`npm login`, then `npm whoami`), publish with
   `npm publish --access public`. The `prepublishOnly` hook runs `npm run check`
   (rebuild and automated tests). Never commit an npm token.
5. Verify `npm view dsh-authenticator@0.2.3` shows the correct description,
   keywords, license, repository and tarball. Test installing the published
   package from a clean DSH test profile.
6. Read the actual `0.2.3` timestamp with `npm view dsh-authenticator time --json --registry=https://registry.npmjs.org/`.
   Convert the registry's ISO time to Unix seconds using `Math.floor(Date.parse(iso) / 1000)`.
   Replace the preliminary `publishTimestamp` in `marketplace/index.json` and rerun
   `npm run check:market`. Commit the index update separately. Serve the index
   and sibling icon over HTTPS at the [documented paths](../marketplace/README.md).
7. Add the HTTPS index URL in **Plugins → Discover → Manage index sources…**.
   Verify searches `mfa`, `2fa`, `totp`, `验证器`, `动态口令` and install from
   the index on a clean profile.
8. For external plugin directories, submit the repository/npm package and the
   copy in [marketplace-listing.md](marketplace-listing.md). Keep the single-image
   DSH detail document. Use synthetic accounts for any additional screenshots.
9. Create a GitHub release for tag `v0.2.3` and attach the verified
   `dist/dsh-authenticator-0.2.3.tgz`, `dist/dsh-authenticator-0.2.3.zip` and
   `dist/SHA256SUMS.txt`.

Discover requires the optional **Custom plugin indexes** bundle and a configured
source. An npm publication alone does not configure a source for DSH users.

## Release preflight

Run from a clean checkout. `check:market` uses `DSH_INSTALL_DIR` from a DSH
shell or the absolute directory of the installed `@deepseek-ai/dsh` CLI package.
It uses the search module shipped with the installed DSH (verified with `0.4.1-alpha.1`). Recheck its location
when upgrading DSH. No account or profile changes are required for this check.

```sh
npm ci --ignore-scripts
npm run check
npm run check:market
npm audit --audit-level=moderate
npm pack --dry-run --ignore-scripts
git status --short
```

Build the release assets at the tagged commit. Verify that the local tarball's
SHA-1 matches `npm view dsh-authenticator@0.2.3 dist.shasum` before attaching it.

```sh
mkdir -p dist
npm pack --ignore-scripts --pack-destination dist
git archive --format=zip --prefix=dsh-authenticator/ -o dist/dsh-authenticator-0.2.3.zip v0.2.3
sha256sum dist/dsh-authenticator-0.2.3.tgz dist/dsh-authenticator-0.2.3.zip > dist/SHA256SUMS.txt
sha256sum -c dist/SHA256SUMS.txt
```
