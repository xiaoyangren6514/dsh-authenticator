# Changelog

All notable changes to BlueSec Authenticator (`dsh-authenticator`) are recorded
here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and releases use [Semantic Versioning](https://semver.org/).

## [0.2.0] - 2026-12-17

### Added

- Account groups, notes and group filters; full-text local search across
  services, accounts, notes and groups.
- Local geometric service icons, explicit icon selection and six theme-token
  avatar color palettes.
- Card and compact account views, name/service/custom sorting and a
  keyboard-accessible order dialog with pinned boundaries.
- Backup status bar with last-export time, content fingerprint and reminders
  when accounts have changed since the last export.
- Blob Worker QR decoding with request matching, lifecycle cleanup and local
  fallback for unsupported, blocked or failing workers.
- Keyboard shortcuts (`/`, `N`, `Escape` in search), modal focus restoration and
  narrower-screen layout refinements.
- Formal package metadata, MIT license, security policy and publishing guides.

### Changed

- Final package, repository and npm name is `dsh-authenticator`; the installed
  plugin title remains **BlueSec Authenticator / 蓝秒验证器**.
- Backup wording distinguishes an export request from a confirmed saved file.
- Releases are prepared for English and Chinese marketplaces with the same
  package version and encrypted storage compatibility.

### Compatibility

- Browser vault database remains `dsh-totp-v1`; DS01/BS01 envelopes are
  unchanged. Existing accounts and backups from local `dsh-totp` 0.1.0/0.2.0
  builds remain readable.
- UI panel and locale namespace intentionally stay `dsh-totp` so upgrades keep
  existing panel selection and strings discoverable.
- New optional account and vault fields are absent in legacy data and default
  to cards/name sorting with no backup record until the first export.

## [0.1.0] - 2026-12-17

### Added

- Initial local DSH TOTP authenticator with QR/paste/URL/manual enrollment,
  SHA1/SHA256/SHA512, 6–8 digits and custom periods.
- AES-256-GCM vault and encrypted BlueSec BS01 backup/restore.

### Fixed

- Safe preview-before-replace recovery, explicit same-name/key replacement,
  synchronized manual lock, period-bound clipboard feedback, instant masking,
  URI issuer compatibility and Unicode-aware password checks.

[0.2.0]: https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.2.0
[0.1.0]: https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.1.0
