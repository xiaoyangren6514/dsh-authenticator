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
| Version | `0.2.0` |
| Category | 安全与隐私 / Security & privacy |
| GitHub / source | `https://github.com/xiaoyangren6514/dsh-authenticator` |
| Repository topics | `dsh`, `dsh-plugin`, `deepseek-harness`, `authenticator`, `totp`, `2fa`, `mfa`, `security`, `privacy`, `local-first` |
| Compatibility | DSH `^0.3.0-rc.3` |
| License | MIT |

## Short description

**中文**

隐私优先的 DSH 本地验证器，为支持 MFA / 2FA 的服务生成标准 TOTP 动态口令。支持扫码录入、快速复制、分组与视图切换，账户以 AES-256-GCM 本地加密并支持加密备份。

**English**

A privacy-first local MFA / 2FA authenticator for DSH. Generate standard TOTP codes, scan QR codes, organize accounts with groups and views, and protect secrets with an encrypted vault and backups.

## Full description

**中文**

蓝秒验证器是运行在 DeepSeek Harness 侧栏中的本地身份验证器，适用于支持标准 TOTP（MFA / 2FA）的代码仓库、云服务、开发工具和团队账号。

- 多种录入：扫码、选择图片、拖放/粘贴截图、otpauth 链接或手动 Base32 密钥。
- 快捷取码：大字号验证码、独立倒计时圆环、单击复制、换码前提示与即时隐私遮挡。
- 清晰组织：服务、账号、备注和分组搜索；卡片与紧凑视图；名称、服务或自定义排序。
- 本地外观：自动识别常用服务类型的本地几何图标，可选择图标和六套主题配色，不加载远程图标。
- 隐私与保护：AES-256-GCM 加密库、PBKDF2 派生、空闲自动锁定、跨标签页手动锁定、安全导入与原子恢复。
- 备份迁移：导出带独立密码的 `.bluesec` 加密备份；修改账户后页面会提示重新导出。备份状态只表示上次导出的内容是否有变更，请自行确认下载文件已保存。
- 完全本地处理：不联网、不遥测，不向模型或聊天暴露密钥和验证码。支持中英文并跟随 DSH 明暗主题。

账户只保存在当前浏览器和站点。请保留服务的恢复码和独立的加密备份。

**English**

BlueSec Authenticator is a local authenticator in the DeepSeek Harness sidebar for services that support standard TOTP (MFA / 2FA).

- Enroll with a QR code, image file, pasted screenshot, otpauth link or Base32 setup key.
- Copy large, grouped verification codes with one click and per-account countdown rings.
- Organize accounts with notes, groups, local service icons, card or compact views, and name/service/custom ordering.
- Keep secrets in a local AES-256-GCM vault with auto-lock, cross-tab manual lock and encrypted BS01 backup/restore.
- No cloud sync, telemetry, remote icons or agent tools exposing secrets. English and Chinese UI follow the DSH theme.

Accounts live only in the current browser and site. Keep service recovery codes and a separate encrypted backup.

## Search phrases covered

`TOTP`, `MFA`, `2FA`, `2FA / MFA`, `OTP`, `authenticator`, `身份验证器`, `动态口令`, `动态验证码`, `双因素认证`, `双因素验证`, `多因素认证`, `多因素验证`, `二次验证`, `两步验证`, `验证器`, `安全令牌`.

The native DSH index puts these terms in `metadata.keywords` as well as the
package name, title and descriptions. The package's npm `keywords` contain the
same search coverage. `HOTP`, passkeys, push approvals, SMS and cloud sync are
not supported and should not be listed as features.

## Assets and links

- Package icon: `icon.svg` (also copied to `marketplace/icon.svg`).
- Feature illustration: `docs/preview.svg` or its rasterized 2x copy
  `docs/preview.png` (1280×600, 160,296 bytes); it is a text-free concept
  illustration, **not an authenticated UI screenshot**. Label it accordingly
  when a directory requires real captures.
- Source and issues: GitHub repository above.
- Security reports: private vulnerability reporting via the GitHub repository's
  Security tab; never request real seeds in a public issue.
