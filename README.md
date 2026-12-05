# dsh-workspace-relocate

**DSH 工作区迁移工作台** —— 一个入口，三类迁移：本机换路径、跨机一次性搬家、跨机持续同步。

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![dsh-plugin](https://img.shields.io/badge/DSH-plugin-4C8DFF)](https://github.com/Aj-LLY/dsh-relocate)
[![version](https://img.shields.io/github/v/tag/Aj-LLY/dsh-relocate?label=version)](https://github.com/Aj-LLY/dsh-relocate/tags)

> A migration workbench for DeepSeek Harness workspaces and sessions: relocate workspaces on the same machine, export/import projects across machines, and keep multiple devices in sync through your own private Git repository. All three live in one sidebar page.

---

## 安装

```bash
# 从 GitHub 安装（推荐）
dsh plugin --profile desktop add github:Aj-LLY/dsh-relocate

# 安装后完全退出 DSH 再打开（宿主插件在启动时加载）
```

安装完成后：侧栏出现 **「工作区迁移」**，页面内有三个标签：**本地迁移 / 跨机搬家 / 持续同步**。

更新：页面顶部「检查更新」→ 发现新版本 → 「立即更新」（执行 `dsh plugin add`，不需要卸载）→ 重启 DSH。

---

## 功能总览

| 标签 | 能做什么 |
| --- | --- |
| **本地迁移** | 把工作区与会话复制到另一个 DSH 数据目录的新路径：按软件识别目录、逐会话勾选、复制目录、搬会话目录到 DSH 的 project-key 布局、只改写多帧 zstd 日志的 header 帧、按 DSH 归属规则校验、可回退 |
| **跨机搬家** | 导出为 `.dshmig`（每项目一个 ZIP）与导入：勾选工作区、选目标系统、打包项目文件/图片附件/插件清单；导入时扫描目录、导入前体检、同名会话对比（追加/分叉/跳过）、完成后提示重启、可撤销 |
| **持续同步** | 用你自己的私有 Git 仓库在多台电脑之间双向同步会话、附件、项目文件（可选设置/指令）：GitHub 默认私有仓库一键创建/复用、私有仓库校验、冲突保留双方、同步前备份、设备回执、只读诊断工具 |

### 本地迁移

- 自动识别数据目录属于哪款软件：官方端 `~/.dsh`；社区版桌面端带 `community-home.json`；
- 目标根目录默认取「目标端软件的默认工作区目录」，也可用原生目录选择器自选；
- 预演页逐会话显示：大小、最后更新时间、内容状态（源端更新 / 目标端更新 / 两边一致 / 冲突）；
- 迁移后在目标 home 用 DSH 规则校验（`realpath(header.cwd) === workspace.path` 且会话目录位于 project-key 目录下）。

### 跨机搬家（导出 / 导入 / 会话路径）

- 导出：`.dshmig` 是 ZIP，单项目一个包；超过 4 GiB 的单文件会跳过并生成 `<包名>.large/` 与 `large-files.json`；
- 导入：扫描目录 → 勾选包 → 导入前体检（会话数 / 附件引用 / 缺失）→ 同名会话对比 → 导入 → 重启提示；
- 冲突：可选「追加 / 作为分叉 / 跳过」；「撤销本次导入」把本次新建的项目与会话移到 `~/.dsh/trash/`；
- 会话路径：就地修改本机会话的工作目录（会话头、日志目录、投影缓存、工作区归属一起改），支持整体更换与单条更换，改动前自动备份。

### 持续同步（自研引擎）

- 数据面：`sessions/`、`storages/workspace.json`、`attachments/`，可选项目文件、设置白名单、`AGENTS.md` 与 `skills/`；
- 同步流程：地址校验 → 私有仓库校验（匿名可读 / 无法确认一律停止上传）→ 拉取 → 按代际与事件前缀合并 → 快照提交 → 推送；
- 冲突：默认保留双方（远端保留，本地另存 `sync-conflicts/`），也可选保留远端或保留本地；
- 安全：同步前备份到 `~/.dsh/sync/backup-<时间>/`；上传前扫描疑似密钥（只提醒）；单文件 >100 MiB 跳过/告警；
- 触发：手动、启动后（5s/15s/30s/60s 退避重试）、正常退出时（`enabled` 且「退出时推送」）；
- 回执：每次同步写入 `devices/<deviceId>.json`，其他设备最近同步可见，超过 30 天标记过期。

---

## 快速开始

### 持续同步（推荐 GitHub 私有仓库）

```powershell
# 1. 安装 GitHub CLI 并登录（每台电脑一次）
gh auth login --hostname github.com --git-protocol https --web

# 2. DSH → 工作区迁移 → 持续同步
#    「连接方式」选「GitHub 默认私有仓库」→「使用默认仓库并继续」→「保存配置」→「立即同步」
```

- 默认仓库为 `<账号>/dsh-sync`（私有），首次同步自动创建或复用；
- 其他托管站（Gitee / GitLab / 自建）：选「自定义仓库地址」，填 HTTPS 或 SSH 地址；
  ```bash
  # HTTPS：先在终端完成一次登录，凭据交给 Git 凭据管理器
  git ls-remote https://gitee.com/<用户名>/dsh-sync.git
  # SSH：生成密钥并把公钥加到托管站
  ssh-keygen -t ed25519 -C "dsh-sync"
  ```
- 代理：默认自动读取 Windows 系统代理；也可填写 `http://127.0.0.1:7890` 这类地址。

### 跨机搬家

1. 旧电脑：跨机搬家 → 导出 → 勾选工作区 → 选目标系统 → 开始导出 → 得到 `.dshmig`；
2. 传到新电脑（U 盘/网盘/局域网）；
3. 新电脑：跨机搬家 → 导入 → 选目录 → 勾包 → 导入前体检 → 开始导入；
4. 完全退出 DSH 再打开，侧栏与会话列表刷新。

### 本地迁移

1. 选择源 home 与目标 home（下拉带软件名），目标根目录默认软件工作区目录；
2. 预演：勾选工作区/会话；
3. 开始迁移 → 完成后按提示重启目标端 DSH；
4. 如需回退：同一页面的「可回退的备份」列表。

---

## Agent 工具（9 个）

| 工具 | 说明 |
| --- | --- |
| `workspace_relocate_status` | 只读盘点本机 DSH 数据目录、工作区、会话与归属问题 |
| `workspace_relocate_plan` | 预演本机迁移（不写盘） |
| `workspace_relocate_apply` | 执行迁移（需 `confirm: true`） |
| `workspace_relocate_verify` | 按 DSH 归属规则校验 home |
| `workspace_relocate_backups` | 列出迁移备份 |
| `workspace_relocate_rollback` | 从备份回退 |
| `sync_status` | 只读：同步配置、上次结果、冲突数、其他设备回执 |
| `sync_preview` | 只读：待同步的会话/登记表/附件变更统计 |
| `sync_doctor` | 只读：Git/Node/工作树/配置/远端诊断 |

只读工具不联网、不写盘、不返回会话正文。

---

## HTTP 接口

所有接口都在本插件命名空间 `/workspace-relocate/api/**`，成功 `{ ok: true, data }`，失败 `{ ok: false, error: { code, message } }`。写操作需要 `confirm: true`。

| 分组 | 接口 |
| --- | --- |
| 本地迁移 | `GET /status`、`GET /roots`、`GET /browse`、`POST /plan`、`POST /apply`、`POST /verify`、`GET /backups`、`POST /rollback` |
| 跨机搬家（导出） | `GET /export/inventory`、`POST /export/scan`、`POST /export/run`、`POST /export/update` |
| 跨机搬家（导入） | `POST /import/scan`、`POST /import/preview`、`POST /import/run`、`POST /import/rollback` |
| 会话路径 | `GET /sessions`、`POST /sessions/apply`、`POST /sessions/workspace-apply`、`POST /sessions/reconcile` |
| 持续同步 | `GET /sync/status`、`POST /sync/config`、`POST /sync/run`、`POST /sync/offline`、`GET /sync/preview`、`GET /sync/doctor`、`GET /sync/onboarding`、`POST /sync/github/connect`、`GET /sync/conflicts`、`POST /sync/conflicts/detail`、`POST /sync/conflicts/restore`、`POST /sync/conflicts/create-session`、`GET /sync/backups`、`POST /sync/backups/restore`、`POST /sync/cancel`、`POST /sync/cleanup`、`GET /sync/settings/version`、`POST /sync/settings/clear` |
| 通用 | `GET /tasks?id=`、`GET /places`、`GET /capabilities`、`GET /update-check`、`POST /update` |

---

## 配置与数据位置

**同步配置**：`~/.dsh/workspace-relocate-sync.json`（首次会沿用旧 `dsh-sync.json` 的 remote/branch/enabled，只读不覆盖）。

```json
{
  "remote": "https://github.com/<you>/dsh-sync.git",
  "branch": "main",
  "enabled": true,
  "remoteMode": "auto-github",
  "proxy": "",
  "autoPullOnStart": true,
  "autoPushOnExit": true,
  "instructions": false,
  "projectConflictStrategy": "keep-both",
  "scope": { "sessions": true, "attachments": true, "settings": false, "projects": false },
  "workspacePaths": {},
  "settingsPaths": []
}
```

| 目录 | 用途 |
| --- | --- |
| `~/.dsh/sync/work` | 同步用的隔离 Git 工作树 |
| `~/.dsh/sync/backup-<时间>` | 每次应用远端前的本机备份 |
| `~/.dsh/sync-conflicts/` | 冲突原件（含 `.json` 定位元数据） |
| `~/.dsh/sync/restore-<时间>` | 还原备份前的当前内容快照 |
| `~/.dsh/migrations/` | 默认导出位置（`.dshmig`） |
| `~/.dsh/trash/` | 导入撤销移入的会话/项目 |

---

## 架构

```
index.js                     插件入口：挂载引擎、注册路由与工具、启动/退出同步
lib/engine.js                本地迁移引擎与 DSH 会话格式工具
lib/host/routes.js           HTTP 契约路由
lib/host/tools.js            9 个 Agent 工具
lib/host/guard.js            同源/JSON/体积校验与统一错误信封
lib/host/bridge/             内部桥接层（RPC 与适配）
lib/host/sync-engine/        自研同步引擎
  config.js / git.js / snapshot.js / maintenance.js / onboarding.js / index.js
lib/host/vendors.js          合入的上游宿主引擎挂载（仅内部）
lib/migrate/                 跨机搬家引擎（已重写，MIT 归属见 NOTICE）
client.src.js                浏览器端 UI 源码
scripts/build-client.mjs     构建：client.src.js → client.js
```

「跨机搬家」引擎已合入本仓库并按本插件规范重写（`lib/migrate`），路由只经内部桥接层（`lib/host/bridge`）调用；持续同步为本插件自研引擎。代码归属与 MIT 许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

---

## 安全与限制

- **私有校验 fail-closed**：HTTPS 地址匿名可读 → 拒绝；无法确认（网络/证书/超时）→ 拒绝上传；SSH/本地路径跳过匿名校验（需自行确认权限）；
- **不迁移凭据**：`~/.dsh/.credentials.yaml` 不参与迁移；新机器需重新登录；
- **不执行安装**：插件清单只是文字说明；
- **设置投影限制**：DSH 设置主要存于浏览器 localStorage，文件侧仅有 `desktop/settings.json`，因此只支持「可配置白名单」；
- **会话代际**：DSH 只认 `session.v4.jsonl.zstd`；非规范代际文件（如 v5）作为历史版本另存，不写入会话目录；
- **单文件上限**：跨机搬家 4 GiB（ZIP32）；同步对 >100 MiB 的项目/附件跳过并告警，会话日志告警但仍同步；
- **重启要求**：宿主插件在 DSH 启动时加载，更新或迁移后需要完全退出再打开。

---

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 更新后页面报 404 | 宿主仍是旧版本：完全退出 DSH（含托盘）再打开 |
| 「未取到合入面板 / 页面渲染出错」 | 页面会显示真实错误；重启后仍复现请附错误文本提 issue |
| GitHub 默认仓库连不上 | 先 `gh auth login`，再点「使用默认仓库并继续」；代理在页面填写或确保系统代理可用 |
| 同步提示「无法确认仓库私有状态」 | 网络/证书/权限问题，或仓库实际为公开；修复后重试 |
| 冲突太多 | 先在「冲突原件」里「对比」再决定「还原 / 另建会话」 |
| 行尾告警（LF/CRLF） | 运行 `pwsh -File scripts/normalize-eol.ps1` |

---

## 开发

```bash
# 修改客户端 UI 后重新构建
node scripts/build-client.mjs

# 行尾统一（Windows）
pwsh -File scripts/normalize-eol.ps1
```

设计文档：

- [迁移工作台 UI 设计](docs/DESIGN-UI.md)
- [契约与界面方案](docs/DESIGN-API-UI.md)
- [自研同步引擎设计](docs/DESIGN-SYNC.md)
- [实现细节](docs/DETAIL.md)

---

## 鸣谢

以下项目的原始实现以 MIT 许可参考/派生，代码已按本插件规范重写：

| 项目 | 作者 | 在本插件中的角色 |
| --- | --- | --- |
| [dsh-workspace-migrate](https://github.com/lij0000-arch/dsh-workspace-migrate) | [lij0000-arch](https://github.com/lij0000-arch) | 跨机搬家的导出/导入引擎（`.dshmig`、会话重建、会话路径）；已重写 |
| [dsh-chatsync](https://github.com/dpskk2/dsh-chatsync) | [dpskk2](https://github.com/dpskk2) | 持续同步的行为参考（私有仓库、冲突处理、恢复）；未保留其源代码，由本插件自研实现 |

---

## License

[MIT](LICENSE) © dsh-workspace-relocate contributors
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
---

## 版本历史

| 版本 | 要点 |
| --- | --- |
| **1.2.0** | 合并引擎完成重写：跨机搬家引擎全部改为本插件注释与结构，移除上游命名与残留；目录 upstream → ridge；新增 THIRD_PARTY_NOTICES |
| 1.1.0 | 全部自有代码补充 JSDoc 与分节注释，按 DSH/JS 规范整理；client.js 由源码重新构建；稳定的 44 接口 / 9 工具契约 |
| 1.0.4 | 修复同步阻塞宿主：git 全部异步化并加硬超时，`/status` 不再被 `fetch` 卡死 |
| 1.0.3 | 本地缓存优先渲染（`status` / `syncForm` / `syncStatus` / `exportInventory`） |
| 1.0.2 | 请求超时与重试、设置页精简、同步进度面板（阶段/字节/速度/上次同步） |
| 1.0.1 | 同步页状态卡片栅格化、表单两列、开关分组、GitHub CLI 状态修复 |
| 1.0.0 | 稳定版：移除死代码、统一样式、重写 README |
| 0.10.x | 冲突对比（行号级）、冲突另建会话、备份还原、设备回执、设置版本接管、GitHub 默认仓库与代理 |
| 0.9.x | 自研同步引擎接管（不再依赖上游 chatsync） |
| 0.8.x | 导入/导出与会话路径适配层、契约统一 |
| 0.1–0.7 | 本地迁移引擎、插件骨架与 UI |

## 发布说明

- Release 页面：<https://github.com/Aj-LLY/dsh-relocate/releases>
- 安装/更新：`dsh plugin --profile desktop add github:Aj-LLY/dsh-relocate`，更新后重启 DSH
- 已知限制与安全说明见上文「安全与限制」
- 上游代码（`lib/migrate`）保持原样不重构，以降低与上游合并的冲突
