# 工作区迁移（Workspace relocation）

把某个 DSH 数据目录（home）里的工作区与会话，**复制**到另一个 home 下的新路径，并让目标端的 DSH 能正常列出、打开这些会话。

## 为什么需要专门的迁移

DSH 判断「会话属于哪个工作区」用的是字符串相等：

```
realpath(会话 header 里的 cwd) === workspace.path
```

并且会话文件**只**存放在按 cwd 推导出来的目录里：

```
<home>/sessions/<projectKey(header.cwd)>/<session-id>/session.v4.jsonl.zstd
```

`projectKey` 把 `/ \ :` 变成 `-`、其它非法字符变成 `~XXXX`、去前导 `-`、截 251 字符、前后包 `--`。所以仅仅把目录挪走或只改注册表，会话就会从工作区里消失。

另外会话日志是**多帧 zstd**（每批事件一帧，header 单独占第一帧），整文件「解压→改→重压」会丢掉全部事件。正确做法是只替换第一帧，其余帧原字节保留。

## 工具

| 工具 | 作用 |
| --- | --- |
| `workspace_relocate_status` | 只读：列出探测到的 home（`DSH_HOME`、`~/.dsh`、`~/.dsh-community`）、各自的工作区、路径是否存在、违规会话数 |
| `workspace_relocate_plan` | 只读预演：哪些工作区会被复制/复用，每个会话的内容取自源还是保留目标、是否需要搬目录与改写 cwd、有无冲突 |
| `workspace_relocate_apply` | 执行迁移（需 `confirm: true`）：复制目录 → 补齐会话 → 搬会话目录 → 改写 header → 改注册表 → 写备份 |
| `workspace_relocate_verify` | 只读：按 DSH 真实规则核对某个 home（cwd 相等 + 文件位于 projectKey 目录） |
| `workspace_relocate_backups` | 只读：列出可回退的备份 |
| `workspace_relocate_rollback` | 回退（需 `confirm: true`）：恢复注册表、搬回会话目录、还原被覆盖的会话文件、删除迁移新建的会话 |

## 典型流程

1. `workspace_relocate_status` 确认两端的 home 与工作区。
2. `workspace_relocate_plan` 看清楚会做什么。
3. 关闭除当前工具宿主之外的 DSH 客户端（避免同时写同一 home）。
4. `workspace_relocate_apply { confirm: true }`。
5. **重启目标端 DSH**，确认工作区的会话数与路径。
6. 需要撤销时 `workspace_relocate_rollback { confirm: true }`。

## 同步策略

- 工作区目录：复制（源目录保留），逐文件 SHA-256 比对；目标已存在且完全一致则复用，不一致则中止。
- 会话内容：按「有效事件行」判断谁更新——忽略 `session/end-seed` 与 `interrupted-tool-result` 这类合成事件；源端是超集才复制，目标端更新则保留目标；双方分叉且源端明显更长时以源端为准（会同时计入冲突数并备份目标文件）。
- 压缩日志：只替换 header 帧，写前写后双校验（帧数、尾部帧字节、回读 cwd）。
- 注册表：改 `storages/workspace.json` 的 `path` 并保持 `sessionIds`；目标已有同路径工作区时合并。

## home 解析

`home` 参数省略时依次尝试：`DSH_HOME` → 由 `DSH_PROFILE_DIR`（`<home>/profiles/<name>`）反推 → 候选中唯一拥有工作区注册表的 home。都失败时会在错误里列出候选，请显式传 `home`。

宿主插件不在热更新范围内：修改本插件源码后需要重启 DSH 才会加载新模块。

## 限制

- 迁移写的是**目标 home** 的文件；如果目标 DSH 正在运行，重启前不要在该端增删工作区，否则内存态可能覆盖文件。`apply` 是幂等的，可直接重跑。
- 不迁移源 home 里未登记在任何工作区的孤儿会话（例如子代理会话）。
- 会话正文里历史工具调用记录的绝对路径不会重写（只影响可读性）。
- `targetRoot` 只是复制目标根目录，不是 DSH 的默认新建工作区路径。

## 排障

- **本地目录安装（link）还挂着时，不要再用 `github:` 安装同一个包**：pnpm 可能跟随 `node_modules` 里的 junction 清理被链接目录（曾因此删掉过 `.git`）。先 `remove_bundle`，确认 `node_modules` 下该目录已消失，再从 GitHub 安装。
- 宿主插件不做跨包代际的热更新：替换包来源后需要重启 DSH 才会加载新模块。
## 界面（v0.2.0）

侧栏出现「迁移」入口，打开后是三步引导页面：

1. **选择目录**：源 home、目标 home、目标根目录（带检测到的候选下拉），点「预演下一步」。
2. **预演确认**：逐工作区勾选、查看源/目标路径与会话数、冲突提示；勾选「已关闭其它客户端」与确认项后「开始迁移」。
3. **执行与校验**：显示复制/搬目录/改写/冲突/失败计数，按钮「重新校验」按 DSH 规则复核归属；下方列出可回退备份，一键回退。

设置页也有「迁移」分节入口。页面通过同源 `/workspace-relocate/api/*` 路由调用宿主，与 Agent 工具共用同一套实现。
### 会话级选择（v0.2.1）

预演页里每个工作区可展开「选择会话」：逐条勾选要迁移的会话（显示大小、最后更新时间、内容状态：源端更新 / 目标端更新 / 两边一致 / 冲突），支持全选、全不选。取消勾选的会话不会被复制、搬目录、改写或登记。

### 更新提示

页面顶部会对比已安装版本与 GitHub 最新 tag：有新版本时显示提示与「复制更新命令」，命令为：

```
dsh plugin --profile <profile> add github:Aj-LLY/dsh-relocate
```

宿主插件在 DSH 启动时加载，**更新后需要重启 DSH**；DSH 不支持在不重启的情况下替换宿主插件代码（客户端代码的热更新只在 `pnpm run dev:web` 观察模式下生效）。
### 目录识别（v0.2.2）

源 / 目标改为下拉选择，每项显示「软件名 — 数据目录」：官方客户端读取默认 `~/.dsh`；社区版桌面客户端会在 home 里写 `community-home.json`，由此识别为「DeepSeek Harness Desktop（社区版）」并显示其版本。页面下方还会列出每个目录的工作区数、会话数与最后使用时间，避免两个相似路径混淆；需要非常规路径时可切到「手动输入路径」。

预演表格与会话列表放在固定高度的滚动容器里（约 52vh），长列表可上下滚动。
### 布局与命名（v0.2.3）

- 迁移页外层容器占满主区高度并启用纵向滚动（`wrel-page`），内容再居中在 `wrel-wrap` 里；长页面可以滚动到「开始迁移」按钮，右侧会出现滚动条。
- 侧栏入口与设置分节统一改名为「工作区迁移」。
### 目标根目录（v0.2.4）

「目标根目录」不再写死：默认取**目标端软件的默认工作区目录**（`default-workspace` 的父目录，例如官方端是 `~\Documents\deepseek-harness`），并列出该 home 里已有工作区所在的目录作为候选。也可以选「手动选择目录…」：

- 直接输入路径；或
- 点「浏览…」用内置目录浏览器（盘符 → 逐级进入，可「上一级」「选此目录」）。

新增宿主接口：`GET /workspace-relocate/api/roots?home=` 与 `GET /workspace-relocate/api/browse?path=`。
### 一键更新（v0.2.5）

页面更新横幅新增「立即更新」：宿主执行 `dsh plugin --profile <当前 profile> add github:Aj-LLY/dsh-relocate`，替换 profile 里的插件包（**不需要先卸载**），完成后提示重启 DSH。

接口：`POST /workspace-relocate/api/update { confirm: true }`。

宿主插件在 DSH 启动时加载，因此「更新文件」与「生效」之间必须有一次重启；这是 DSH 的加载机制，插件无法在运行中替换自身代码。
### 迁移工作台（v0.3.0）

同一入口下分三个标签页，把「同机换路径」与两类「跨机迁移」放在一起：

| 标签页 | 能力 | 依赖 |
|---|---|---|
| 本地迁移 | 本插件自带：复制目录、搬会话目录、改 header cwd、校验、回退 | 无 |
| 跨机搬家 | 探测 `dsh-workspace-migrate`：未安装可一键安装；已安装显示版本与入口（设置 → 迁移到另一台电脑） | 可选 |
| 持续同步 | 探测 `@dpskk2/dsh-chatsync`：未安装可一键安装；已安装可跳转到其侧栏「同步」页面 | 可选 |

设计取舍：**不复制上游代码**。两个上游都是 MIT，但按其原有身份独立维护、独立更新；本插件只做「入口统一 + 能力探测 + 一键安装 + 互斥提示」。迁移前请先在「持续同步」页暂停自动同步，避免两边同时改写 `storages/workspace.json`。

接口：`GET /workspace-relocate/api/capabilities`、`POST /workspace-relocate/api/capabilities/install { id, confirm: true }`（安装后自动写入 profile 的 `dsh.profile.bundles`，重启生效）。
## 鸣谢

本插件的「跨机搬家」与「持续同步」是**合入上游代码**实现的，两者均为 MIT，源码原样保留在 `lib/migrate/`、`lib/chatsync/`（各自的 LICENSE 同时保留）：

| 上游插件 | 作者 | 在本插件中的角色 | 链接 |
| --- | --- | --- | --- |
| **dsh-workspace-migrate** | [lij0000-arch](https://github.com/lij0000-arch) | 跨机一次性搬家：导出 `.dshmig`、导入时用官方服务重建会话 | <https://github.com/lij0000-arch/dsh-workspace-migrate> |
| **dsh-chatsync** | [dpskk2](https://github.com/dpskk2) | 跨机持续同步：私有 Git 仓库双向同步会话/附件/设置/项目文件 | <https://github.com/dpskk2/dsh-chatsync> |

感谢两位作者的实现。上游代码按其原始 MIT 许可分发，本插件只做统一入口、合入挂载与本地迁移能力；如需单独安装上游，见各自仓库。

## 合并结构（v0.4.0）

```
index.js             宿主入口：本地迁移引擎 + 挂载两个上游宿主端
client.src.js        本插件 UI（本地迁移页、标签页）
client.js            构建产物：本插件 UI + 两个上游浏览器端（scripts/build-client.mjs 生成）
lib/migrate/            dsh-workspace-migrate（原样，MIT）
lib/chatsync/           dsh-chatsync（原样，MIT）
```

- 上游宿主端通过 `ctx.inject(<其 inject 列表>)` 在同一个宿主上下文里 `apply`；
- 若检测到用户另外独立安装了某个上游，内置副本自动让位，避免重复挂载与路由冲突；
- 上游浏览器端在构建时提取 `factory` 函数体，合并进同一个模块并在 `apply` 里依次挂载。
### 统一入口与代码结构（v0.5.0）

**一个入口**：侧栏只有「工作区迁移」一项。三个能力都在同一个页面的标签里：

| 标签 | 内容 |
| --- | --- |
| 本地迁移 | 本插件自带的同机换路径流程 |
| 跨机搬家 | 直接渲染合入的 `dsh-workspace-migrate` 面板（导入/导出） |
| 持续同步 | 直接渲染合入的 `dsh-chatsync` 同步面板；仓库配置仍在 设置 → 同步 |

合入的上游 UI 在构建层被拦截：`sidebar.panellist` / `main` 的注册不落到宿主，组件收进 `window.__WREL_VENDOR_VIEWS__` 由本页面渲染；只有启动提示 overlay 与同步配置设置分节继续交给宿主。

**代码结构**：

```
index.js                 入口：组装（挂载上游、注册路由、注册工具）
lib/engine.js            本地迁移引擎
lib/host/util.js         日志 / 序列化 / home 归一化
lib/host/guard.js        HTTP 守卫与 JSON 辅助
lib/host/routes.js       HTTP 接口
lib/host/tools.js        6 个 Agent 工具
lib/host/vendors.js      合入上游宿主端
lib/host/update.js       版本检查与一键更新
lib/host/capabilities.js 能力探测与安装
client.src.js            浏览器端 UI 源码
scripts/build-client.mjs 把 UI 与上游浏览器端合成 client.js
```
### v0.5.1：合入代码并入 lib、捕获加固

- 上游代码从 `vendor/` 移到 `lib/vendored/`（仍是原样 MIT 代码与 LICENSE），成为插件代码的一部分，可直接增删改查；
- 上游 UI 挂载时对 `ctx.get(...)` 做了 try/catch 兼容（cordis 对未 inject 的服务会抛错，之前导致「跨机搬家」面板取不到）；
- 合入面板挂载失败时，页面会显示真实错误文本（`window.__WREL_VENDOR_ERRORS__`），而不是只提示"未取到"。
### v0.5.3：代码并入 lib、去掉跳转入口、更新检查改为手动

- 两个上游代码目录改为 `lib/migrate/`、`lib/chatsync/`（原样 MIT + LICENSE），与 `lib/host/`、`lib/engine.js` 同级，属于插件自身代码，可直接修改；
- 页面不再提供「打开设置页 / 打开独立页面」按钮：所有配置都在当前标签内；
- 打开页面不再自动访问网络：版本信息取自本地 `/status`，只有点「检查更新」才会执行 `git ls-remote`。
### v0.6.0：同步配置改由插件自己渲染

「持续同步」标签不再渲染 ChatSync 的整块面板（它的 `/dsh-sync/api/status` 在合并宿主里返回空 400），改为插件自己的配置表单，只调用稳定接口：

- `GET /dsh-sync/api/config`（读取）、`POST /dsh-sync/api/config`（保存）
- `GET /dsh-sync/api/startup`（启动同步阶段）
- `POST /dsh-sync/api/run`（立即同步）

表单包含：私有仓库地址、分支、自动同步间隔、自动同步开关、同步工作区文件、启动时拉取、退出时推送，以及「保存配置 / 立即同步 / 重新读取」。同步引擎与 ChatSync 完全一致，只是界面由本插件提供。
### v0.7.0：上游引擎并入本插件命名空间

- 上游引擎不再对外暴露自己的 API：`/dsh-sync/api/*` → `/workspace-relocate/api/sync/*`，`/api/dsh-migrate/*` → `/workspace-relocate/api/migrate/*`，`/api/dsh-session-path/*` → `/workspace-relocate/api/migrate-session-path/*`；实测路由 54 条，旧前缀 0 条。
- ChatSync 的前端 bundle 不再打进本插件：持续同步页由本插件自绘（仓库地址、分支、间隔、自动同步、工作区文件、启动拉取、退出推送、立即同步），只调用稳定接口。
- 浏览器端从 387 KB 降到 169 KB（只保留本插件 UI + 合入的 migrate 面板，且其 API 前缀已改写）。
- 宿主结构：`lib/host/vendors.js` 负责"录制上游路由 → 改写到本插件命名空间 → 注册到真实 webServer"，异常写入 `%TEMP%\wrel-vendor-error.log`。
### 更新机制（v0.7.1）

DSH 宿主插件在启动时加载模块，运行中无法替换自身代码；因此"更新"分两步，但**都不需要卸载**：

1. **检查更新**：页面顶部显示当前版本；打开页面时最多每天自动检查一次（结果缓存在 localStorage 的 `wrel:update-check`，24 小时有效），也可以随时点「检查更新」手动触发。
2. **一键更新**：发现新版本后点「立即更新」，宿主执行 `dsh plugin --profile <当前 profile> add github:Aj-LLY/dsh-relocate`，直接替换 profile 里的插件包（不卸载、不手敲命令）。
3. **重载页面**：更新成功后出现「重载页面」按钮，浏览器端代码立即换新；宿主编排的部分需要重启 DSH 才生效（这是 DSH 的加载机制）。
### v0.7.3：migrate 接口接入同源校验替身

migrate 引擎用宿主的 `connection` 服务做身份校验；合并挂载时它拿不到该服务，导致所有接口 401。现在桥接层在挂载时提供等价的同源校验：

- 跨站（`sec-fetch-site: cross-site`）、跨源、`Origin: null` 的请求一律 403；
- 同源请求（含无 Origin 的本地请求）放行；
- 迁移相关的写操作仍然只在本地同源页面可用，与 DSH 自身的围栏语义一致。
### v0.8.0：契约收口

- 对外只有 `/workspace-relocate/api/**`（宿主实测 71 条路由，0 条旧前缀）：本地迁移、导出/导入、会话路径、同步全部走本插件契约；
- 上游只作为**内部引擎**：`lib/host/upstream/rpc.js` 记录其路由并在进程内分派，不注册到真实服务器；`migrate.js` / `sync.js` 负责把契约请求翻译成引擎调用；
- 浏览器端不再打包任何上游客户端：`client.js` 约 80 KB，只含本插件 UI；
- 「跨机搬家」三个子标签（导出 / 导入 / 会话路径）与「持续同步」配置页全部由本插件自绘。
### v0.8.7：本地迁移浏览用原生框、上游客户端文件移除

- 「本地迁移 → 目标根目录」的「浏览…」改为优先调用宿主原生目录选择器（同导出/导入页），不支持时回退内置模态框；
- 仓库中不再保留上游浏览器端源码（`lib/migrate/client.js`、`lib/chatsync/lib/client.js` 已删除），`client.js` 完全由本插件 `client.src.js` 构建；
- 上游的宿主引擎仍在（`lib/migrate/index.js`、`lib/chatsync/lib/**`），作为内部引擎被 `lib/host/upstream/*` 适配。
### v0.9.0：持续同步改为本插件自研引擎

- 新增 `lib/host/sync-engine/`（config / git / snapshot / merge / index），完整负责「校验 → 拉取 → 合并 → 提交 → 推送」；
- 上游 `lib/chatsync` **已删除**，不再被挂载或调用；`/sync/*` 契约改由自研引擎提供；
- 配置保存在 `~/.dsh/workspace-relocate-sync.json`；首次使用会自动沿用旧 `dsh-sync.json` 的 remote/branch/enabled（只读，不覆盖旧文件）；
- 写盘前备份到 `~/.dsh/sync/backup-<时间>/`；冲突时本机原件不动，远端版本另存到 `~/.dsh/sync-conflicts/`；
- 本地 bare 仓库双端对拍验证：A 推送 → B 拉取到会话与工作区登记；冲突场景本机内容未被覆盖、远端版本已另存。
### v0.9.1：只读工具 + 冲突/回执/清理 + 启动自动同步

- 新的 3 个只读 Agent 工具：`sync_status`（配置与上次结果）、`sync_preview`（待同步统计）、`sync_doctor`（Git/Node/工作树/配置诊断）；均不联网、不写盘、不返回会话正文。
- 冲突原件：`GET /sync/conflicts` 列表（带定位元数据）、`POST /sync/conflicts/restore`（覆盖前先备份）。
- 清理：`POST /sync/cleanup {days}` 删除超期的冲突原件与同步前备份（默认 30 天）。
- 设备回执：每次同步把 `devices/<deviceId>.json` 提交进仓库，状态里可直接看到其他设备最近一次同步。
- 启动自动同步：配置 `enabled: true` 时，DSH 启动 6 秒后后台执行一次（失败只记日志，不阻塞进入）。
- 项目文件路径映射：同步页可逐工作区填写本机目录，保存到配置的 `workspacePaths`。
- 私库校验：HTTPS 地址要求匿名读取失败；SSH/本地路径跳过该校验（新增提示）。
### v0.9.2：冲突并排对比、设置/指令投影、退出同步、代际比较

- 冲突并排对比：同步页「冲突原件 → 对比」打开左右两列消息视图，差异行高亮；`POST /sync/conflicts/detail {id}`。
- 设置与指令投影（可选开关）：同步 `AGENTS.md` 与 `skills/`；设置白名单（`settings.json` / `profile-settings.json`，实验性）。
- 退出同步：注册进程 exit 钩子，配置 `enabled` 且 `autoPushOnExit` 时退出前同步一次（run 为同步实现，可在 exit 阶段执行）。
- 代际比较：会话按 `session.v<N>.jsonl.zstd` 的代际号优先，高代际视为更新；同代际才做事件前缀比较。
- 同步页新增：启动拉取 / 退出推送 / 指令与技能 / 设置白名单 四个开关。
### v0.10.0：数据安全与可靠性补齐

- **项目文件双向合并**：上传不再整树覆盖远端——本地缺失的补入，内容不同的保留远端并把本地写入 `projects/<id>/.conflicts/`，远端独有文件不丢；
- **地址校验**：拒绝明文 `http://`、带用户名/令牌的 URL、无法识别的格式；**私库校验 fail-closed**（匿名可读→拒绝；401/403→放行；网络/证书/超时→拒绝上传）；
- **重叠校验**：项目目录等于/包含/被包含于 DSH 数据目录时拒绝取回，避免绕过会话保护；
- **大文件与密钥扫描**：单文件 >100 MiB 不入包并记录；上传前扫描项目文件（≤8 MiB）中的疑似密钥，只提醒不阻断；
- **退避重试**：启动自动同步按 5s/15s/30s/60s 重试；
- **发送保护**：同步进行中拦截会话发送（注入 `sessionController.prompt`）；
- **进度与取消**：状态写入 `progress`，`POST /sync/cancel` 置取消位，各阶段检查后中止；
- **备份恢复**：`GET /sync/backups` 列表 + `POST /sync/backups/restore`（当前内容另存 `sync/restore-<时间>`）；
- **回执过期**：超过 30 天的设备回执标记 `expired`；
- **设置版本记录**：`settings-version.json`（schema/host/时间）；远端 schema 更高时只提醒不覆盖；`POST /sync/settings/clear` 清除。
### v0.10.1：行号级对比、冲突另建会话、可配置设置路径

- 冲突对比改为**行号级**：左右两列原始日志行 + 行号，差异行高亮，两侧滚动同步；
- 「另建会话」：把冲突原件复制为新的 session 目录并改写 header 的 id/标题（其余 zstd 帧字节不变），重建后自动挂到对应工作区；实测 3 帧会话改写成功、cwd 保留；
- 清理保护：`state.protectedBackups` 中的备份不删；
- 设置投影支持 `settingsPaths` 自定义相对路径（文件或目录），默认仍为 `settings.json` / `profile-settings.json`；
- 同步结果消息带上本次快照字节数。
### v0.10.3：冲突策略、进度字节/速度、设置接管

- 项目文件冲突策略可配置：`keep-both`（默认，远端保留 + 本地副本）/ `keep-remote` / `keep-local`（远端另存）；
- 同步进度：状态写入 `stage / bytes / elapsedMs / speedBps`，页面在同步期间每 800ms 轮询并显示「阶段 · KB · KB/s」；
- 设置版本接管：检测到远端 `settings-version.schema` 高于本机时弹窗，可「清除并接管」或稍后处理；
- 附件 >100 MiB 跳过并警告；会话日志 >100 MiB 记警告（仍上传，避免丢会话）；
- 旧格式会话（`session.jsonl` 纯文本）按第 0 代参与行级比较；
- 关于「设置 schema 对齐」：实测 DSH 的设置主要存于浏览器 localStorage（LevelDB），文件侧 `desktop/settings.json` 仅含更新开关，因此设置投影保持「可配置白名单」策略，并在文档中注明限制。
### v0.10.5：代际唯一性、旧打包跨度、attach 链路验证

- 代际处理：DSH 只认 `session.v4.jsonl.zstd`；非规范代际文件（如 v5、纯文本 v4）不再复制成杂文件，而是作为历史版本另存到 `sync-conflicts/…-generation-*` 并记 warning；
- 同代际多文件：判定为歧义，跳过覆盖、保留双方（本机不动，远端另存）；
- 旧格式（v0/v1 打包）：对纯文本 `session.jsonl` 做启发式跨度检查（顺序/负数/越界），只提醒；
- attach 链路：本机模拟 `workspaceRegistry` 钩子验证通过（新会话 3 帧、attach 收到匹配 id 与 cwd）。
### v0.10.6：GitHub 默认仓库、登录帮助与代理

- 「连接方式」可选：GitHub 默认私有仓库（dsh-sync）/ 自定义地址；
- 默认仓库：`gh` 已安装且已登录时，点「使用默认仓库并继续」自动创建或复用 `<账号>/dsh-sync` 私有仓库并填入地址；未登录时给出终端命令提示；
- 登录帮助：页面内展示 `gh auth login --hostname github.com --git-protocol https --web`、`git ls-remote`、`ssh-keygen` 等命令；
- 代理：配置新增 `proxy`，留空或 `auto` 时自动读取 Windows 系统代理，网络操作（fetch/push/私有校验/gh）统一使用；
- 新契约：`GET /sync/onboarding`、`POST /sync/github/connect {confirm}`。
- 本机实测：gh 2.106.1 已安装但未登录，`/sync/onboarding` 返回 `authed:false` 与登录错误原文，`connect` 返回可操作的提示而不是静默失败。
### v0.10.8：同步状态总览卡片

同步页顶部改为完整状态卡片，替代原来只有「模式 / 远端」的一行：

- 模式（自动/手动）、远端（未配置时黄色告警）、分支；
- GitHub CLI 状态：检测中 / 未安装 / 未登录 / 已登录（账号）；
- 冲突原件数量、设备 id（前 8 位）；
- 上次同步：时间、拉取文件数、冲突数、是否推送；从未同步时给出下一步提示；
- 其他设备回执（最多 3 条，过期会标注）。
### v1.0.1：同步页样式优化

- 状态总览改为栅格卡片：模式 / 远端仓库 / 分支 / GitHub CLI / 冲突原件 / 本机设备，长地址自动换行，底部虚线分隔「上次同步」与设备回执；
- 表单字段两列自适应栅格（仓库地址 + 代理、分支 + 间隔）；
- 同步开关收进带边框的分组（「同步内容与触发」），冲突策略单独成节（「冲突处理」）；
- 修复 GitHub CLI 一直显示「检测中…」：状态接口补发 `gh`，客户端同时用 `onboarding` 兜底；
- 新增分组样式：`.wrel-status`、`.wrel-form-grid`、`.wrel-checks`、`.wrel-section-title`。
### v1.0.2：加载体验与同步信息面板

- 请求超时：GET 默认 8 秒、写操作 10 分钟；超时给出明确提示而不是一直「正在读取…」；
- 同步页首屏只等 `/sync/status`，冲突/备份/gh 状态/设置版本/项目列表改为并行后台加载；
- 宿主 `/sync/status` 不再实时执行 `gh`（改由 `/sync/onboarding` 提供），打开页面不再卡顿；
- 「正在读取工作区 / 同步配置」超时后显示错误与「重试」按钮；
- 设置页精简：移除「检测到 N 个数据目录」「可回退备份」等冗余行，只保留版本状态与操作按钮；
- 文案修正：「若已启用 ChatSync 持续同步」→「若已启用「持续同步」」；
- 移除主页面底部上游鸣谢段落（鸣谢保留在 README）；
- 新增「同步进度」面板：阶段步骤（校验/工作树/拉取/应用/快照/推送）、进度条、已传输 KB、速度、用时，以及上次同步的时间、耗时、拉取数、冲突数、推送状态与快照大小。
### v1.0.3：本地缓存优先渲染

- 客户端把最近一次成功结果写入 `localStorage`（前缀 `wrel.cache.`）：`status`（本地迁移）、`syncForm` / `syncStatus`（持续同步）、`exportInventory`（跨机搬家）；
- 打开页面时**直接用缓存渲染**，同时后台请求最新数据，成功后回写缓存；
- 宿主 `/status` 增加 8 秒结果缓存；页面「重新检测」使用 `?fresh=1` 强制刷新；
- 效果：首次成功加载后，之后每次打开插件立即显示界面，不再出现长时间的「正在读取…」。
### v1.0.4：修复同步卡死导致接口超时

- 根因：`git fetch` 等网络命令以同步方式执行，仓库不可达时会阻塞宿主事件循环，`/status` 随之全部超时（曾出现进度停在「拉取远端」数小时）；
- Git 网络与长任务全部改为**异步执行**（ls-remote 15s、fetch 60s、checkout 60s、commit 60s、push 120s 硬超时），超时自动终止；
- 所有 git 命令禁用交互式登录：`GIT_TERMINAL_PROMPT=0`、`GIT_ASKPASS=echo`、`GCM_INTERACTIVE=never`、`GIT_SSH_COMMAND=ssh -o BatchMode=yes`；
- `/sync/status` 不再探测 `gh`、且只在真正同步中返回 `progress`；每次同步开始重置计时，不再继承上次卡住的进度；
- 退出推送改为同步提交 + 15s 推送上限（进程退出阶段无法 await），失败静默；
- 效果：即使远端仓库不可达，界面仍可正常打开，同步错误显示为可读失败原因，而不是整页超时。
