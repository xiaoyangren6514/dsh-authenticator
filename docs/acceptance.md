# 蓝秒验证器 0.2.0 发布准备与验收记录

2026-12-17，DSH Web 0.3.0-rc.3，Node.js 24.24.0。功能测试继续使用公开向量和合成数据，未读取用户账户或密钥。本次发布准备将包名从尚未公开发布的本地名 `dsh-totp` 改为 **`dsh-authenticator`**，版本保留为 **0.2.0**；加密库标识、面板/语言内部标识和文件格式保持兼容。

## 正式发布标识

| 项目 | 准备结果 |
|---|---|
| npm / GitHub 仓库 / 市场包名 | `dsh-authenticator`（npm 检查时无同名包；尚未实际发布） |
| 版本 / 许可证 | `0.2.0` / MIT（`LICENSE`，2026 fly） |
| 作者与链接 | `fly <longquankey@126.com>`，`github.com/xiaoyangren6514/dsh-authenticator`；署名惯例对照已发布的 `dsh-cleanup` |
| 本地 Git remote | `origin = git@github.com:xiaoyangren6514/dsh-authenticator.git`（与 `dsh-cleanup` 的 SSH remote 形式一致） |
| 显示名 | 安装 DSH 标题为蓝秒验证器 / BlueSec Authenticator；市场索引不覆盖 title，卡片沿用包名风格并显示本地化描述 |
| DSH / Node 要求 | `^0.3.0-rc.3` / Node.js 22+ |
| 搜索关键词 | `dsh`、`dsh-plugin`、`totp`、`2fa`、`mfa`、`authenticator`、`security`、`验证器`、`身份验证器`、`动态口令`、`双因素认证`、`多因素认证`、`二次验证` 等 19 项，同时写入 `package.json` 与原生索引 `metadata.keywords` |
| 兼容标识 | IndexedDB 仍为 `dsh-totp-v1`；面板和语言空间仍为 `dsh-totp`；DS01/BS01 密文格式不变 |

## 本次补齐的发布资产

- `package.json` 去掉 `private`，补齐 MIT、作者、主页、仓库、缺陷链接、19 个关键词、发布配置、文件白名单和 `prepublishOnly` 检查；`package-lock.json` 与 `cordis.patch.yml` 同步新包名。客户端模块 ID 由 `package.json` 名称构建。
- 新增 `LICENSE`、`CHANGELOG.md`、`SECURITY.md`、`CONTRIBUTING.md`、`.github/workflows/ci.yml`（Node 22/24 构建、测试与打包检查）。
- 完善中英文 `locale` 描述，显式覆盖 MFA / 2FA / TOTP 搜索词，并声明本地化的单图详情文档。`docs/DETAIL.md`、`docs/DETAIL.zh.md` 均为单行单图结构。
- 新增无文字、无脚本、无外部引用、无 `<text>`/`<image>`/`<foreignObject>` 的 640×300 原创功能插画 `docs/preview.svg`（5,796 字节），并用 Chromium 实际渲染检查后保存 1280×600 的 `docs/preview.png`（160,296 字节）供需要位图的目录使用；修正了验证码与状态环间距。它是功能示意，**不是**运行中插件的截图。
- README 改为英文主文档并新增 `README.zh.md`；新增 `docs/PUBLISHING.md`、`docs/marketplace-listing.md`，包含市场短文与长文、主题标签、兼容边界和外部发布操作。
- 新增 DSH 原生格式 1 市场索引 `marketplace/index.json` 与同目录 `icon.svg`（与包根图标逐字节相同）。索引声明 `security-privacy` 分类、`mfa`/`totp`/`local-first` 标签、中英描述、关键词及 npm 版本 0.2.0；其中 `publishTimestamp=1797483084` 为准备时间，正式托管前应替换为实际发布时间。

## 自动化与规范校验

- **`npm test`：77 项全部通过**。在 0.2.0 的 73 项核心/安全/体验/Worker 用例上新增 4 项发布元数据测试：公共包身份与必要文件、双语描述和详情图规范、市场索引字段一致性、文档相对链接可达；仍含 RFC 6238 全部 18 个向量、旧库兼容、恢复、跨标签、排序分组和 Worker 回退。
- `npm run build` 成功，Host 入口和客户端语法通过；`npm audit --audit-level=moderate` 未报告已知漏洞；`npm pack --dry-run --ignore-scripts` 通过，npm 发行包包含 `client.js`、新双语文档、LICENSE、SECURITY、详情插画（SVG/PNG）和 docs，未包含测试或开发依赖。
- 使用当前安装的官方 `@deepseek-ai/dsh-plugin-market-index` 解析 `marketplace/index.json` 成功：解析出的名称 `dsh-authenticator`、版本 `0.2.0`、图标解析为 `https://xiaoyangren6514.github.io/dsh-authenticator/marketplace/icon.svg`、安装目标 `dsh-authenticator@0.2.0`；19 个关键词与 3 个标签被接受。
- 构建后的客户端入口为 `window.__ModuleLoader__.load({id:"dsh-authenticator",...`，不再使用旧模块 ID；内部稳定面板标识未变。

## DSH 本地重载验证

- 通过插件管理器移除旧的本地 `dsh-totp` 包（返回 `stage=remove application=applied`），再从项目目录安装新包（返回 `application=applied`、`bundle=dsh-authenticator`、`version=0.2.0`、`warnings=[]`）。
- `profile/node_modules/dsh-authenticator` 链接到当前项目，旧 `dsh-totp` 包路径已移除；`package.json` 为 `0.2.0`、MIT、非 private。
- 安装客户端与本次重建 `client.js` SHA-256 一致：`56563a4fe49085279053121bdfbd8c64412f6ad0bfe45dec5438a3ed019b7627`，大小 361,182 字节。
- 实时客户端检查 `main` 与 `sidebar.panellist` 中稳定键 `dsh-totp` 仍为 `active`；Host 配置条目为 `include:dsh-authenticator`。这说明新包名已加载并维持原面板入口，不替代登录后视觉验收。

## 已完成的浏览器及功能验证

- 功能升级部分已由真实 Chromium 验证：最终配置下的 Blob Worker `usesWorker=true`，主线程与 Worker 对同一合成 `otpauth://` 二维码均返回相同文本，释放后 `usesWorker=false`。
- 真实 Chromium Web Crypto + IndexedDB 保存 `layout=compact`、`sort=manual`、`group=Work`、`icon=cloud`、`tone=2` 与备份元数据；解锁后全部保留，备份状态为 `current`；标记导出后修改账户变为 `stale`；测试记录已清理且未读取用户数据。
- 0.1.0 的原生 Chromium 原子恢复与跨标签 `lock`/`changed` 证据继续适用；相关模块在本轮仅做包名与元数据发布调整，测试全部通过。官方索引验证不等同于真实市场页面提交或线上安装。

## 需要维护者执行的外部发布步骤

本轮没有 GitHub 推送、npm 发布、Pages 托管或第三方目录提交，也没有使用任何账号凭据。执行方式见 [`PUBLISHING.md`](PUBLISHING.md)，发布前必须完成：

1. 确认 GitHub 仓库 `xiaoyangren6514/dsh-authenticator` 可访问，向已配置的 `origin` 推送 `main` 与 `v0.2.0` 标签，设置仓库描述和主题。
2. 登录 npm 并从干净提交执行 `npm publish --access public`；`prepublishOnly` 会运行构建与 77 项测试。随后用 `npm view dsh-authenticator@0.2.0` 核对作者、关键词、许可证、仓库和 tarball。
3. 发布 `marketplace/` 到 HTTPS 静态主机，将索引的 `publishTimestamp` 改为 npm 实际发布时间并重新运行官方解析器；在 DSH 的索引管理中加入 URL，用 `mfa`、`2fa`、`totp`、`验证器`、`动态口令` 搜索并从干净配置安装。
4. 向外部插件目录提交仓库/npm 和 `docs/marketplace-listing.md` 文案。当前 `docs/preview.svg` 是原创示意插画；建议在已登录测试环境补拍真实截图并明确标注，不要冒称示意图为运行截图。
5. 创建 GitHub Release，附上校验过的 `.tgz`、`.zip` 与 `SHA256SUMS.txt`。

## 仍需已登录浏览器人工验收的项目

隔离测试浏览器仍停留在 DSH 设备配对页，未申请配对或使用用户凭证。因此无法对真实已登录页面的视觉、摄像头、系统剪贴板与下载行为做最终人工验收。发布前请在测试环境检查：

1. 安装页和详情页的中英文标题、描述、图标与 `preview.svg`（深浅主题、390px 宽度和无元数据诊断）。
2. 首次建库、卡片/紧凑视图、分组筛选、自定义排序、图标/六色选择、`/`、`N`、`Escape` 与关闭弹窗后的焦点返回。
3. 二维码图片/粘贴/拖放/摄像头、权限拒绝与释放、剪贴板拒绝、换码提示与遮挡。
4. 备份导出后的状态变化、实际下载保存/取消、旧 0.1.0 库升级和备份恢复、跨标签手动锁定。

本次未进行独立第三方安全审计。正式启用真实账户前保留原验证器与服务恢复码。
