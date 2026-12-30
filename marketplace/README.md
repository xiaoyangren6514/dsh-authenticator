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
index to a staging version before that exact npm version is available. The
repository index is prepared for version `0.2.3`; its `publishTimestamp` is
replaced with the actual registry time after publishing. For each release:

1. Publish the new version to npm as `dsh-authenticator`.
2. Set `publishTimestamp` to the actual registry publication time of that version
   (replace any preliminary staging timestamp). See the
   [release guide](../docs/PUBLISHING.md) for the registry query.
3. From the project root, run `npm run check:market` with `DSH_INSTALL_DIR`
   set to the installed DSH CLI directory. This validates the index, exact
   install target and 26 Discover searches without modifying a profile.
4. Open **Plugins → Discover → Manage index sources…**, add the HTTPS URL and
   confirm the localized title appears, searches for `BlueSec`, `蓝秒验证器`,
   `mfa`, `2fa`, `totp`, `动态验证码` and `两步验证` return it, and install it.

The live Pages index may lag behind the repository index until `main` is
pushed and Pages finishes building. Deploy `main` and re-verify the live index
before claiming it is updated. Keep `publishTimestamp` in sync with the registry
time and repeat these checks for every release.
