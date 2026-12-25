# Changelog

All notable changes to BlueSec Authenticator (`dsh-authenticator`) are recorded
here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and releases use [Semantic Versioning](https://semver.org/).

## [0.2.1] - 2026-12-25

### Changed

- Support DSH `0.4.0-alpha.1`. The `engines.dsh` requirement is now
  `>=0.3.0-rc.3 <0.5.0`, covering DSH 0.3.x and 0.4.x with an upper bound
  below 0.5.0.
- Verified plugin loading and Client slot registration (`main` and
  `sidebar.panellist`) on DSH Web `0.4.0-alpha.1`. Vault, backup, panel and
  locale identifiers are unchanged.

## [0.2.0] - 2026-12-17

### Added

- Account groups, notes and group filters; full-text local search across
  services, accounts, notes and groups.
- Local geometric service icons, explicit icon selection and six theme-token
  avatar color palettes.
- Card and compact account views, account/service/custom sorting and a
  keyboard-accessible order dialog with pinned boundaries.
- Backup status bar with last-export time, content fingerprint and reminders
  when accounts have changed since the last export.
- Blob Worker QR decoding with request matching, lifecycle cleanup and local
  fallback for unsupported, blocked or failing workers.
- Keyboard shortcuts (`/`, `N`, `Escape` in search), modal focus restoration and
  narrower-screen layout refinements.
- Formal package metadata, MIT license, security policy and publishing guides.

### Fixed

- A tab that missed a vault change now rejects stale unlocks, password changes
  and backup downloads. Returning tabs recheck the revision and manual lock marker.
- Account and service sorting use separate primary fields. Reorder controls
  identify the account, and write controls indicate when a save is in progress.
- Discover cards use localized titles and include the brand and common Chinese
  search terms. The release check verifies relative links against the npm file list.
- Pasting a QR screenshot works from any add-account tab, including clipboard
  `files` and `items`, with a dedicated message for non-TOTP QR content.
- Round-dot QR images use a bounded robust decoding retry for still images;
  FIDO/Passkey QR codes show a dedicated non-TOTP explanation.

### Changed

- Final package, repository and npm name is `dsh-authenticator`; the installed
  plugin title remains **BlueSec Authenticator / 蓝秒验证器**.
- Backup wording distinguishes an export request from a confirmed saved file.
- New vaults hide codes by default. Existing vaults keep their saved preference.
- Vault and backup passwords now require at least 6 characters instead of 12;
  short or predictable choices show an advisory hint.
- Switching DSH panels keeps this page's unlocked session in memory until
  idle expiry, manual lock, leaving the page or plugin unload.
- Releases are prepared for English and Chinese marketplaces with the same
  package version and encrypted storage compatibility.

### Compatibility

- Browser vault database remains `dsh-totp-v1`; DS01/BS01 envelopes are
  unchanged. Existing accounts and backups from local `dsh-totp` 0.1.0/0.2.0
  builds remain readable.
- UI panel and locale namespace intentionally stay `dsh-totp` so upgrades keep
  existing panel selection and strings discoverable.
- Legacy data defaults to cards and account sorting with no backup record until
  the first export.

## [0.1.0] - 2026-12-17

### Added

- Initial local DSH TOTP authenticator with QR/paste/URL/manual enrollment,
  SHA1/SHA256/SHA512, 6–8 digits and custom periods.
- AES-256-GCM vault and encrypted BlueSec BS01 backup/restore.

### Fixed

- Safe preview-before-replace recovery, explicit same-name/key replacement,
  synchronized manual lock, period-bound clipboard feedback, instant masking,
  URI issuer compatibility and Unicode-aware password checks.

[0.2.1]: https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.2.1
[0.2.0]: https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.2.0
[0.1.0]: https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.1.0
