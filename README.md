# BlueSec Authenticator · `dsh-authenticator`

English | [简体中文](README.zh.md)

Generate and copy **TOTP codes for 2FA/MFA** from the
[DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) sidebar.
Scan a QR code, paste a screenshot or enter a setup key. BlueSec Authenticator
encrypts accounts in this browser without a cloud service.

Use standard TOTP enrollment codes from services such as GitHub and AWS. Keep
your recovery codes and verify a sign-in before removing your old authenticator.

![Illustrative feature artwork: a blue watch and two protected account cards](docs/preview.svg)

*The image above is an original feature illustration, not a screenshot of a live session.*

## Highlights

| Capability | What it provides |
|---|---|
| Local vault | AES-256-GCM encrypted records in IndexedDB with PBKDF2-HMAC-SHA256 (600,000 iterations), random salt/IV and an idle auto-lock. |
| Enroll accounts | QR camera scan, image picker, drag/drop/paste, `otpauth://totp/` link, or manual Base32 key. |
| Fast daily use | Large grouped codes, one-click copy, per-account countdown rings and a colored warning in the last five seconds. |
| Organization | Search services, accounts, notes and groups. Filter by group or pinned status. Choose cards or compact view and sort by account, service or custom order. |
| Identity | Automatic local geometric icons for common service types plus optional explicit icon and six theme-derived color palettes. No remote icons. |
| Privacy | New vaults hide codes by default. Copy while hidden, signal other tabs to lock, and check the vault revision when returning to a tab. |
| Auto-unlock | Optional switch in **Security and backups**: store a non-exportable key in this browser to skip the password page when opening. Manual lock still applies to the current page. |
| Backup | Password-protected `.bluesec` (BS01) backup and atomic preview/restore, including conflict selection and a last-export status indicator. |
| Accessibility | Keyboard shortcuts (`/`, `N`, `Escape` in search), focus restoration for dialogs, visible labels and responsive controls in English and Chinese. |

## Installation

Version **0.2.3** supports DSH `>=0.3.0-rc.3 <0.5.0-0` (0.3.x and 0.4.x, including `0.4.0-rc.1` and `0.4.1-alpha.1` prereleases; `0.5.0` prereleases excluded) and Node.js 22 or newer.

1. Open **Plugins → Add plugin**. For a local install, extract the source archive and
   select the directory containing `package.json`. Keep the linked directory on disk.
   The client and QR worker are already built.
2. Alternatively, enter `dsh-authenticator@0.2.3` when available on your npm registry.
   If you enabled **Custom plugin indexes** and configured a source listing the plugin,
   search for **BlueSec Authenticator** under **Plugins → Discover**.
3. Check the source and version, confirm installation and enable the plugin.

Then open **蓝秒验证器 / BlueSec Authenticator** from the DSH sidebar. Use HTTPS or
localhost so Web Crypto, IndexedDB and clipboard APIs are available.

## Using the authenticator

1. On first use, create a vault password of at least 6 characters (leading and trailing
   whitespace is ignored; a longer, less predictable passphrase is safer) or restore a
   BlueSec backup. Enable automatic system time on the device because TOTP depends on the clock.
2. In the target service's two-step verification settings, obtain a setup QR code or key.
   Choose **Add account**. Select or drop an image in **QR code**, or paste a copied QR
   screenshot with Ctrl/⌘+V on any tab in the add dialog. Review the service, account
   and parameters, then save.
   Groups are optional. Notes are useful when two different keys share the same service and
   account name. The service icon can be detected locally or picked manually. Groups are
   limited to 24 characters. Notes may span lines and are limited to 200 characters,
   matching BlueSec backups.
3. New vaults show dots by default. Click the dots to copy the code without spaces.
   The header eye toggles display for the current page session only; it does not write
   to the vault or force other tabs to lock. Change the persistent unlock default with
   **Security and backups → Hide codes by default after unlock**. If a code expires soon,
   wait for the next one and copy it again.
4. Choose **Account** to sort by login or email, or **Service** to sort by provider.
   Each falls back to the other if the field is empty. Pinned accounts always come first.
   In **Custom order**, select **Adjust order** and use the move-up/move-down buttons.
5. Keep an eye on the backup bar. It reports no backup yet, account changes since the last
   export, or no account changes since the last export. A download request is not proof
   that the browser saved the file; confirm the file yourself.
6. Switching between DSH panels keeps this page's unlocked session, so you do not need to
   re-enter the password each time. Other browser tabs and leaving the page follow the
   configured idle timeout (default 5 minutes). Click the lock control to lock immediately
   and signal other tabs on the same browser origin. Layout, sort, idle-timeout, default-mask
   and backup metadata writes broadcast a non-locking `prefs` hint; peers re-read and decrypt IndexedDB
   and refresh only when canonical account contents match. Account edits, pinning, order
   changes, password changes and vault replacement/erase still lock other unlocked tabs.

Keyboard shortcuts work when focus is within the plugin content and not inside an input or
select: `/` focuses search, `N` opens the add-account dialog, and `Escape` inside search
clears the query. Dialog focus is returned to the opening control when possible.

## Encryption, backup and recovery

- Accounts are stored only in this browser profile and origin (scheme, host and port).
  Other DSH sessions on the same origin share that vault. There is no sync.
- **Back up** from the status bar or **Security and backups**. Export requires the current
  vault password, and the backup password must be at least 6 characters and different from
  the vault password. Passwords ignore leading and trailing whitespace when deriving keys,
  matching BlueSec; existing local vaults that included such whitespace still open with
  their original password. Store the `.bluesec` file and its password separately. Neither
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
  Local DS01 writes remain capped at 2 MiB; reading BS01 files allows up to 16 MiB and
  5,000 accounts for external single-volume compatibility, with format validation and
  revision-checked IndexedDB replacement. Random local IDs and optional UI fields from
  older builds are handled without requiring migration.
- BlueSec cross-client scope metadata (`backupScope`) is checked **before** fields are
  mapped. `partial` or `volume` files cannot replace a local vault while locked (unlock
  first and merge, or use a complete single-volume backup). Unlocked merges keep existing
  local accounts and show scope warnings for partial/volume inputs. BlueSec notes up to
  200 characters, including line breaks, keep their content and line breaks; surrounding
  whitespace is trimmed. Unknown external icon
  identifiers, icon modes and custom display-name metadata fall back to local automatic
  appearance with a visible preview notice; secrets, algorithm parameters, counts and scope
  claims are never silently truncated. Local groups remain limited to 24 characters;
  BlueSec accepts up to 20, so longer group names may be ignored when a backup is opened
  there.

## Security model

Account contents are encrypted at rest. Random revisions and cross-tab lock markers
contain no account data. Unlock and password changes read the current IndexedDB record
and recheck its revision after decryption. Export rechecks before download. Returning
tabs conceal the panel until the revision and lock marker have been checked. The unlocked
session survives DSH panel switches in page memory until idle expiry, manual lock, page
hide or plugin unload; it is never written to storage. Browsers can restrict storage and
cross-tab delivery, so check each tab on shared devices. If a lock marker cannot be stored,
the current tab still broadcasts the lock and asks you to lock other tabs manually.

The plugin never sends keys or codes to a model and provides no agent tools to read
them. Sensitive data in memory cannot be guaranteed to be erased instantly. Use a
trusted browser and DSH host. Same-origin scripts, extensions, screen sharing, screen
automation and the system clipboard are outside the vault's protection boundary.

**Auto-unlock** is off by default. When enabled in **Security and backups**, the
derived AES key is stored as a non-exportable `CryptoKey` in this browser's IndexedDB
so reopening the plugin skips the password page. Anyone who can use this browser
profile, including same-origin scripts, can then decrypt the vault without the
password; enable it only on a trusted device. Turning the switch off, changing the
password (which rotates the key), or erasing the vault removes or replaces the stored
key. Manual lock, idle expiry and cross-tab lock keep the current page locked until it
is refreshed or reopened.

The plugin performs no telemetry or network fetching. QR images and camera frames are
processed locally. jsQR runs in a same-origin Blob Worker; if workers are unavailable,
  blocked by policy or fail, or stops responding past the watchdog deadline (6 seconds for
  still images, 1.5 seconds per camera frame), the decoder retires the worker and falls back
  to bounded main-thread decoding of the retained pixels. An in-progress image scan can be
  cancelled explicitly. Camera tracks stop when scanning closes or the page is
hidden. See [`SECURITY.md`](SECURITY.md) for coordinated vulnerability reporting.

Supported algorithms are SHA1, SHA256 and SHA512 with 6–8 digits and integer periods from
5 to 300 seconds (defaults: SHA1, 6 digits, 30 seconds). Base32 keys from 16 to 512 valid
characters are accepted. HOTP, proprietary batch migration QR codes, push approval, SMS
and cloud sync are not supported.

## Compatibility and identity

- Public package, repository and npm name: **`dsh-authenticator`**.
- Installed DSH title: **BlueSec Authenticator** (English) / **蓝秒验证器** (Chinese).
- Version: `0.2.3`; tested with DSH `0.4.0-rc.1`, `0.4.0-alpha.1` and `0.4.1-alpha.1`.
  The declared range starts at `0.3.0-rc.3` and excludes all `0.5.0` prereleases.
- Earlier local builds used the unpublished package name `dsh-totp`. The IndexedDB name
  remains `dsh-totp-v1`, encrypted formats remain DS01/BS01, and the runtime panel/locale
  identifiers remain `dsh-totp` so existing vaults and panel selection survive the rename.
- Do not rename those storage identifiers without a migration plan.
- QR image import supports standard modules and common round-dot artwork. Passkey/FIDO,
  HOTP and batch migration QR codes are not TOTP setup codes; when a passkey is detected,
  choose “Authenticator app” or “Enter setup key manually” at the service instead.

## Develop and verify

```sh
npm ci --ignore-scripts
npm run build
npm test
npm audit --audit-level=moderate
npm pack --dry-run --ignore-scripts
```

Run these commands from the source tree. Tests cover TOTP vectors, vault and backup
formats, concurrent updates, recovery, clipboard timing, account organization, worker
fallback and packaged resources, plus ID stability, cross-client notes/password whitespace,
backup input limits and the installed DSH compatibility evaluator.
jsQR is bundled with its license in [`NOTICE.txt`](NOTICE.txt); React is provided by DSH.

## Documentation and license

- [Chinese README](README.zh.md)
- [Changelog](CHANGELOG.md) · [Security policy](SECURITY.md) · [Contributing](CONTRIBUTING.md)
- [Design](docs/design.md)

MIT © 2026 fly. See [`LICENSE`](LICENSE).
