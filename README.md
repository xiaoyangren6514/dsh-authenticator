# BlueSec Authenticator · `dsh-authenticator`

English | [简体中文](README.zh.md)

BlueSec Authenticator is a privacy-first local **TOTP / MFA / 2FA authenticator** for
[DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness). It opens as a
sidebar panel, generates standard TOTP codes for compatible services, and keeps accounts
encrypted in the current browser origin. It does not use a cloud service or expose seeds
or codes to models.

![Illustrative feature artwork: a blue watch and two protected account cards](docs/preview.svg)

*The image above is an original feature illustration, not a screenshot of a live session.*

## Highlights

| Capability | What it provides |
|---|---|
| Local vault | AES-256-GCM encrypted records in IndexedDB with PBKDF2-HMAC-SHA256 (600,000 iterations), random salt/IV and an idle auto-lock. |
| Enroll accounts | QR camera scan, image picker, drag/drop/paste, `otpauth://totp/` link, or manual Base32 key. |
| Fast daily use | Large grouped codes, one-click copy, per-account countdown rings and a colored warning in the last five seconds. |
| Organization | Search across services, accounts, notes and groups; pinned filter; group filters; cards or compact view; sort by name, service or custom order. |
| Identity | Automatic local geometric icons for common service types plus optional explicit icon and six theme-derived color palettes. No remote icons. |
| Privacy | Instant code masking, clipboard feedback tied to the current period, manual cross-tab lock and same-origin tab synchronization. |
| Backup | Password-protected `.bluesec` (BS01) backup and atomic preview/restore, including conflict selection and a last-export status indicator. |
| Accessibility | Keyboard shortcuts (`/`, `N`, `Escape` in search), focus restoration for dialogs, visible labels and responsive controls in English and Chinese. |

## Installation

Prepared for marketplace publication as **`dsh-authenticator` version `0.2.0`** for DSH
`^0.3.0-rc.3` and Node.js 22 or newer.

- **DSH plugin market:** after the package is published, add the prepared HTTPS index URL
  and install **dsh-authenticator** from **Plugins → Discover**. See
  [`marketplace/README.md`](marketplace/README.md) and [`docs/PUBLISHING.md`](docs/PUBLISHING.md).
- **Release artifact:** install the tarball/zip from the GitHub release once available.
- **Local development:** in DSH choose **Plugins → Add plugin** and select this project
  directory. A linked directory install must remain on disk. Bundled `client.js` needs no
  consumer-side build.

Then open **蓝秒验证器 / BlueSec Authenticator** from the DSH sidebar. Use HTTPS or
localhost so Web Crypto, IndexedDB and clipboard APIs are available.

## Using the authenticator

1. On first use, create a vault password of at least 12 characters or restore a BlueSec
   backup. Enable automatic system time on the device because TOTP depends on the clock.
2. In the target service's two-step verification settings, obtain a setup QR code or key.
   Choose **Add account**, review the service, account and parameters, and save it.
   Groups are optional. Notes are useful when two different keys share the same service and
   account name. The service icon can be detected locally or picked manually.
3. Click the grouped code to copy an unspaced code and enter it at the target service.
   Mask codes immediately with the eye control; click the mask or code area to copy while
   hidden. If the next time step is close, the interface warns before the code changes.
4. Search or filter accounts and switch between card and compact views. Sorting offers
   name, service and custom order. In custom order, pinned accounts stay first; use the
   order dialog's move-up/move-down buttons to change positions without dragging.
5. Keep an eye on the backup bar. It reports no backup yet, account changes since the last
   export, or no account changes since the last export. A download request is not proof
   that the browser saved the file; confirm the file yourself.
6. Click the lock control to clear the unlocked session in this tab and signal other tabs
   on the same browser origin. Switching away from the DSH panel locks the session; browser
   tab switches follow the configured idle timeout (default 5 minutes).

Keyboard shortcuts work when focus is within the plugin content and not inside an input or
select: `/` focuses search, `N` opens the add-account dialog, and `Escape` inside search
clears the query. Dialog focus is returned to the opening control when possible.

## Encryption, backup and recovery

- Accounts are stored only in this browser profile and origin (scheme, host and port).
  Other DSH sessions on the same origin share that vault. There is no sync.
- **Back up** from the status bar or **Security and backups**. Export requires the current
  vault password, and the backup password must be at least 12 characters and different from
  the vault password. Store the `.bluesec` file and its password separately. Neither
  password can be recovered by DSH or this plugin.
- The backup status fingerprint covers account contents (including order, pinning, group,
  note, icon and palette) and ignores local random IDs. View and sort preferences are
  stored with the encrypted vault but do not invalidate a backup. The status is not a disk
  integrity check and cannot prove a download was saved.
- **Restore** first decrypts, validates and previews the backup without touching the local
  vault. Identical records are skipped. Different settings, names, notes, groups or pin
  states for the same key are presented as conflicts and must be chosen explicitly.
  Icon-only or palette-only differences keep the local appearance preference. Same-name
  accounts with different keys are numbered and require confirmation. Unlocked restore
  merges selected changes into the current vault; locked restore asks for a new local
  password and confirms before atomically replacing the envelope.
- A separate **Erase local vault** action permanently deletes accounts after typing
  `DELETE`; it does not verify the old password. Use it only when intentionally abandoning
  the vault.
- Local vaults use DS01 envelopes, backups use BS01, both authenticated with AES-256-GCM.
  The 2 MiB limit, format validation and revision-checked IndexedDB replacement remain in
  place. Random local IDs and optional UI fields from older builds are handled without
  requiring migration.

## Security model

Only ciphertext is stored at rest. Passwords and decrypted keys exist in page memory while
unlocked and cannot be guaranteed to be erased instantly. Use DSH on a trusted browser,
host and profile. Same-origin malicious scripts, compromised browsers/extensions, screen
sharing and an untrusted DSH deployment are outside the protection boundary.

The plugin performs no telemetry or network fetching. QR images and camera frames are
processed locally. jsQR runs in a same-origin Blob Worker; if workers are unavailable,
blocked by policy or fail, the decoder falls back to processing the retained pixels on the
main thread and retires the worker. Camera tracks stop when scanning closes or the page is
hidden. See [`SECURITY.md`](SECURITY.md) for coordinated vulnerability reporting.

Supported algorithms are SHA1, SHA256 and SHA512 with 6–8 digits and integer periods from
5 to 300 seconds (defaults: SHA1, 6 digits, 30 seconds). Base32 keys from 16 to 512 valid
characters are accepted. HOTP, proprietary batch migration QR codes, push approval, SMS
and cloud sync are not supported.

## Compatibility and identity

- Public package, repository and npm name: **`dsh-authenticator`**.
- Installed DSH title: **BlueSec Authenticator** (English) / **蓝秒验证器** (Chinese).
- Version: `0.2.0`; tested with DSH `0.3.0-rc.3`.
- Earlier local builds used the unpublished package name `dsh-totp`. The IndexedDB name
  remains `dsh-totp-v1`, encrypted formats remain DS01/BS01, and the runtime panel/locale
  identifiers remain `dsh-totp` so existing vaults and panel selection survive the rename.
- Do not rename those storage identifiers without a migration plan.

## Develop and verify

```sh
npm ci --ignore-scripts
npm run build
npm test
npm audit --audit-level=moderate
npm pack --dry-run --ignore-scripts
```

The current suite has **77 automated tests** covering TOTP vectors, encryption/backup
formats, transaction conflicts, recovery, clipboard timing, keyboard/localization data,
organization logic, Worker protocol/fallback and release metadata. Real Chromium checks
cover the Blob Worker decoder and native IndexedDB metadata; see
[`docs/acceptance.md`](docs/acceptance.md) for results and remaining manual checks.
jsQR is bundled with its license in [`NOTICE.txt`](NOTICE.txt); React is provided by DSH.

## Documentation and license

- [Chinese README](README.zh.md)
- [Changelog](CHANGELOG.md) · [Security policy](SECURITY.md) · [Contributing](CONTRIBUTING.md)
- [Publishing guide](docs/PUBLISHING.md) · [Marketplace listing copy](docs/marketplace-listing.md)
- [Design](docs/design.md) · [Acceptance record](docs/acceptance.md)

MIT © 2026 fly. See [`LICENSE`](LICENSE).
