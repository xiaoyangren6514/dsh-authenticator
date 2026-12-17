# BlueSec plugin marketplace feed

This directory is a deployable static source for the DSH plugin market
(index format 1). Publish `index.json` and `icon.svg` together over HTTPS with
no redirects. For example, GitHub Pages or any static object store can serve
this directory unchanged.

The prepared source URL for the documented repository is:

```text
https://xiaoyangren6514.github.io/dsh-authenticator/marketplace/index.json
```

That URL becomes live only after the repository is pushed and Pages is enabled.
Before making the index live:

1. Publish version `0.2.0` to npm as `dsh-authenticator`.
2. Replace `publishTimestamp` (`1797483084`, the preparation timestamp) with
   the actual registry publication time in Unix seconds for `0.2.0`. See the
   [release guide](../docs/PUBLISHING.md) for the registry query.
3. From the project root, run `npm run check:market` with `DSH_INSTALL_DIR`
   set to the installed DSH CLI directory. This validates the index, exact
   install target and 26 Discover searches without modifying a profile.
4. Open **Plugins → Discover → Manage index sources…**, add the HTTPS URL and
   confirm the localized title appears, searches for `BlueSec`, `蓝秒验证器`,
   `mfa`, `2fa`, `totp`, `动态验证码` and `两步验证` return it, and install it.

The prepared index is a staging artifact: installing from it before the npm
publication exists will fail at the package registry. Do not claim the package
is published until `npm view dsh-authenticator@0.2.0` and a fresh DSH install
succeed.
