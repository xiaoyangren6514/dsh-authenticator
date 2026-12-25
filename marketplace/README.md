# BlueSec plugin marketplace feed

This directory is a deployable static source for the DSH plugin market
(index format 1). Publish `index.json` and `icon.svg` together over HTTPS with
no redirects. For example, GitHub Pages or any static object store can serve
this directory unchanged.

The live source URL for the documented repository is:

```text
https://xiaoyangren6514.github.io/dsh-authenticator/marketplace/index.json
```

It is served by GitHub Pages from `main` (`/` path, `marketplace/` directory)
and points to the npm package `dsh-authenticator@0.2.1` once that version is
published. For this release:

1. Publish version `0.2.1` to npm as `dsh-authenticator`.
2. `publishTimestamp` is the actual registry publication time of `0.2.1`.
   The committed value (`1798157713`, 2026-12-25T00:15:13Z) is a preliminary
   candidate time; replace it after publication. See the
   [release guide](../docs/PUBLISHING.md) for the registry query.
3. From the project root, run `npm run check:market` with `DSH_INSTALL_DIR`
   set to the installed DSH CLI directory. This validates the index, exact
   install target and 26 Discover searches without modifying a profile.
4. Open **Plugins → Discover → Manage index sources…**, add the HTTPS URL and
   confirm the localized title appears, searches for `BlueSec`, `蓝秒验证器`,
   `mfa`, `2fa`, `totp`, `动态验证码` and `两步验证` return it, and install it.

The 0.2.0 live index was verified on 2026-12-21: `npm view dsh-authenticator@0.2.0`
resolved, the Pages JSON and icon matched the repository, and DSH's official
parser accepted the index with install target `dsh-authenticator@0.2.0`.
Before publishing 0.2.1, keep the updated index offline or leave the 0.2.0
index served until the exact npm version is available. After publication,
verify `npm view dsh-authenticator@0.2.1` resolves, the Pages JSON and icon
match the repository, and DSH's official parser accepts install target
`dsh-authenticator@0.2.1`.
