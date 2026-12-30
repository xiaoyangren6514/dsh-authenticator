# Changelog

All notable changes to BlueSec Authenticator (`dsh-authenticator`) are recorded
here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and releases use [Semantic Versioning](https://semver.org/).

## [0.2.3] - 2026-12-30

### Added

- Optional **Auto-unlock when opening the authenticator** switch in **Security and
  backups**. When enabled, the non-exportable derived key is stored in this browser's
  IndexedDB so reopening the plugin skips the password page. Manual lock, idle expiry and
  cross-tab lock keep the current page locked until refresh or reopen. Disabling the
  switch or erasing the vault removes the stored key; password changes and locked vault
  replacement rotate it. Anyone with access to the browser profile can decrypt while this
  is enabled.

### Fixed

- Keep local account IDs stable across preference-only peer refreshes, local decoding and
  DSH panel switches. Removing an account from an open dialog while another tab changes
  prefs no longer silently keeps it, and editing no longer fails with a self-duplicate.
- Treat deferred preference refreshes as pending work instead of a stale revision.
  Returning to a tab while the restore preview is open or a save/export is in flight keeps
  the vault unlocked; previews stay open and pending preferences apply afterwards.
- Preference writes, including the idle timeout, use the non-locking `prefs` signal. Peer
  idle-timeout changes re-arm the in-memory expiry timer without resetting the idle touch
  time. Resuming from a DSH panel switch applies preference-only changes with the existing
  key and honors a shortened idle deadline before showing accounts. Locked tabs refresh
  their stored revision on preference changes, and a stale unlock retries once against
  the latest revision.
- BlueSec compatibility: notes up to 200 characters with line breaks are accepted;
  surrounding whitespace is ignored for password derivation while legacy local vaults
  still open with their original password; non-string icon values, incompatible icon modes
  and custom display metadata fall back visibly instead of failing the whole backup;
  backup import and export are capped at 5,000 accounts before preview or sealing.
- A manual lock still broadcasts when the lock marker cannot be stored and the current tab
  warns to lock other tabs manually.
- New labels/groups/notes use the stricter BlueSec bidi and control-character rules.
  Older local records and historical backups have legacy-only invisible characters removed
  during normalization where possible, and backup previews disclose how many accounts were
  adjusted.

### Changed

- Removed the test-only `recover` and `readCandidates` vault exports that bypassed scope
  checks; backup tests use `inspectBackupFile`.
- The DSH compatibility evaluator test now runs by default through a pinned
  `@deepseek-ai/dsh-app-boot` dev dependency and covers 0.4.1/0.4.2 prerelease and stable
  versions.
- Corrected the 0.2.2 marketplace publication timestamp and updated compatibility and
  behavior documentation.
- Removed the unused test-only `merge` helper, unused `isIncompleteScope`, unreferenced
  export markers and an obsolete localization key; no runtime behavior change.

## [0.2.2] - 2026-12-27

### Fixed

- Read cross-client BS01 `backupScope` metadata before field validation strips
  unknown fields. `partial` and single `volume` backups can no longer be presented
  as complete vault replacements while locked; `prepareRestore` enforces the same
  guard. Unlocked merges show scope warnings and missing-count/volume metadata,
  and malformed, misplaced or inconsistent scope declarations fail with a clear
  `badScope` message. BS01 file reading supports up to 16 MiB (DSH's own local DS01
  writes and BS01 exports remain capped at 2 MiB).
- External icon identifiers and cross-client display metadata no longer cause
  whole-file `badParams` failures or silent appearance changes: they fall back to
  local automatic icons/names with an explicit preview notice, while secrets,
  algorithm parameters and counts stay strictly validated.
- Switching card/compact layout, changing sort order or clicking the header eye no
  longer forces other unlocked tabs to re-enter their password (`stale`) and lose
  unsaved dialog drafts. Header eye changes are session-local; **Security and
  backups** now holds the persistent default-mask toggle. Preference and backup
  metadata writes send a non-locking `prefs` signal; receivers decrypt IndexedDB
  with their in-memory session key, verify the lock marker and refresh only when
  canonical account signatures match, without extending their idle deadline.
  Account mutations, pin/order changes, password changes and vault replacement or
  erase keep the existing cross-tab lock behavior. Returning tabs also refresh
  missed preference-only revisions in place instead of treating them as stale.
- Add QR decoding watchdogs (6 s for still images, 1.5 s per camera frame), clear
  timers on every resolution path, and add a Cancel button for in-progress image
  scans so a hung worker can never leave the scanner busy forever.
- Tighten the DSH compatibility range from `>=0.3.0-rc.3 <0.5.0` to
  `>=0.3.0-rc.3 <0.5.0-0`. DSH evaluates ranges with `includePrerelease: true`, under
  which `<0.5.0` also matched `0.5.0-alpha`/`0.5.0-rc` prereleases.

### Compatibility

- Verified plugin loading and `main` / `sidebar.panellist` registration on DSH Web
  `0.4.0-rc.1` with Chromium UI flows, and verified the range with DSH's own
  `evaluatePluginCompatibility` and Discover index/search modules.
- `dsh-totp-v1`, `dsh-totp` panel/locale IDs, DS01/BS01 envelopes and existing
  local data shapes are unchanged.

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

[0.2.3]: https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.2.3
[0.2.2]: https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.2.2
[0.2.1]: https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.2.1
[0.2.0]: https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.2.0
[0.1.0]: https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.1.0
