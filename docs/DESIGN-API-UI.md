# 插件自有 API 契约 + 自绘界面方案（v0.8.0）

状态：**待确认后实施**。本方案把「跨机搬家」「持续同步」的对外接口全部收归本插件定义：
上游引擎（migrate / chatsync）只作为内部实现，不再对外暴露任何自己的路径、字段或错误格式。

## 1. 统一约定（所有接口）

- 命名空间：`/workspace-relocate/api/**`，**只有这一套**对外；
- 请求：`GET` 用 query；`POST` 必须 `Content-Type: application/json`，写操作必须带 `"confirm": true`；
- 成功：`{ "ok": true, "data": { ... } }`，HTTP 200；
- 失败：`{ "ok": false, "error": { "code": "...", "message": "...", "detail": "..." } }`，HTTP 400/403/404/409/500；
- 任务：所有长操作返回 `{ taskId }`，统一用 `GET /tasks?id=` 轮询；
- 错误码：`invalid_request`、`not_found`、`conflict`、`busy`、`unsupported`、`engine_error`、`io_error`。

## 2. 本地迁移（已实现，保持不变）

| 方法 | 路径 | 请求 | 响应 `data` |
| --- | --- | --- | --- |
| GET | `/status` | — | `{ homes[], runtime, version, backups[] }` |
| GET | `/roots` | `home` | `{ home, roots[{kind,path,label}] }` |
| GET | `/browse` | `path` | `{ path, parent, entries[{name,path}] }` |
| POST | `/plan` | `{ from, to, targetRoot, titles?, sessionIds? }` | 迁移计划（workspaces/sessions/counts） |
| POST | `/apply` | `{ confirm, from, to, targetRoot, titles?, sessionIds? }` | `{ workspaces[], sessions{copied,moved,rewritten,conflicts,failed}, backupDir, problems }` |
| POST | `/verify` | `{ home }` | `{ home, totalSessions, problems, rows[] }` |
| GET | `/backups` | `home` | `{ home, backups[{id,from,to,targetRoot,createdAt}] }` |
| POST | `/rollback` | `{ confirm, home, backupId? }` | `{ dirsMovedBack, filesRestored, verify }` |

## 3. 跨机搬家（新定义；内部适配 migrate 引擎）

### 3.1 导出

**GET `/export/inventory`**

```json
{ "ok": true, "data": {
  "home": "C:\\Users\\me\\.dsh",
  "migrationsDir": "C:\\Users\\me\\.dsh\\migrations",
  "hostPlatform": "windows",
  "workspaces": [
    { "id": "ws_1", "title": "示例项目 A", "path": "C:\\work\\a",
      "sessionCount": 3, "bytes": 13002342, "missingSessions": 0 }
  ],
  "hasAttachments": true,
  "plugins": { "count": 6, "items": [{ "name": "dsh-workspace-relocate", "version": "0.8.0", "type": "git" }] },
  "lastImport": { "at": "2026-12-04T06:00:00.000Z", "sessions": 1, "workspace": "..." }
} }
```

**POST `/export/scan`** `{ "dir": "E:\\导出" }`

```json
{ "ok": true, "data": {
  "dir": "E:\\导出",
  "packs": [ { "path": "...\\示例项目 A-20261204-1200.dshmig", "name": "示例项目 A-20261204-1200.dshmig",
    "sessionCount": 3, "workspaceCount": 1, "bytes": 13002342, "createdAt": "2026-12-04T04:00:00.000Z",
    "imported": false, "overlap": { "existing": 0, "total": 3 } } ]
} }
```

**POST `/export/run`**（"confirm" 不需要，导出只读源 + 写目标目录）

```json
{ "workspaceIds": ["ws_1","ws_2"], "targetPlatform": "windows",
  "outDir": "E:\\导出", "includeFiles": true, "includeAttachments": true,
  "includePlugins": false, "rewritePaths": false }
```

→ `{ "ok": true, "data": { "taskId": "t_abc" } }`

任务完成后 `result`：

```json
{ "mode": "perProject", "files": ["...\\示例项目 A-20261204-1200.dshmig"],
  "workspaces": 2, "sessions": 5, "bytes": 22000000,
  "filesCopied": 120, "filesUnchanged": 0, "illegalNames": 0,
  "largeFiles": [{ "path": "big.iso", "bytes": 5000000000, "dir": "...\\示例项目 A-20261204-1200.dshmig.large" }] }
```

### 3.2 导入

**POST `/import/scan`** `{ "dir": "E:\\导出" }` → 与 `/export/scan` 同结构的 `packs[]`。

**POST `/import/preview`** `{ "paths": ["...dshmig"], "rootDir": "D:\\目标", "remap": {} }`

```json
{ "ok": true, "data": {
  "sessions": 5, "attachments": 8, "missing": 0,
  "items": [
    { "packPath": "...", "sessionId": "session-83d2", "title": "示例会话 · 导出说明",
      "action": "update", "localEvents": 12, "packEvents": 15 },
    { "packPath": "...", "sessionId": "session-a1b2", "title": "示例会话 · 路径改写",
      "action": "diverge", "localEvents": 12, "packEvents": 15 },
    { "packPath": "...", "sessionId": "session-c3d4", "title": "示例会话 · 附件补齐",
      "action": "new", "localEvents": 0, "packEvents": 9 }
  ],
  "warnings": []
} }
```

`action ∈ new | update | diverge | same | missing`；UI 只对 `update/diverge` 询问（追加 / 分叉 / 跳过），其余自动。

**POST `/import/run`**

```json
{ "confirm": true, "paths": ["...dshmig"], "rootDir": "D:\\目标", "remap": {},
  "includeFiles": true, "overwriteFiles": false, "rewritePaths": true,
  "decisions": { "session-83d2": "append", "session-a1b2": "diverge" } }
```

→ `{ "ok": true, "data": { "taskId": "t_def" } }`

任务完成 `result`：

```json
{ "imported": 1, "updated": 1, "diverged": 1, "skipped": 0,
  "rewrittenPaths": 2113, "filesCopied": 3, "filesUnchanged": 12,
  "workspaces": [{ "title": "...", "path": "D:\\目标\\示例项目 A", "sessions": 3 }],
  "restartRequired": true }
```

**POST `/import/rollback`** `{ "confirm": true }` → `{ "ok": true, "data": { "sessions": 1, "workspaces": 0 } }`

## 4. 持续同步（新定义；内部适配 chatsync 引擎）

**GET `/sync/status`**

```json
{ "ok": true, "data": {
  "mode": "manual", "enabled": true, "remote": "", "branch": "main",
  "intervalSeconds": 300, "workspaceSync": true,
  "autoPullOnStart": true, "autoPushOnExit": true,
  "startup": { "phase": "ready", "message": "" },
  "lastResult": { "ok": true, "message": "…", "at": "2026-12-04T06:00:00.000Z" },
  "gitAvailable": true } }
```

**POST `/sync/config`** `{ "patch": { "remote": "...", "enabled": true } }` → `{ "ok": true, "data": { "config": { …同 status 字段… } } }`

**POST `/sync/run`** `{ "confirm": true }` → `{ "ok": true, "data": { "started": true, "message": "…" } }`

**POST `/sync/offline`** `{ "confirm": true }` → 暂停当前启动同步（等价上游 `startup {action:'offline'}`）。

## 5. 任务模型（统一）

| 方法 | 路径 | 响应 |
| --- | --- | --- |
| GET | `/tasks?id=t_abc` | `{ ok: true, data: { id, kind: "export"\|"import"\|"sync", state: "running"\|"done"\|"failed", progress: { stage, current, total, message }, result, error } }` |

- `state` 只有三值；`result` 仅在 `done` 后出现；`error` 仅在 `failed` 后出现；
- 前端每 800 ms 轮询，离开页面即停止；超过 30 分钟未查询的任务由引擎过期，访问返回 `not_found`。

## 6. 内部适配层（关键实现点）

```
lib/host/routes.js          → 只注册本插件契约路由
lib/host/upstream/
  migrate.js                → 把契约请求转成引擎调用，把引擎结果转成契约响应
  sync.js                   → 同上（chatsync）
  rpc.js                    → 收集上游路由、按路径在进程内分派（不注册到 webServer）
```

- 上游 `webServer.register` 的调用被 `rpc.js` 截获，**不注册到真实服务器**，只做内存路由表；
- 适配层调用 `rpc.dispatch('/api/dsh-migrate/inventory', { method:'GET' })`，拿到上游 JSON 后映射为本契约字段；
- 这样对外只有 `/workspace-relocate/api/**`，上游的路径、错误格式、字段名都不外泄。

## 7. 界面组件（基于本契约）

| 组件 | 说明 |
| --- | --- |
| `MigratePanel` | 子 tab：导出 / 导入 / 会话路径 |
| `ExportView` | inventory → 工作区多选（标题/路径/会话数/体积）→ 选项 → outDir（目录浏览）→ 导出 → 进度 → 结果（包列表、超限提示） |
| `ImportView` | dir → `/import/scan` → 包勾选 → `/import/preview` → 同名对比（追加/分叉/跳过）→ 导入 → 完成页（重启提示、撤销） |
| `TaskProgress` | 轮询 `/tasks`，进度条 + 失败原文 |
| `DirectoryField` | 输入 + 浏览（复用现有目录浏览器） |
| `SyncPanel` | `/sync/status` → 表单 → `/sync/config`、`/sync/run` |

## 8. 构建与代码变更

1. `scripts/build-client.mjs`：**不再打包上游客户端**，`client.js` 仅由 `client.src.js` 产出；
2. `lib/migrate/client.js`、`lib/chatsync/lib/client.js` 保留在仓库（上游原样，便于对照），但不参与构建；
3. 新增 `lib/host/upstream/*`（适配层，约 300 行）；
4. 删除 `lib/host/vendors.js` 的"注册到真实 webServer"逻辑，改为内存 RPC；
5. `client.js` 预计 90–130 KB。

## 9. 验收标准

- `curl /workspace-relocate/api/export/inventory` 返回本契约结构（200）；
- 上游路径（`/dsh-sync/api/*`、`/api/dsh-migrate/*`）在本插件进程内**不再注册**（403/404，只有 DSH 的 `/api/*` 围栏兜底）；
- 导出 2 个工作区 → 结果与契约 `result` 一致；导入完成后返回 `restartRequired: true`；
- 所有错误都是 `{ ok:false, error:{code,message} }`。

## 10. 实施顺序（确认后）

1. `rpc.js` + 适配层骨架（先打通 inventory）
2. `/export/inventory`、`/export/scan`、`/export/run`、`/tasks`
3. 导出页 UI（工作区选择、选项、进度、结果）
4. `/import/scan`、`/import/preview`、`/import/run`、`/import/rollback`
5. 导入页 UI（扫描、体检、同名对比、完成页）
6. `/sync/status|config|run|offline` + 同步页改造
7. 移除构建中的上游客户端，发布 v0.8.0
