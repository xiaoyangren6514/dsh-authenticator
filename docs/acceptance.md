# 蓝秒验证器 0.2.1 验收记录

2026-12-25，DSH Web `0.4.0-alpha.1`（Node.js 24.24.0）。本次为 DSH 版本适配：仅调整 `engines.dsh` 与发布资料，密钥库、备份、界面和语言资源代码沿用 0.2.0。使用公开 RFC 向量、合成账户和临时数据库，未读取真实账户或备份。

## 0.2.1 适配验收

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
