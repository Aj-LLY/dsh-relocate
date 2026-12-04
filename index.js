// dsh-workspace-relocate：DSH 工作区与会话迁移工作台（宿主入口）。
//
// 结构：
//   lib/engine.js          本地迁移引擎（复制目录、搬会话目录、改写 header 帧、校验、回退）
//   lib/host/routes.js     HTTP 接口（UI 调用）
//   lib/host/tools.js      6 个 Agent 工具
//   lib/host/vendors.js    合入的上游宿主端（migrate / chatsync）
//   client.src.js          浏览器端 UI 源码，构建为 client.js
//
// 设计约束（来自 DSH 源码，务必保留）：
//   会话归属 = realpath(header.cwd) === workspace.path
//   会话文件 = <home>/sessions/<projectKey(header.cwd)>/<id>/session.v4.jsonl.zstd
//   会话是多帧 zstd，header 单独一帧；只能替换第一帧。

import { DEFAULT_TARGET_ROOT } from './lib/engine.js';
import { makeLogger } from './lib/host/util.js';
import { registerRoutes } from './lib/host/routes.js';
import { registerTools } from './lib/host/tools.js';
import { mountVendorPlugins } from './lib/host/vendors.js';

const name = 'dsh-workspace-relocate';
const inject = ['tools'];

export function apply(ctx, config = {}) {
  const log = makeLogger(ctx);
  const tools = typeof ctx.get === 'function' ? ctx.get('tools') : ctx.tools;
  const targetRoot = (config && config.targetRoot) || DEFAULT_TARGET_ROOT;

  mountVendorPlugins(ctx, log);
  registerRoutes(ctx, log);
  registerTools(ctx, tools, log, targetRoot);
}

export { name, inject };
