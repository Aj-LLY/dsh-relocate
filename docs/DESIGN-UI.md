# 跨机搬家 / 持续同步：自绘界面设计方案

状态：**待你确认后开工**。目标版本 v0.8.0。

## 1. 目标

1. 「跨机搬家」与「持续同步」两个标签完全由本插件自绘，统一使用现有 `.wrel-*` 视觉语言；
2. 不再把 `lib/migrate/client.js`（上游 117 KB 浏览器端）打进 `client.js`，构建产物只含我们自己的代码；
3. **引擎保持原样**（`lib/migrate/index.js`、`lib/chatsync/lib/**`），只换界面与接口封装；
4. 所有接口继续走本插件命名空间 `/workspace-relocate/api/*`。

## 2. 接口契约（按 `lib/migrate/index.js` 源码整理）

| 用途 | 请求 | 关键响应字段 |
| --- | --- | --- |
| 工作区清单 | `GET /migrate/inventory` | `home`、`migrationsDir`、`hostPlatform`、`workspaces[]`（`id/title/path/sessionIds`）、`sessions[]`（`id/cwd/bytes/format/parent/seeded`）、`hasAttachments`、`bundles[]`、`plugins`、`lastImport` |
| 扫描目录 | `GET /migrate/scan?dir=` | `dir`、`bundles[]`（`path/name/sessions/workspaces/bytes/createdAt/existing/total`）、`error` |
| 单包摘要 | `GET /migrate/bundle-info?path=` | `path/name/sessions/workspaces/createdAt/bytes/file` |
| 包预览 | `GET /migrate/preview?path=` | `workspaces[]`（`id/title/path/folder/sessions/hasFiles`）等 |
| 导入前体检 | `GET /migrate/check?path=&rootDir=&remap=` | 会话数、附件引用数、缺失数、同名会话对比结论 |
| 任务状态 | `GET /migrate/task?id=` | `id/kind/status`（`running/ok/error`）、`progress`、`result`、`error` |
| 导出 | `POST /migrate/export` | `{ taskId }`；body：`workspaceIds`、`packageFormat:'perProject'`、`targetPlatform`、`outDir`、`includeFiles`、`includeAttachments`、`includePlugins`、`rewritePaths`、`dropCompaction`、`contextBudgetChars` |
| 导入 | `POST /migrate/import` | `{ taskId }`；body：`bundlePaths`、`rootDir`、`remap`、`rewritePaths`、`includeFiles`、`overwriteFiles`、`sessionDecisions`、`autoDecide` |
| 撤销本次导入 | `POST /migrate/rollback` | 结果对象（计数） |
| 历史 | `GET /migrate/last-import` | `lastImport` |

所有接口成功即 HTTP 200 + JSON；失败 200/4xx/5xx，前端统一显示 `error` 字段原文。

## 3. 页面结构

### 3.1 跨机搬家（标签内两个子页）

```
[导出（旧电脑）] [导入（新电脑）] [会话路径]        ← 子 tab
```

**导出页**

- 工作区多选：标题 · 路径 · `N 个会话` · 体积；工具条：全选 / 清空 / 清理失效项目；
- 目标系统：与当前相同（Windows）/ macOS / Linux（传给 `targetPlatform`）；
- 选项：打包项目文件（排除 `node_modules/.git` 等）、图片附件、插件清单、重写旧路径；
- 导出位置：输入框 + 「浏览…」（复用本地迁移的目录浏览器组件），留空用 `~/migrations`；
- 主按钮「开始导出」→ 任务进度条 → 结果面板：
  - 生成的包列表（每项目一个 `.dshmig`）、会话数、体积；
  - 超限文件提示（`largeFiles` + `largeFilesDirs`）：说明已生成 `<包名>.large/` 与 `large-files.json`；
  - 「打开所在目录」提示文案（不调用系统 API，仅显示路径）。

**导入页**

- 迁移包路径：输入 + 「浏览…」；
- 「目录里找到的迁移包」：勾选列表，展示 `N 会话 · X MB`、`已导入`、`部分已存在 n/m`；
- 「导入前体检」：展示会话数 / 附件引用 / 缺失数；同名会话对比分组：
  - `包内多 — 可更新`（勾选：追加/跳过）
  - `两边都有新增`（勾选：作为分叉/跳过）
  - `本机没有`（固定导入）
- 导入选项：同时导入项目文件、目标目录非空时覆盖、重写旧路径；
- 主按钮「开始导入」→ 进度 → 完成页：已导入/跳过计数、**重启提示**、`撤销本次导入`、`刷新列表`。

**任务与进度**

- `POST` 拿到 `taskId` 后每 800 ms 轮询 `GET task?id=`，直到 `status !== 'running'`；
- 进度条按 `progress.current/progress.total`（无 total 时用阶段文案）；
- 任务失败：红色面板显示 `error`，保留输入不清空。

### 3.2 持续同步（已在 v0.6 自绘，本次只补统一）

- 配置表单（仓库地址、分支、间隔、开关、工作区文件、启动拉取、退出推送）保持；
- 增加「同步状态」行：`GET /sync/startup` 的阶段 + 最近一次结果；
- 「立即同步」沿用 `POST /sync/run`，成功后显示引擎返回的 message。

## 4. 组件清单（全部在 `client.src.js` 内，新增约 650–750 行）

| 组件 | 职责 |
| --- | --- |
| `MigratePanel` | 子 tab、共享的 `inventory`、目录选择状态 |
| `ExportView` | 工作区选择、选项、导出位置、提交、进度、结果 |
| `ImportView` | 目录扫描、包勾选、体检、同名对比、提交、进度、完成页 |
| `TaskProgress` | 轮询 `task?id=`、进度条、失败展示 |
| `DirectoryField` | 输入 + 浏览按钮（复用已有目录浏览器） |
| `migrateApi` | `fetch` 封装：统一错误提取、`GET`/`POST` 帮助函数 |
| `syncApi` | `/sync/*` 封装（已存在，合并进统一 API 层） |

不新增样式体系：沿用 `.wrel-card / .wrel-table / .wrel-badge / .wrel-btn / .wrel-scroll`，必要时只加 `.wrel-mig-*` 少量修饰类。

## 5. 构建与文件变更

1. `scripts/build-client.mjs`：删除 migrate client 的提取与注入，`client.js` = `client.src.js` 直接产出；
2. `lib/migrate/client.js`：**不再打包**。文件保留在仓库（上游原样，便于对照与升级），README 注明"不参与构建"；
3. 体积：`client.js` 从 167 KB 降到约 90 KB（自绘代码增加约 40 KB 后约 130 KB）；
4. `package.json` 的 `files` 不变（`lib` 已覆盖）。

## 6. 兼容与风险

| 风险 | 处理 |
| --- | --- |
| 引擎字段随上游变化 | 前端只依赖上表字段；升级上游时跑一次 `node scripts/build-client.mjs` 与本地联调 |
| 分叉导入语义复杂 | 首版提供「追加（默认）/ 跳过」；「作为分叉」作为高级选项，默认不选中 |
| 4 GiB 超限 | 沿用引擎 `largeFiles` 结果提示，不自行改写引擎 |
| 写盘操作 | 全部在引擎内完成；前端只发请求，不直接碰文件 |
| 任务轮询导致页面重渲染 | 轮询只在导出/导入页激活，离开即停止 |

## 7. 交付顺序（每步可独立验收）

1. `migrateApi` + `inventory` 拉取 → 导出页工作区列表可见；
2. 导出提交 + 任务轮询 + 结果面板；
3. 导入页扫描 + 包勾选 + 体检展示；
4. 导入提交 + 完成页（含重启提示、撤销）；
5. 持续同步页补状态行与统一 API；
6. 移除构建中的上游客户端 → v0.8.0 发布、README/DETAIL 更新。

## 8. 验收标准

- `client.js` 中不再出现上游 migrate 客户端代码（无 `dsh-migrate` 命名空间组件）；
- 导出：勾选 2 个工作区 → 生成 2 个 `.dshmig`，结果计数与引擎返回一致；
- 导入：选目录 → 扫描出包 → 体检 → 导入完成 → 显示"请重启 DSH"，并能撤销；
- 所有请求走 `/workspace-relocate/api/migrate/*`；
- 重启后「跨机搬家」「持续同步」两页无 404、无 401。
