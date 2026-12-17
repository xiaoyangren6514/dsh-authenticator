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
   the actual publish time in Unix seconds, e.g. `date -u +%s`.
3. Run the official DSH index validator against the final JSON. The local QA
   command used for this preparation is recorded in `docs/acceptance.md`.
4. Open **Plugins → Discover → Manage index sources…**, add the HTTPS URL and
   confirm `dsh-authenticator` appears, searches for `mfa`, `2fa`, `totp`,
   `验证器` and `动态口令` all return it, and installation succeeds.

The prepared index is a staging artifact: installing from it before the npm
publication exists will fail at the package registry. Do not claim the package
is published until `npm view dsh-authenticator@0.2.0` and a fresh DSH install
succeed.
