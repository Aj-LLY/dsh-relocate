# 持续同步（自研引擎）设计

状态：实施中（v0.9.x）。目标：不再依赖上游 chatsync 引擎，由本插件实现同步语义。

## 1. 数据面

| 类别 | 来源 | 仓库内路径 |
| --- | --- | --- |
| 会话 | `<home>/sessions/**/session.v4.jsonl.zstd` 及其它文件 | `sessions/...`（保持相对结构） |
| 工作区登记 | `<home>/storages/workspace.json` | `storages/workspace.json` |
| 附件 | `<home>/attachments/**` | `attachments/...` |
| 设置（可选） | 白名单字段 | `settings/profile.json` |
| 项目文件（可选） | 各工作区目录树（排除 node_modules/.git 等） | `projects/<workspaceId>/...` |

配置保存在 `<home>/workspace-relocate-sync.json`，字段：`remote / branch / enabled / scope{sessions,attachments,settings,projects} / instructions / proxy / workspacePaths`。

## 2. 同步流程（run）

1. **校验**：remote 非空；HTTPS 地址匿名 `ls-remote` 必须失败（证明私有）；失败/超时停止。
2. **工作树**：`<home>/sync/work` 持久 Git 仓库；首次 init + remote add，之后 set-url。
3. **取回**：`git fetch origin <branch>`；若远端有：`checkout -B pull FETCH_HEAD`。
4. **应用远端到本机**（先备份到 `<home>/sync/backup-<ts>/`）：
   - 会话：按「代际更高 / 前缀包含 / 冲突」规则合并；冲突时本机原件不变，远端另存到 `conflicts/<id>/`。
   - 工作区登记：按 id 并集合并 `sessionIds`，路径保持本机既有值。
   - 项目文件：按 `workspacePaths[workspaceId]`（缺省用登记的 path）取回，存在不覆盖。
5. **提交本机**：把本机快照写入工作树，`git add -A`、`commit`（无变更则跳过）。
6. **推送**：`git push origin HEAD:<branch>`。
7. 记录 `lastRun`（时间、拉取/推送文件数、冲突数、错误）到配置旁的状态文件。

## 3. 会话合并规则

- 只有一侧存在 → 取存在的一侧；
- 两边相同 → 跳过；
- 一边是另一边的事件前缀 → 取较长者（更完整）；
- 否则为冲突：保留本机，远端写入 `conflicts/<sessionId>/<timestamp>`，并在状态里计冲突数；
- 无法解析的日志（非 zstd 帧/损坏）→ 保留双方原件，计入 `unreadable`。

代际判定沿用文件名与内容长度；后续里程碑再引入日志代际编号。

## 4. 里程碑

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| S1 | config / git / snapshot / merge 核心；`/sync/*` 契约切到自研引擎；本地 bare 仓库双端对拍 | 本版 |
| S2 | 私库校验、同步前备份、冲突另存展示、恢复入口 | 待做 |
| S3 | 项目文件路径映射、设置白名单投影、启动/退出自动同步 | 待做 |
| S4 | 冲突对比页、历史代际、设备回执 | 待做 |

## 5. 与上游的边界

- 上游 `lib/chatsync` 仅作为行为参考保留在仓库（不参与构建、不被调用）；
- 对外契约不变：`/sync/status|config|run|offline`；
- 任何写盘都由本插件引擎完成，写前先备份。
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
