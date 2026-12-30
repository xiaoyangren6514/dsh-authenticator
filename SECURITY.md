# Security policy

BlueSec Authenticator handles authentication secrets. Please do not include real
seeds, TOTP codes, vault passwords, backup files, browser profiles or exported
storage records in a public issue, discussion, screenshot or test case.

## Supported versions

Only the latest published `0.2.x` release receives security fixes while the
project is in early development.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting for the
[`dsh-authenticator` repository](https://github.com/xiaoyangren6514/dsh-authenticator/security/advisories/new).
Include the affected version, DSH and browser versions, impact and minimal
reproduction steps using **synthetic** vaults and keys. If private reporting is
unavailable, open an issue asking for a private contact channel and do not post
exploit details or user data publicly.

Reports about same-origin malicious scripts, a compromised browser profile,
host, extension or operating system are outside the local-vault protection
model, but reports about bypassing the documented boundaries are welcome.

## Scope and design boundaries

- The vault is local to one browser origin and profile. There is no account
  recovery, cloud sync, telemetry, remote icon fetch or agent tool for secrets.
- AES-256-GCM and PBKDF2-HMAC-SHA256 protect stored envelopes. Passwords and
  decrypted keys necessarily exist in page memory while the vault is unlocked.
- Passwords ignore leading and trailing whitespace before key derivation, matching
  BlueSec. Older local vaults derived from an untrimmed password still open with the
  original password.
- New labels, groups and notes reject control and bidirectional text characters. Notes
  may span lines and are limited to 200 characters, matching BlueSec. Older local records
  with the previous character set remain readable.
- Optional auto-unlock is off by default. When enabled, the derived non-exportable AES key
  is stored in IndexedDB and can be used by anyone with access to this browser profile or
  origin (including same-origin scripts) to decrypt the vault without the password.
  Disabling it, changing the password, or erasing the vault removes or rotates the stored
  key. Manual lock, idle expiry and cross-tab lock keep the current page locked until it
  is refreshed or reopened.
- The unlocked session is kept in page memory across DSH panel switches, then
  cleared by idle expiry, manual lock, page hide or plugin unload. It is never
  written to storage. Returning panels still verify the vault revision and
  lock marker before showing accounts.
- Unlock, password changes and export check the live IndexedDB revision. Tabs
  signal a manual lock and store a random lock marker when permitted. Non-account
  preference notifications only prompt the receiver to re-read and decrypt
  IndexedDB itself; they apply only when the manual lock marker is unchanged and
  canonical account contents match. They never count as local activity or reset the
  idle touch time; a changed idle-timeout preference updates the configured limit and
  expiry timer for this tab.
  Account mutations and key/password changes still invalidate peer sessions.
  Both mechanisms can be limited by the browser. Check all tabs on shared devices.
  If a lock marker cannot be stored, the current tab still broadcasts the lock and asks
  you to lock other tabs manually.
  Changing a vault password cannot revoke existing backups or copied data.
- A DSH plugin runs in the same browser origin as other web content allowed by
  the host. Do not enter production secrets into an untrusted DSH deployment.
- Backup files are limited to 16 MiB and 5,000 accounts; previews are built only after
  validation, and export refuses more than 5,000 accounts. Local vault writes remain
  capped at 2 MiB.
- QR decoding runs locally. The Worker falls back to main-thread decoding when
  blob workers are unavailable or fail.

See [README.md](README.md#security-model) for user-facing guidance.
