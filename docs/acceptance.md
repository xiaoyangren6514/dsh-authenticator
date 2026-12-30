# 蓝秒验证器验收记录

## 0.2.3 缺陷修复、自动解锁与发布验收（2026-12-30）

本版本（0.2.3）包含评审后缺陷修复、死代码清理与可选的自动解锁开关；`CHANGELOG.md` 记为 `[0.2.3] - 2026-12-30`。本地 `web` profile 先链接工作区完成验收，发布后已切回 npm 精确版本 `dsh-authenticator@0.2.3` 并重载插件（原 0.2.1 配置备份于 `~/.dsh/profile-backups/dsh-authenticator-0.2.1-20261230-153629/`，链接态备份于 `~/.dsh/profile-backups/dsh-authenticator-0.2.3-link-20261230-160425/`），未重启 3080 服务。

### 本轮修复与新增

- 新增可选的**自动解锁开关**（安全与备份）：开启后把不可导出的 CryptoKey 与盐保存到本浏览器 IndexedDB 的 `unlock` 存储（数据库升级为 v2，兼容旧库）；打开插件时尝试自动解锁并跳过密码页，失败时回退到带提示的解锁页。手动锁定、空闲锁定与跨标签锁定让当前页面保持锁定（直到刷新或重新打开）；关闭开关立即删除保存的密钥；修改密码或锁屏替换密钥库会轮换该密钥；清除密钥库会一并删除。风险已在设置页、README 与 SECURITY 中明确说明。默认关闭。
- 跨标签偏好刷新保留账户 ID（本地解码保留有效 ID 并修复缺失/重复 ID，刷新时按 secret 映射回本页 ID），删除/编辑弹窗在另一标签只改偏好后仍真正生效。
- 可见性恢复不再把延后刷新当作 stale；恢复预览打开或导出/保存进行中切页回来不锁库，预览保留、待处理偏好随后应用。锁屏标签页收到偏好会刷新记录版本，解锁遇到 stale 自动用最新版本重试一次；从 DSH 面板切换返回时可用会话密钥应用仅偏好变更。
- 闲置时间属于非锁定 `prefs` 偏好：对端不锁屏并同步新值，会话定时器按新阈值重排但不重置活动时间；resume/刷新在应用更短 `idle` 前检查是否已过期。
- 蓝秒跨端兼容：备注最多 200 字符且可换行；密码派生忽略首尾空白并兼容旧版未 trim 的本地库/备份；非字符串图标、`iconMode`、自定义显示名称等外观字段回退并提示；备份导入/导出与预览统一上限 5000 个账户（读取上限仍 16 MiB，本地写入仍 2 MiB）。
- 旧版不可见字符按蓝秒规则清理后再严格校验；历史本地库与旧 BS01 可导入/导出回环，极端的“名称仅由不可见字符组成”情况保留原名称并在预览中提示计数。
- 锁标记写入失败时仍广播锁定，并提示当前页手动锁定其他标签页；新输入/导入使用更严格的 BlueSec bidi/控制字符规则。
- 移除仅测试使用的 `recover`/`readCandidates` 导出（避免绕过范围护栏）；DSH 兼容性求值器测试通过固定 `@deepseek-ai/dsh-app-boot@0.4.1-alpha.1` devDependency 在无 `DSH_INSTALL_DIR` 时也运行，并覆盖 0.4.1/0.4.2；修正市场索引 0.2.2 时间戳（`1798370834`）与文档/预览图（640×360、1280×720）。

### 自动化、构建与兼容

| 项目 | 结果 |
|---|---|
| Node 24.24.0 / 22.24.0 干净副本 | 均执行 `npm ci --ignore-scripts`、`npm run build`、`env -u DSH_INSTALL_DIR npm test`；**120 pass / 0 fail / 0 skipped**（两个版本一致） |
| 构建产物 | `client.js` 387,472 字节，SHA-256 `8567bfa7ae64cdc697c852dc511df5198c13fd27321bcc5896ca0b912fd03d5b`；仓库、干净副本、Node 22/24 构建与安装后的哈希一致；`NOTICE.txt` 逐字节一致 |
| 打包与审计 | `npm pack --dry-run --ignore-scripts --json` 为 18 个文件、162,199 字节，SHA-1 `1ee4387f6ca341e8c34a77819454cbd26e7c06eb`；`npm audit --audit-level=moderate` 0 漏洞；`git diff --check` 通过 |
| DSH 兼容 | 本地 devDependency 与已安装 DSH 0.4.1-alpha.1 的官方 `evaluatePluginCompatibility` 均通过；0.3.0-rc.3 至 0.4.2/0.4.9 接受，0.3.0-rc.2 与 0.5.0-0/预发布/正式版拒绝；`npm run check:market` 26 查询全部通过 |
| 隔离浏览器完整回归（DSH 0.4.1-alpha.1，临时 DSH_HOME，独立端口 3091，Chromium） | 全部通过：预览切页保留与合并、导出 busy+可见性不锁、idle 5→15 同步不锁、删除/编辑弹窗跨标签偏好后生效、面板切换后应用偏好、长备注/多行、空格密码 trim 与旧 raw 回退、非字符串图标、TOTP/复制/刷新冒烟。报告：`/tmp/dsh-totp-fix-e2e-TIiyaU/evidence/report.md` |
| 修复阶段聚焦冒烟（构建 `e5343c65…`，独立端口 3091） | 全部通过：带空格密码建库/去空格解锁、锁屏态收到偏好后一次解锁成功、含 U+200E 历史 BS01 预览显示归一化提示并成功合并（普通名称清理、极端不可见名称保留、note/group 清理）、导出/重导入重复确认；两标签 console/page errors 为空。报告：`/tmp/dsh-totp-task8-hAEsnO/evidence/report.md`、`/tmp/dsh-totp-task9-AU6EDQ/evidence/report.md` |
| 自动解锁开关浏览器验测（最终构建 `8567bfa7…`，独立端口 3091） | 全部通过：开关初始未勾选→开启后 unlock store 1 条（AES-GCM CryptoKey，`extractable=false`，`exportKey` 失败）→刷新与新标签自动解锁直接进入（无 Gate）→手动锁定后切换 DSH 面板返回仍为 Gate→刷新恢复自动解锁→关闭开关 store 清空、刷新要求密码→开启后改密 salt 轮换且刷新自动解锁、旧密码失效新密码可用；TOTP/复制/console 正常。报告：`/tmp/dsh-totp-task10-QgbueC/evidence/report.md` |
| 独立安全复核（两轮） | 首轮 F1–F9 全部确认修复；第二轮 R1/R2/R3 与 H1 确认闭环；未发现新的高危/中危安全缺陷或 XSS/原型污染/密钥泄漏；仅保留测试提示（main.jsx 状态机无组件级单测、严格字符集与 BlueSec 对齐而非穷尽所有不可见字符） |

未覆盖：Safari/Firefox、实体摄像头、5000+ 账户的浏览器 UI 触发路径（仅单测）、自动解锁密钥损坏时 `autoUnlockFailed` 的浏览器交互路径（单测/逻辑覆盖）、独立第三方安全审计。

### 0.2.3 公开发布

2026-12-30 已完成 0.2.3 对外发布与线上验证：

| 项目 | 结果 |
|---|---|
| npm 包 | [`dsh-authenticator@0.2.3`](https://www.npmjs.com/package/dsh-authenticator/v/0.2.3) |
| npm 发布时间 | `2026-12-30T07:56:06.105Z`；`publishTimestamp: 1798617366` |
| npm 发行包 | 18 个文件，`dist.shasum` 为 `5ffc6a37d72120bb1dce8d0d3cef3b320a376018`，`dist.integrity` 为 `sha512-q/40o59lXm+Sbt5is7ohmRZzwNfp5IrQG/5FngXnB7L34HqXJphWz3iKgSPEBUTMdHuvN52VT/Un1BgJTKPGpQ==`；下载的 npm tarball 内 18 个文件与仓库逐字节一致；`latest` 指向 `0.2.3` |
| Git 标签 | `v0.2.3` 指向 `4d8ea0968eadc50cc06fb259c9f066f9a7169dc4`，与 npm `gitHead` 一致；市场索引时间戳提交 `eefeaddaf1a05ba8f421a2efea0ef3e33278d624` 在 `main` |
| GitHub Release | [`v0.2.3`](https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.2.3)，发布时间 `2026-12-30T08:01:50Z` 并标记为 Latest；附件为 `dsh-authenticator-0.2.3.tgz`、`dsh-authenticator-0.2.3.zip` 和 `SHA256SUMS.txt`，下载附件与本地 `dist/` 逐字节一致并通过 SHA-256 校验 |
| Pages 与市场索引 | [线上索引](https://xiaoyangren6514.github.io/dsh-authenticator/marketplace/index.json) 与仓库逐字节一致（SHA-256 `e36e6ee342bfb3ede659d1c6cc24c9b418f6d886200d367d4fc4442268f2526a`）；图标字节一致；DSH 官方解析器接受索引，安装目标为 `dsh-authenticator@0.2.3`，`publishTimestamp` 为 `1798617366`，26 个 Discover 查询全部命中 |
| 发布后回归 | `npm run check` 120 项测试通过；`npm run check:market` 26 个查询全部命中；`npm audit --audit-level=moderate` 无已知漏洞 |
| 本地 profile | `~/.dsh/profiles/web` 已使用 npm 精确版本 `dsh-authenticator@0.2.3`（非源码链接），插件管理器显示 `0.2.3` 且 `include:dsh-authenticator` 为 active；3080 未重启，页面刷新后加载 0.2.3 客户端 |

附件 SHA-256：`dsh-authenticator-0.2.3.tgz` 为 `1e1980a058309b736185f3b8c0537b26ec87ae6c48be4e217109af48b0ab35a1`，`dsh-authenticator-0.2.3.zip` 为 `b4632176aa845a171f1c695b6a35a935e22e031d0b4e862788cfb2da7099d63d`。0.2.2 的 npm 包保留在 registry，但其未完成 `latest`/`main`/Pages/GitHub Release 分发；0.2.3 已完整发布并成为当前分发版本。

## 0.2.2 R0 热修与 DSH `0.4.0-rc.1` 适配验收（2026-12-27）

本次在 `0.2.2` 分支开发。仓库根目录沿用包名 `dsh-authenticator`，IndexedDB `dsh-totp-v1`、面板与 locale ID `dsh-totp`、DS01/BS01 外层格式均未改变。所有浏览器验证使用合成密钥、临时密码和全新临时 `DSH_HOME`，未读取真实账户、真实密钥库或用户备份，临时实例与目录在验证后已删除。

### 与 DSH `0.4.0-rc.1` 的适配审计结论

| 检查项 | 核对结果 |
|---|---|
| 运行版本与 engines 语义 | 现场 DSH CLI 为 `0.4.0-rc.1`；`dsh-app-boot/src/plugin-compatibility.ts` 使用 `semver.satisfies(runtimeVersion, range, { includePrerelease: true })`。原范围 `>=0.3.0-rc.3 <0.5.0` 实测会把 `0.5.0-alpha.1`、`0.5.0-rc.1` 判为兼容（`true`）。0.2.2 改为 `>=0.3.0-rc.3 <0.5.0-0` 修复该边界。 |
| DSH 官方兼容性求值器 | 直接调用已安装 DSH `0.4.0-rc.1` 的 `evaluatePluginCompatibility`：`0.3.0-rc.3`、`0.4.0-alpha.1`、`0.4.0-rc.1`、`0.4.0` 返回 `undefined`（无问题）；`0.5.0-alpha.1`、`0.5.0-rc.1`、`0.5.0` 均返回 `engines.dsh` 不满足。对应测试在设置 `DSH_INSTALL_DIR` 时纳入 `npm test`，无跳过执行。 |
| 客户端服务与插槽签名 | 对照 rc.1 安装包的 `src` 与 `.d.ts` 类型及真实浏览器加载结果：`ctx.slots.inject`（DSH 自带 locale 代码在 rc.1 同样调用）、`ctx.locale.register(ns, { zh, en })`（rc.1 `LocaleRuntime` 第 404 行两参数重载）、`ctx.locale.bind/subscribe/getSnapshot`（snapshot `.active`）、`SlotLabel` 的 thunk 形式（`string \| (() => string)`）、`main` 插槽的 `usePanelInfo`（`GlobalStandardProps`）、`sidebar.panellist` 的 `{ size, active }` owner props 均兼容。 |
| 升级指南相关项 | `0.4.0-alpha.2` 的 `timer -> std:timer` 不影响本插件（只注入 `slots` 与 `locale`，使用原生 `setTimeout`/`setInterval`）；`client-commands`、`input-trigger`、`workspace-client-environments` 均不在本插件注入或使用的接口内。rc.1 包内 `docs/upgrade-guide` 目录只收录到 `v0.4.0-alpha.3`，因此直接核对 rc.1 安装包接口源码并在真实浏览器运行验证。 |
| 市场索引检查脚本 | `npm run check:market` 直接指向 `0.4.0-rc.1` 安装目录运行通过：官方 `parseMarketIndex`、`marketInstallTarget` 和 `MarketSearch` 接受索引并命中全部 26 个搜索词。 |

### 0.2.2 修复与自动化验证

| 项目 | 结果 |
|---|---|
| `backupScope` 跨端范围护栏 | 新增 `src/backup-scope.js`，在 `validate` 白名单剥离字段前校验 `backupScope`（规则对齐蓝秒 `validateScope` 的 `full` / `partial` / `volume` 数量与分卷不变式，且拒绝首行无 scope 而行内后续出现冲突 scope）。锁屏恢复遇到 `partial` 或 `volume` 在打开预览前拒绝，`prepareRestore` 内层再次拦截；解锁后增量合并保留本地账户并显示范围提示。BS01 读取上限独立为 16 MiB（`MAX_BACKUP_READ`），本地 DS01 写入仍为 2 MiB。 |
| 外部字段防误判 | 外部 `icon` 标识、`brandIcon`、`displayName`、`color` 映射为本地自动外观并在预览给出带数量的 `appearanceFallbackNote`；密钥、算法/位数/周期、名称与 Bidi 控制字符约束不放宽。 |
| 跨标签页误锁修复 | 顶栏眼睛改为当前页面会话内存态，不写 IndexedDB；「安全与备份」新增「解锁后默认隐藏验证码」持久项。布局、排序、默认遮挡和备份导出元数据写入通过 `notify='prefs'` 广播；接收端用当前会话 AES key 调用新增的 `vault.decodeWithKeys` 重开最新密文（校验 salt 未变、GCM 标签与手动锁标记），仅在账户内容签名 `sameAccountSnapshot` 一致时原子更新 revision 与数据。`session.update` 只更新缓存数据不触碰 `touched`，不延长本地闲置锁定。账户内容、置顶/顺序、改密、清库仍按原行为锁定其他页。 |
| 二维码看门狗与取消 | `createQrDecoder` 为每个在途请求维护独立超时定时器（默认/静态图 6000ms，摄像头单帧 1500ms），在回复、`onerror`、取消和 `dispose` 全部路径 `clearTimeout`；超时终止并释放 Worker，回退到保留像素的主线程解码。新增 `cancelPending()` 与扫码「取消」按钮，配合运行序号防止取消后迟到结果被当成错误提示。 |
| Node 22.24.0 / 24.24.0 干净构建与测试 | 两个版本各自在全新临时目录执行 `npm ci --ignore-scripts`、`npm run build`、`npm test`、`npm run check:market`、`npm pack --dry-run --ignore-scripts` 全部退出码 0。两次 `client.js` 均为 378,633 字节且逐字节一致，SHA-256 为 `31ffad5b744a80dc7d2b60d2bee8f0606646561693e27a74b0a5feac72795e3f`。 |
| 单测数量 | 共 107 项，`pass: 107, fail: 0, skipped: 0`（含 DSH `0.4.0-rc.1` 官方 `evaluatePluginCompatibility` 集成用例）。`npm audit --audit-level=moderate` 为 0 漏洞。 |
| 打包文件 | `npm pack --dry-run --ignore-scripts --json` 为 18 个文件，与 0.2.1 相同。 |

### 生产 profile 源码软链解耦（发布前基线）

- 修改前在私有权限 `0700` 备份目录中保存了生产 profile 的 `package.json`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、`cordis.yml`、`cordis.patch.yml`（普通文件权限 `0600`），并记录原 `link:` 目标与文件 SHA-256。
- 通过官方 `dsh plugin --profile web add --save-exact dsh-authenticator@0.2.1 --registry=https://registry.npmjs.org` 将生产 profile 中的 `link:` 依赖替换为精确版本 `"0.2.1"`。替换后 `node_modules/dsh-authenticator` 不再是符号链接，安装后的 `client.js` 哈希与原仓库文件逐字节一致，生产 profile `bundles` 仍包含该插件，`dsh-cleanup` 等其他依赖未改动。
- 此操作未重启 `dsh-web.service`（切换前后内容哈希相同），服务保持 active。profile 内既有的 peer 提示经 `pnpm peers check` 确认全部来自 `@deepseek-ai/dsh-feishu` 及其依赖，不包含本插件；未代为批准第三方 `skills` 构建脚本。

### 打包产物隔离 Chromium 端到端验收（23 / 23 通过）

被测对象是 `npm pack` 产出的 `dsh-authenticator-0.2.2.tgz`，安装进全新临时 `DSH_HOME` 的测试 profile（安装目录为普通目录、非源码软链），在 DSH Web `0.4.0-rc.1`（Node.js 24.24.0）与真实 Chrome 中执行：

- [x] 侧栏出现中文「蓝秒验证器」，点击进入面板，`.bs-root` 挂载且 `main` 插槽正常渲染。
- [x] 创建合成密钥库、通过真实添加表单录入 3 个合成账户；打开第二个浏览器标签页并用同一密码解锁。
- [x] A 页连续切换顶栏眼睛：IndexedDB 密文 SHA-256 完全不变（0 次写入），B 页保持解锁。
- [x] A 页切换为「紧凑」视图：B 页同步渲染紧凑列表，且不锁屏。
- [x] B 页打开添加弹窗并填写未保存草稿（服务名、账号、密钥）后，A 页切换排序方式：B 页弹窗保持打开、三项草稿原样保留且不锁屏；关闭 B 弹窗后偏好完成同步仍不锁屏。
- [x] A 页点击「立即锁定」：B 页立即锁屏并显示「已从另一标签页锁定」；两页可用原密码重新解锁。
- [x] A 页置顶账户（账户内容变更）：B 页按 0.2.2 声明的边界仍锁定并提示跨页更新。
- [x] 锁屏状态下分别导入合成 `partial.bluesec`、`volume1.bluesec`：均留在恢复表单并显示「部分备份或分卷备份，锁屏状态下不能用它替换本地密钥库」的完整说明；导入声明数量不一致的文件显示 `badScope` 中文提示；三次拒绝前后本地 IndexedDB 密文 SHA-256 完全一致。
- [x] 解锁后导入 `partial.bluesec`：预览显示「部分备份（仅允许增量合并）」范围卡片和「声明缺失账户数: 2」，按钮为「合并账户」，合并后本地 3 个原账户全部保留并新增 2 个（共 5 张卡）。
- [x] 解锁后导入 `volume1.bluesec`：预览显示分卷警告及「卷序号/总卷数: 1 / 3」，主按钮仍为合并。
- [x] 导入含外部 `icon` / `brandIcon` / `displayName` / `color` 的完整备份：预览出现「有 2 个账户包含外部图标或自定义显示名称等扩展字段…」提示（`{count}` 插值在真实 locale 服务中正常），合并成功且不报 `badParams`。
- [x] 选择体积大于 2 MiB 且小于 16 MiB 的 `.bluesec` 文件：浏览器界面正常解密进入预览（取消预览不落盘）。
- [x] 在页面中注入只接收 `postMessage`、永不回复也不报错的模拟 `Worker`：真实静态二维码识别先进入忙碌态，6 秒看门狗触发后 Worker 被 `terminate()`，主线程回退成功识别出二维码并进入「已识别」核对表单，无残留进度条或错误提示。
- [x] 再次使用假死 `Worker` 粘贴图片后点击「取消」按钮：忙碌进度条和取消按钮立即消失、Worker 被终止且不显示错误；恢复原生 `Worker` 后弹窗正常关闭。
- [x] 验收截图人工查看确认范围警告卡片在深色/浅色主题变量下可读、按钮层级正确。

### 本轮未覆盖、仍需人工或后续验证的项目

以下项目**未**在本次隔离环境中测试，不虚报为已完成：

- [ ] Safari（WebKit）与 Firefox 真浏览器冒烟：重点核对剪贴板权限策略与原生 `<dialog>` 焦点/滚动。
- [ ] 实体摄像头硬件权限弹窗、允许/拒绝路径及系统摄像头指示灯（无头测试环境无物理摄像头；逻辑层保留原有 track 停止与页面隐藏关闭逻辑）。
- [ ] 用户日常已登录生产 origin 的人工点击走查（生产 profile 切换由 Host 端完成并验证服务与组合状态；用户浏览器内的 IndexedDB 不被触碰，页面重载后需用户本人解锁一次）。
- [ ] 独立第三方安全审计（项目仍未做外部安全审计）。

---

## 0.2.1 历史验收记录

2026-12-25，DSH Web `0.4.0-alpha.1`（Node.js 24.24.0）。本次为 DSH 版本适配：仅调整 `engines.dsh` 与发布资料，密钥库、备份、界面和语言资源代码沿用 0.2.0。使用公开 RFC 向量、合成账户和临时数据库，未读取真实账户或备份。

| 检查项 | 本地结果 |
|---|---|
| 版本声明 | `package.json` 与 `package-lock.json` 为 `0.2.1`；`engines.dsh` 由 `^0.3.0-rc.3` 改为 `>=0.3.0-rc.3 <0.5.0`，`engines.node` 仍为 `>=22`。 |
| 范围语义 | DSH 使用 `semver.satisfies(runtimeVersion, range, { includePrerelease: true })` 匹配。新增回归测试确认 `0.3.0-rc.3`、`0.3.0-rc.5`、`0.3.0`、`0.4.0-alpha.1`、`0.4.0`、`0.4.9` 通过，`0.3.0-rc.2`、`0.5.0`、`0.5.1`、`1.0.0` 被拒绝。 |
| 升级指南核对 | 已阅读安装版 DSH `0.4.0-alpha.1` 的升级条目（`v0.3.0-rc.3`、`v0.3.0-rc.4`、`v0.4.0-alpha.1`）：没有插件使用的 `main` / `sidebar.panellist` 插槽、locale 服务、模块清单或 `ctx.effect` 变更。`v0.3.0-rc.5` 到 `0.4.0-alpha.1` 的升级指南目录缺失，已改为直接核对安装包接口。 |
| 接口核对 | 在 DSH `0.4.0-alpha.1` 安装包中确认：`main` 仍按 `key` 分发并提供 `usePanelInfo`；`sidebar.panellist` 仍接受 `id` / `order` / `label`；locale 仍提供 `register` / `bind` / `subscribe` / `getSnapshot`；`dsh.client.platform` / `inject` / `immediately` 清单字段仍被接受。 |
| `npm run check` | Node.js 24.24.0 从 `npm ci --ignore-scripts` 后构建，96 项测试全部通过（新增 1 项范围语义测试）；`client.js` 与 `NOTICE.txt` 构建产物逐字节未变。 |
| `npm run check:market` | 使用 DSH `0.4.0-alpha.1` 的索引解析器与 Discover 搜索实现，通过全部 26 个查询，安装目标为 `dsh-authenticator@0.2.1`。 |
| `npm audit --audit-level=moderate` | 未报告已知漏洞；`npm pack --dry-run --ignore-scripts` 仍为 18 个文件。 |
| 运行加载 | 通过 `plugin_manager` 以 `enabled: true` 触发 profile 重新组合，返回 `application: applied`；`list_plugins` 中 `include:dsh-authenticator` 为 `enabled: true`、`fiberPhase: active`，不再报告 `incompatible-version`。 |
| Client 插槽 | 通过已连接页面的 Inspector 确认：`main` 的 `dsh-totp` 条目与 `sidebar.panellist` 的 `dsh-totp` 条目均为 `active: true`。 |
| 浏览器人工复核 | 本次未执行新的截图与交互流程；面板视觉、扫码、剪贴板、跨标签页等人工项沿用下方 0.2.0 清单，可在当前 DSH `0.4.0-alpha.1` 页面复核。 |

0.2.1 未改动 `client.js`、密钥库格式、备份格式、面板 ID 或语言命名空间，`dsh-totp-v1` / `dsh-totp` / DS01 / BS01 与 0.2.0 完全兼容。npm 版本已于 2026-12-25 发布，`publishTimestamp` 已按注册表时间写入市场索引，线上结果见下文。

## 0.2.1 公开发布

2026-12-25 已完成 `0.2.1` 对外发布与线上验证：

| 项目 | 结果 |
|---|---|
| npm 包 | [`dsh-authenticator@0.2.1`](https://www.npmjs.com/package/dsh-authenticator/v/0.2.1) |
| npm 发布时间 | `2026-12-25T00:23:43.838Z`；`publishTimestamp: 1798158223` |
| npm 发行包 | 18 个文件，`dist.shasum` 为 `9d0565cd655498d53edace5628f7b873b0127f67`；从 npm 下载的 tarball、本地 `dist/dsh-authenticator-0.2.1.tgz` 与 GitHub Release 附件逐字节一致；`latest` 指向 `0.2.1` |
| 线上安装检查 | 临时目录执行 `npm install dsh-authenticator@0.2.1 --ignore-scripts` 后，Host 入口、Client、图标、双语 locale、详情图与全部导出入口均可加载；`engines.dsh` 为 `>=0.3.0-rc.3 <0.5.0` |
| Git 标签 | `v0.2.1` 指向 `3e9511b6f4f027b2e5e0e0945eeba708ddcebac5`，与 npm `gitHead` 一致；索引时间戳更新为后续提交 `266120a` |
| GitHub Release | [`v0.2.1`](https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.2.1)，附件为 `dsh-authenticator-0.2.1.tgz`、`.zip` 和 `SHA256SUMS.txt`；下载附件与本地文件逐字节一致并通过 SHA-256 校验 |
| Pages 与市场索引 | [线上索引](https://xiaoyangren6514.github.io/dsh-authenticator/marketplace/index.json) 与仓库逐字节一致；图标字节一致；DSH 官方解析器接受索引，安装目标为 `dsh-authenticator@0.2.1`，`publishTimestamp` 为 `1798158223`，线上搜索命中「蓝秒验证器」 |
| 发布后回归 | `npm run check` 96 项测试通过；`npm run check:market` 26 个查询全部命中；`npm audit --audit-level=moderate` 无已知漏洞 |

附件 SHA-256：`dsh-authenticator-0.2.1.tgz` 为 `4d38684bf02703c5a079260b65a5b9634b5bffa174424b4f7f4111d6404ced93`，`dsh-authenticator-0.2.1.zip` 为 `da8216b452b6187b38b93aefecbc4e5c9312c75be0250ca5c3896ad656ab62d9`。

已在运行中的 DSH Web `0.4.0-alpha.1` 验证插件加载与 `main` / `sidebar.panellist` 插槽注册；尚未执行完整的浏览器视觉与交互人工验收（面板视觉、扫码、剪贴板、跨标签页等），清单见下文。外部发布顺序和下次发布命令见[发布指南](PUBLISHING.md)。

## 0.2.0 历史验收记录

2026-12-17，DSH Web `0.3.0-rc.3`。使用公开 RFC 向量、合成账户和临时数据库，未读取真实账户或备份。发布收尾验证时间为 2026-12-21。

### 发布前回归

| 检查项 | 本地结果 |
|---|---|
| `npm run check` | Node.js 22.24.0 和 24.24.0 各自从临时目录执行 `npm ci --ignore-scripts` 后构建，均通过 95 项测试，包含 RFC 6238 的 18 个标准向量。两次客户端构建逐字节一致。 |
| `npm run check:market` | DSH 官方索引解析器接受索引，安装目标为 `dsh-authenticator@0.2.0`。Discover 搜索实现命中全部 26 个查询。 |
| 双语展示 | 市场条目及已安装插件使用「蓝秒验证器」和「BlueSec Authenticator」。npm 和索引使用同一组 31 个关键词。 |
| `npm audit --audit-level=moderate` | 本次未报告已知漏洞。 |
| `npm pack --dry-run --ignore-scripts --json` | 测试逐项检查运行时导出、双语详情、图标、许可及包内 Markdown 相对链接。开发文档和 PNG 宣传图保留在源码仓库。 |

`check:market` 从 `DSH_INSTALL_DIR` 指向的 DSH CLI 安装位置加载索引解析器和搜索模块。测试直接查询本地索引，覆盖品牌、中英文认证词、验证码、二维码、otpauth 和加密备份。实际市场安装还需要可用的 npm 版本和在线索引。

### 密钥库与交互

- 使用 `fake-indexeddb` 和 Web Crypto 模拟漏收更新通知。改密、删除、重建后，缓存的旧版本无法解锁或触发备份下载。解密期间替换记录、加密备份期间清除记录均会中止对应操作。
- 校验原子恢复、并发写入、关闭面板后事务完成的通知、后台页重新可见的检查顺序、手动锁定标记与过期异步结果。浏览器同时阻止广播和存储时，应手动确认所有标签页均已锁定。
- 新建和锁屏恢复默认隐藏验证码。旧 DS01 的显式显示偏好保持不变。保留 `dsh-totp-v1`、`dsh-totp`、DS01 和 BS01 标识，兼容此前本地构建。
- 新密码最短 6 个字符，短密码或明显的重复序列只显示提示。切换 DSH 面板时，内存会话在空闲、手动锁定、离开页面或插件卸载前保持有效；返回时重新核对版本与锁定标记。会话存储器不写入存储，计时与时钟回退通过模拟时钟测试。
- 账号、服务和自定义排序分别验证，覆盖字段缺失、同名、分组搜索与置顶边界。交互代码复核还检查了遮挡按钮、长账号换行、排序按钮辅助名称和保存时的重复点击。
- 添加账户窗口的任意子页均监听粘贴，只拦截剪贴板图片文件（兼容 `files` 与 `items`），不再误触发 otpauth 链接校验。无效 TOTP 二维码显示专门提示。
- 照片/截图识别在直接解码失败时对圆点样式二维码做一次灰度和膨胀重试，仅用于选图和粘贴图片（摄像头逐帧仍使用快速路径）；透明图片先铺白底。FIDO/Passkey、HOTP 和迁移码归类为非 TOTP，不显示其载荷。使用合成的圆点 TOTP 二维码与 FIDO 载荷测试，仓库不保存用户图片。

### 浏览器证据及限制

先前本地构建已验证 DSH 的 `main` 与 `sidebar.panellist` 插槽注册，以及 Chromium 中的 Blob Worker 解码、原生 IndexedDB 持久化和跨标签通知。此次修复后的客户端仍需在已登录的独立测试环境中复核以下流程。自动化回归不覆盖系统权限弹窗和用户实际保存文件的行为。

- [ ] 在测试配置安装发行包，检查中英文标题、说明、图标、详情图、明暗主题及 390px 窄屏布局。
- [ ] 用合成账户建库，确认默认隐藏、点击圆点复制、换码提示、拒绝剪贴板权限后的反馈、旧库显示偏好与自动锁定。
- [ ] 创建 6 个字符的简单密码确认可保存并显示建议提示；解锁后切换 DSH 面板再返回，确认无需重复输入密码；超过空闲时间、手动锁定或刷新页面后需重新解锁。
- [ ] 在「手动输入」「二维码」「链接」三个子页分别粘贴二维码截图，确认均能直接识别；检查圆点样式/带中心标志的 TOTP 二维码文件、拖放、Passkey/FIDO 二维码的专门提示、非 TOTP 二维码提示和相机权限拒绝。关闭扫码或隐藏页面后确认摄像头已释放。
- [ ] 对照同一服务的多个账号，验证卡片与紧凑视图、三种排序、快捷键、调整顺序弹窗和焦点返回。
- [ ] 在两个标签页测试改密、锁定、清库和后台恢复。核实旧密码不能打开旧库，过期导出不会发起下载。仅使用可丢弃的测试库。
- [ ] 用独立密码导出，分别确认下载成功和取消的提示。用保存的文件试做合并、锁屏恢复、错误密码和取消操作。

### 公开发布

2026-12-21 已完成 `0.2.0` 对外发布与线上验证：

| 项目 | 结果 |
|---|---|
| npm 包 | [`dsh-authenticator@0.2.0`](https://www.npmjs.com/package/dsh-authenticator/v/0.2.0) |
| npm 发布时间 | `2026-12-21T02:40:00.458Z`；`publishTimestamp: 1797820800` |
| npm 发行包 | 18 个文件，`dist.shasum` 为 `51efe84f1e39ab8306fc11678db709eba14ff158`，与发布包校验一致；`latest` 指向 `0.2.0` |
| 线上安装检查 | 临时目录执行 `npm install dsh-authenticator@0.2.0` 后，Host 入口、Client、图标、双语 locale 和详情图资源均可加载 |
| Git 标签 | `v0.2.0` 指向 `db69c93424759139a70ad015573a6d4bacbd9c9e`，与 npm `gitHead` 一致；索引时间戳更新为后续提交 `88619d9` |
| GitHub Release | [`v0.2.0`](https://github.com/xiaoyangren6514/dsh-authenticator/releases/tag/v0.2.0)，附件为 `dsh-authenticator-0.2.0.tgz`、`.zip` 和 `SHA256SUMS.txt`；下载附件与本地文件逐字节一致 |
| 仓库设置 | Description、Homepage、14 个 Topics 和私有漏洞报告已更新/启用 |
| Pages 与市场索引 | [线上索引](https://xiaoyangren6514.github.io/dsh-authenticator/marketplace/index.json) 与仓库一致；图标字节一致；DSH 官方解析器接受索引，安装目标为 `dsh-authenticator@0.2.0`，线上搜索命中品牌与常见中文查询 |
| 发布后回归 | `npm run check` 95 项测试通过；`npm run check:market` 26 个查询全部命中；`npm audit --audit-level=moderate` 无已知漏洞 |

仍未在已登录浏览器中进行完整 DSH 配置实机安装和 UI 交互验收；人工检查项见上文。外部发布顺序和下次发布命令见[发布指南](PUBLISHING.md)。

本次未进行独立第三方安全审计。绑定真实账户前请妥善保存服务恢复码。
