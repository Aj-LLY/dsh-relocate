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
