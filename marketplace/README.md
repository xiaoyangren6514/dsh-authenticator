# BlueSec plugin marketplace feed

This directory is a deployable static source for the DSH plugin market
(index format 1). Publish `index.json` and `icon.svg` together over HTTPS with
no redirects. For example, GitHub Pages or any static object store can serve
this directory unchanged.

The live source URL for the documented repository is:

```text
https://xiaoyangren6514.github.io/dsh-authenticator/marketplace/index.json
```

It is served by GitHub Pages from `main` (`/` path, `marketplace/` directory).
Keep it pointing to the latest published npm package; do not update the `main`
index to a staging version before that exact npm version is available. For
`0.2.2`:

1. Publish version `0.2.2` to npm as `dsh-authenticator`.
2. `publishTimestamp` is the actual registry publication time of `0.2.2`.
   Replace the preliminary staging timestamp with the registry time. See the
   [release guide](../docs/PUBLISHING.md) for the registry query.
3. From the project root, run `npm run check:market` with `DSH_INSTALL_DIR`
   set to the installed DSH CLI directory. This validates the index, exact
   install target and 26 Discover searches without modifying a profile.
4. Open **Plugins → Discover → Manage index sources…**, add the HTTPS URL and
   confirm the localized title appears, searches for `BlueSec`, `蓝秒验证器`,
   `mfa`, `2fa`, `totp`, `动态验证码` and `两步验证` return it, and install it.

The live index was verified on 2026-12-25: `npm view dsh-authenticator@0.2.1`
resolves, the Pages JSON and icon match the repository, and DSH's official
parser accepts the index with install target `dsh-authenticator@0.2.1` and
`publishTimestamp: 1798158223`. Before updating the index for a later release,
keep `publishTimestamp` in sync with the registry time and repeat these checks.
