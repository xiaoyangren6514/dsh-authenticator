# Marketplace listing copy

Use these ready-to-paste fields for DSH-compatible directories. Replace links
only if the final public owner or package name changes.

## Identity

| Field | Value |
|---|---|
| Package / repository | `dsh-authenticator` |
| Chinese title | `蓝秒验证器 · 2FA / MFA / TOTP` |
| English title | `BlueSec Authenticator · 2FA / MFA / TOTP` |
| Installed DSH title | `蓝秒验证器` / `BlueSec Authenticator` |
| Author | `fly` |
| Version | `0.2.3` |
| Category | 安全与隐私 / Security & privacy |
| GitHub / source | `https://github.com/xiaoyangren6514/dsh-authenticator` |
| Repository topics | `dsh`, `dsh-plugin`, `deepseek-harness`, `authenticator`, `totp`, `otp`, `2fa`, `mfa`, `two-factor-authentication`, `multi-factor-authentication`, `security`, `privacy`, `local-first`, `webcrypto` |
| Compatibility | DSH `>=0.3.0-rc.3 <0.5.0-0` |
| License | MIT |

## Short description

**中文**

在 DSH 侧栏一键复制 TOTP 动态验证码，用于两步验证（2FA / MFA）。支持扫码、粘贴二维码截图或输入密钥。账户在浏览器本地加密保存，支持自动锁定和加密备份，无需云服务。

**English**

Generate and copy TOTP codes for 2FA/MFA directly from the DSH sidebar. Scan QR codes, paste screenshots or enter setup keys. An encrypted local vault, auto-lock and encrypted backups protect your accounts without cloud sync.

## Full description

**中文**

在 DeepSeek Harness 侧栏打开蓝秒验证器，为 GitHub、AWS 等服务的标准 TOTP 登录方式生成动态口令（2FA / MFA）。可使用常见身份验证器支持的标准 TOTP 设置二维码和密钥。

- 多种录入：扫码、选择图片、拖放/粘贴截图、otpauth 链接或手动 Base32 密钥。
- 快捷取码：大字号验证码、独立倒计时圆环、单击复制、换码前提示与即时隐私遮挡。
- 搜索服务、账号、备注和分组，在卡片与紧凑视图间切换，按账号、服务或自定义顺序排列。
- 本地外观：自动识别常用服务类型的本地几何图标，可选择图标和六套主题配色，不加载远程图标。
- 隐私与保护：AES-256-GCM 加密库、PBKDF2 派生、空闲自动锁定、跨标签页手动锁定、安全导入与原子恢复。
- 备份迁移：导出带独立密码的 `.bluesec` 加密备份；修改账户后页面会提示重新导出。备份状态只表示上次导出的内容是否有变更，请自行确认下载文件已保存。
- 账户在本地处理，插件不采集遥测数据，不主动将密钥或验证码发送给模型，也不提供读取它们的 Agent 工具。支持中英文和 DSH 明暗主题。

账户只保存在当前浏览器和站点。请保留服务的恢复码和独立的加密备份。

**English**

BlueSec Authenticator is a local authenticator in the DeepSeek Harness sidebar for services that support standard TOTP (MFA / 2FA).

- Enroll with a QR code, image file, pasted screenshot, otpauth link or Base32 setup key.
- Copy large, grouped verification codes with one click and per-account countdown rings.
- Organize accounts with notes, groups and local icons. Choose cards or compact view and sort by account, service or custom order.
- Keep secrets in a local AES-256-GCM vault with auto-lock, cross-tab manual lock and encrypted BS01 backup/restore.
- No cloud sync, telemetry, remote icons or agent tools exposing secrets. English and Chinese UI follow the DSH theme.

Accounts live only in the current browser and site. Keep service recovery codes and a separate encrypted backup.

## Search phrases covered

`TOTP`, `MFA`, `2FA`, `2FA / MFA`, `OTP`, `authenticator`, `身份验证器`, `动态口令`, `动态验证码`, `双因素认证`, `双因素验证`, `多因素认证`, `多因素验证`, `二次验证`, `两步验证`, `验证器`, `安全令牌`.

The npm and index keyword lists match. Discover also searches localized titles
and descriptions. Run `npm run check:market` to check the phrases above plus
`蓝秒`, `蓝秒验证器`, `BlueSec`, `BlueSec Authenticator`, `验证码`, `二维码`,
`otpauth`, `一次性密码` and `加密备份`. The plugin does not support HOTP,
proprietary migration QR codes, passkeys, push approvals, SMS or cloud sync.

## Assets and links

- Package icon: `icon.svg` (also copied to `marketplace/icon.svg`).
- Feature illustration: `docs/preview.svg` (640×360, 16:9) or its rasterized 2x copy
  `docs/preview.png` (1280×720, 175,679 bytes); it is a text-free concept
  illustration, **not an authenticated UI screenshot**. Label it accordingly
  when a directory requires real captures.
- Source and issues: GitHub repository above.
- Security reports: private vulnerability reporting via the GitHub repository's
  Security tab; never request real seeds in a public issue.
