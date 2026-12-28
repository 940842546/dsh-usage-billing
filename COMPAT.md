# dsh 运行时兼容性核查记录

本文件记录 `dsh-usage-billing` 对 DeepSeek Harness（dsh）各版本的兼容性核查结论，
以及可复现的核查方法。每次 dsh 升级后按「核查清单」跑一遍即可。

> 结论先行：0.1.2-alpha.1 ~ 0.3.0-rc.2 由 0.21.0 及以前支持；0.4.0-rc.1 由 0.22.0 起支持。
> 各次升级所需的插件侧修复已分别发布在 0.8.1 / 0.9.4 / 0.9.5 / 0.9.6 / 0.21.0 / 0.22.0。

## 核查方法（可复现）

```powershell
# 1. 运行时版本与安装位置
dsh --version
Get-ChildItem "$env:LOCALAPPDATA\npm-cache\_npx" -Directory | ForEach-Object {
  $p = Join-Path $_.FullName 'node_modules\@deepseek-ai\dsh\package.json'
  if (Test-Path $p) { "$($_.Name) -> $((Get-Content $p -Raw | ConvertFrom-Json).version)" }
}

# 2. 宿主半是否真的加载（路由 200 = 已挂载并在记账）
Invoke-WebRequest 'http://127.0.0.1:3080/usage-billing' -UseBasicParsing -SkipHttpErrorCheck

# 3. 运行时契约（无需读源码，直接问宿主/客户端）
#    cordis_inspect_query: host Service / host Event / client Service / client Slots / client Theme
#    cordis_inspect_query: host Tool（确认 usage_billing 已注册）

# 4. 版本闸门（复刻 dsh-app-boot evaluatePluginCompatibility）
node -e "const s=require('<npx>/node_modules/semver'); /* 用 package.json 的 peerDependencies 逐条 satisfies(includePrerelease) */"

# 5. 自身回归
node --check lib\client.js; node --check lib\index.js
node test\compat-0.1.6.mjs   # 客户端服务形态/回退
node test\dock-open.mjs      # 面板打开链路（含 portal 断言）
node test\dock-render.mjs    # 渲染冒烟
```

判据：路由 200 + `usage_billing` 出现在 host Tool 目录 + 当日 `byDay` 有新条目，
三者同时成立才算「宿主半真的在工作」；仅「插件未报错」不足以证明。

## 版本矩阵

| dsh 版本 | 结果 | 说明 / 插件动作 |
| --- | --- | --- |
| 0.1.2-alpha.1 ~ 0.1.5-rc.1 | 兼容 | 基线 |
| 0.1.6-alpha.2 | **需修复** | 移除 `sessions.open` 与 `sessions.list.current`；改为 `uiWorkspace.openSession` + `uiWorkspace.selection`，旧运行时自动回退 → **0.8.1** |
| 0.1.7-alpha.1 | **需修复** | `--dsw-specific-menu` 变为带 alpha 色（`#f8f9fa94`），官方面板配 `backdrop-filter`；补同款 `backdrop-filter` → **0.9.4** |
| 0.2.0-rc.1 | **需修复** | 开始强制校验 `peerDependencies`（`^0.1.0-rc.6` 上界 < 0.2.0 被拦）；逐项核实 API 后放宽为 `>=0.1.0-rc.6 <0.3.0-0` → **0.9.5**。同时该版本重装 profile 会丢掉 `cordis.patch.yml` 的挂载行，需补回 |
| 0.2.1-alpha.1 | 兼容 | 无需改动 |
| 0.2.2-alpha.3 | 兼容 | `container-type` 与 portal 契约已存在（非新增） |
| **0.2.2-rc.1** | 兼容（API 层），**面板定位需修复** | 见下节；补 portal → **0.9.6** |
| 0.2.2-rc.2 ~ 0.2.2-rc.5 / 0.2.3-alpha.* | 兼容 | 逐段核对升级指南，本插件使用的面均未变更 |
| **0.3.0-rc.1** | **需修复（版本门禁）** | 见「0.3.0-rc.1 详细核对」→ **0.21.0** |
| **0.3.0-rc.2** | 兼容 | 无需改动。rc.1→rc.2 唯一升级指南条目是 CUA 移入内置插件配置（本插件未用）；插件仍为 0.21.0，`engines.dsh: >=0.1.0-rc.6` 通过门禁 |
| **0.4.0-rc.1** | **需修复（服务键）** | 0.4.0-alpha.2 的 `cordis-std-timer`：`inject` 中的 `timer` 改为 `std:timer`；发布 0.22.0，引擎下限升到 `>=0.4.0-rc.1` |

## 0.3.0-rc.2 核对

- 运行时：`dsh 0.3.0-rc.2`（npx 目录 `c8633a242642d858`）
- 升级指南：`v0.3.0-rc.1` 段仅 `cua-bundle-retired`（CUA 从可选组合包移入内置插件配置）；`v0.3.0-rc.2` 段仅 `cua-native-cleanup`（make clean）——均不涉及本插件
- 宿主服务签名与 rc.1 一致（`tools.register(tool)` 单参、`webServer.register(route)` 等前后未变）
- Client 4 个 slot 仍在：`settings.section` / `conversation.composer.dock` / `sidebar.footer.action` / `shell.overlay`
- 活体：`GET /usage-billing` **200**，schema 13、价目 71、节假日 73；`view=dock|card|alerts` 均 200；`POST action=budget` 200；`usage_billing` 工具已注册
- 测试：compat-gate 12/12、host-route 48/48、compat 8/8、dock-open 16/16、render 2/2

## 0.3.0-rc.1 详细核对

上一版声明 `peerDependencies: { "@deepseek-ai/dsh-tools": ">=0.1.0-rc.6 <0.3.0-0" }`，
上界 `<0.3.0-0` 把 0.3.x 全部拦下，宿主报
`incompatible-version` 并跳过 bundle / 禁用 `usage-billing` 行。

### 版本门禁（0.21.0 修复）

改为 `engines.dsh: ">=0.1.0-rc.6"`（**无上界**），并把同名 peer 范围对齐。
依据 `dsh-app-boot` 的 `unmetRequirements`：`engines.dsh` 存在时**单独决定**，
peerDependencies 被忽略，判定用 `semver.satisfies(v, range, { includePrerelease: true })`。

0.21.0 时的 `test/compat-gate.mjs` 覆盖 12 个版本：仅 `0.1.0-rc.5` 被拦，其余通过。
0.22.0 起下限升到 `>=0.4.0-rc.1`（需要 `std:timer`），该测试改为覆盖 7 个版本：
0.3.0-rc.2 / 0.4.0-alpha.1~3 被拦，0.4.0-rc.1 / 0.4.0 / 1.0.0 通过。

> 取舍：无上界意味着未来大版本若破坏 API，插件仍会加载并可能报错。这是刻意的选择
> ——宁可暴露真实错误，也不要因为一个写死的上界把插件整体禁掉。发现不兼容时再发新版收紧。

### 面核对（逐段读 `docs/upgrade-guide` v0.2.2-rc.2 → v0.3.0-alpha.1）

| 面 | 结论 |
| --- | --- |
| `ctx.sessionQuery.listSessions/readSession/readTitle` | 仍在，签名不变 |
| `ctx.fs.resolve/readText/writeText/listDir/stat` | 不变 |
| `ctx.sandboxPolicy.workspaceRoot/resolve` | 不变 |
| `ctx.tools.register(tool)` | 只剩一个参数（旧版第二参数已移除），本插件本就单参调用 |
| `ctx.credentials.resolve(ref)` / `ctx.timer.*` | 不变 |
| `llm/stream` waterfall | 仍在（`dsh-llm` 内部 `ctx.waterfall(this,'llm/stream',…)`） |
| `TokenUsage` | `inputTokens` / `outputTokens` / `cacheReadTokens?` / `cacheWriteTokens?` 不变 |
| 会话日志事件 | `request/header`（`data.header.config.model`）与 `assistant/message`（`data.usage`）均仍在 `KNOWN_SESSION_EVENT_TYPES` |
| `SessionLogSnapshot.events` / `SessionRecord.header` | 结构不变 |
| Client slots | `settings.section`、`conversation.composer.dock`、`sidebar.footer.action`、`shell.overlay` 全部仍在；被删的 `settings.plugins.tab` 本插件未用 |
| Client 服务 | `slots.inject/register`、`locale.register/bind`、`uiWorkspace.openSession`、`timer` 不变 |
| **`webServer.register`** | **默认 `auth: 'required'`（0.3.0 变更）**；本插件路由一直是公开的，按指南显式声明 `auth: 'anonymous'`，避免无认证提供方时 503 |

## 0.2.2-rc.1 详细核对

核查日期：2026-11-05 ~ 11-06；运行时 `0.2.2-rc.1`；插件 v0.9.5（修复后 0.9.6）。

活体证据：`/usage-billing` → 200（累计 5957 次 / ¥159.69，当日 363 次 / ¥26.49）；
`usage_billing` 在 host Tool 目录中；`meta.schemaVersion = 10`。

### Host 面（`cordis_inspect_query` host Service / Event）

| 依赖 | 状态 |
| --- | --- |
| `fs`（`resolve`/`stat`/`readText`/`listDir`/`writeText`/`editText`） | 不变（新增 `watch`/`patchText`/`deleteFile`/`moveFile`，未使用） |
| `sandboxPolicy`（`workspaceRoot`/`resolve`） | 不变（新增 `additionalWritableRoots`） |
| `sessionQuery`（`listSessions`/`readSession`/`readTitle`） | 不变 |
| `webServer.register` | 不变（形参放宽为 `WebRoute \| WebResourceRoute`） |
| `tools.register(definition, options?)` | 不变（`schemas`/`execute` 改了，未使用） |
| `credentials` / `agents.currentInitiator` / `timer` | 不变 |
| `llm/stream` waterfall | 不变（`this: LlmRuntime, options, next`） |
| `TokenUsage` 字段 | 不变（`inputTokens`/`outputTokens`/`cacheReadTokens?`/`cacheWriteTokens?`） |
| `defineTool`（dsh-tools 0.2.2-rc.1） | 存在，契约一致（新增 `deferLoading`/`projectContent` 可选） |

本版与插件无关的改动：新增 `actionCards`/`translator`/`cotTranslation`/`worktrees`/
`workingDirectory`/`webApp`/`cuaAccess`/`forge`；移除事件 `agent/request`、
`settings/updated`；`tools` 移除 `presentAs`/`executionMode`。

### Client 面

| 依赖 | 状态 |
| --- | --- |
| `locale.register/bind` | 不变 |
| `sessions.list` 快照 store | 仍在（`SessionListState` 自 0.1.6 起无 `current`，已有回退） |
| `uiWorkspace.openSession` + `selection` store | 不变 |
| `slots.inject/register`、`__ModuleLoader__`、`dsh.client` 清单 | 不变 |
| 4 个挂载点 | 全部在：`conversation.composer.dock` / `sidebar.footer.action` / `shell.overlay` / `settings.section` |
| 主题 token | `--dsw-specific-menu`（现间接引用 `--dsw-menu-surface-fill`）、`--dsw-menu-backdrop-filter`、`--dsw-elevation-prominent`、`--dsw-alias-bg-layer-1` 全在 |

### 本版导致的面板缺陷（0.9.6 修复）

官方在 `conversation.composer.dock` 的 Slot 契约中写明：

> fixed overlays must portal to the document body because the docked composer contains them

对应 CSS：会话激活态下 `.composerSeat` 带 `will-change: transform`
（`[data-phase=active]` 时生效），会为 fixed 后代创建包含块。我们的详情面板原先就地渲染在
dock 内，视口坐标被按该祖先解释，结果**掉到屏幕下方并被裁切**（用户截图证实）。

修复：`require("react-dom").createPortal(panel, document.body)`，`require` 用 try/catch
包裹，取不到时回退就地渲染；同时给面板加 `max-height: calc(100vh - 24px)` + 滚动。

> 注：动态 cordis 插件（`cordis_run`）确实拿不到 `react-dom`（closure traps），但本包是
> `dsh.client` 的 ModuleLoader bundle，`require` 面与官方 `ui-conversation` 相同，可以使用。

## 已知注意事项

1. **peer 上界**：当前 `>=0.1.0-rc.6 <0.3.0-0`。dsh 发布 0.3.x 时必须先核查再放宽，否则会被闸门拦下。
2. **profile 重建会丢挂载行**：重装/重建 profile 后若面板消失、路由 404，先检查
   `~/.dsh/profiles/<profile>/cordis.patch.yml` 是否还有：
   ```yaml
   - insert:
       - id: usage-billing
         name: 'dsh-usage-billing'
   ```
3. **link: 安装的 junction 与机器绑定**，换机需重建（npm 安装无此问题）。
4. **面板定位依赖 portal**：若后续改动去掉 `createPortal`，需同时确认 `composerSeat`
   的 `will-change` 是否仍存在。

## 核查清单（每次 dsh 升级后）

- [ ] `dsh --version` 与 npx 缓存里的版本一致
- [ ] `/usage-billing` 返回 200，且 `byDay` 有当日条目（证明 `llm/stream` 仍在记账）
- [ ] `usage_billing` 仍注册为可调用 Tool
- [ ] host：`fs` / `sandboxPolicy` / `sessionQuery` / `webServer` / `tools` / `credentials` / `agents` / `timer` 签名
- [ ] host 事件：`llm/stream` waterfall + `StreamChunk.usage` 形状
- [ ] client：`locale` / `sessions.list` / `uiWorkspace` / `slots` + 4 个挂载点
- [ ] 主题 token：菜单底色、backdrop-filter、elevation、layer-1
- [ ] peer 闸门模拟（含下一个大版本的 prerelease）
- [ ] `node --check` + 三个测试脚本
- [ ] 手动：开一次详情面板，确认出现在触发器上方而不是屏幕外
