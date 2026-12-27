# Contributing

Thank you for improving BlueSec Authenticator.

## Development

Use Node.js 22 or newer and DSH `>=0.3.0-rc.3 <0.5.0-0` (0.3.x and 0.4.x including prereleases; `0.5.0` prereleases are excluded).

```sh
npm ci --ignore-scripts
npm run build
npm test
npm pack --dry-run
```

For release work in the source repository, see the [maintainer guide](https://github.com/xiaoyangren6514/dsh-authenticator/blob/main/docs/PUBLISHING.md).
With `DSH_INSTALL_DIR` set to the DSH CLI package directory, run `npm run check:market`
to verify the local index with DSH's own Discover reader and search engine.

Never test with production authentication seeds, recovery codes or personal
vault backups. Use the public RFC test values and generated temporary accounts.

## Pull requests

- Keep vault format compatibility unless a migration and tests are included.
- Add regression tests for clipboard, lock, restore, backup and validation
  changes.
- Keep all UI strings localized in `src/strings.js` and `locale/*.json`.
- Do not introduce network calls, remote icons, telemetry or tools that expose
  secrets to models.
- Run `npm run check` and describe any validation that remained manual because
  an authenticated DSH browser was unavailable.

## Reporting security issues

Follow [SECURITY.md](SECURITY.md) instead of opening a public issue with
exploit details or real credentials.
