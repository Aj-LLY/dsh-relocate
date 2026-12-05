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
import { syncAdapter } from './lib/host/upstream/index.js';

const name = 'dsh-workspace-relocate';
const inject = ['tools'];

/** 插件入口：挂载上游引擎、注册路由与工具、启动与退出自动同步 */
export function apply(ctx, config = {}) {
  const log = makeLogger(ctx);
  const tools = typeof ctx.get === 'function' ? ctx.get('tools') : ctx.tools;
  const targetRoot = (config && config.targetRoot) || DEFAULT_TARGET_ROOT;

  mountVendorPlugins(ctx, log);
  registerRoutes(ctx, log);
  registerTools(ctx, tools, log, targetRoot);

  // 正常退出时安排一次同步（run 为同步实现，可在 exit 事件里执行）
  ctx.effect(() => {
    const handler = () => { try { syncAdapter().runSyncOnExit(); } catch { /* ignore */ } };
    process.on('exit', handler);
    return () => { try { process.off('exit', handler); } catch { /* ignore */ } };
  });

  // 配置开启自动同步时，启动后按退避重试（5s/15s/30s/60s）；不阻塞进入
  ctx.effect(() => {
    let cancelled = false;
    (async () => {
      for (const delay of [5000, 15000, 30000, 60000]) {
        await new Promise((resolve) => setTimeout(resolve, delay));
        if (cancelled) return;
        try {
          const status = await syncAdapter().status();
          if (!status.enabled || !status.remote) return;
          await syncAdapter().run();
          log('info', '启动自动同步完成');
          return;
        } catch (error) {
          log('warn', '启动同步失败，稍后重试：' + ((error && error.message) || error));
        }
      }
    })();
    return () => { cancelled = true; };
  });

  // 冲突另建会话后，把它挂到对应工作区（有 workspaceRegistry 服务时）
  try {
    ctx.inject(['workspaceRegistry'], (guarded) => {
      try {
        syncAdapter().setAttach((cwd, sessionId) => {
          const registry = guarded.workspaceRegistry;
          if (!registry || typeof registry.list !== 'function') return;
          const target = registry.list().find((workspace) => String(workspace.path).toLowerCase() === String(cwd).toLowerCase());
          if (target && typeof target.attachSession === 'function') target.attachSession(sessionId);
        });
      } catch { /* ignore */ }
    });
  } catch { /* 服务不可用 */ }

  // 发送保护：同步进行中拒绝发送消息，避免写入未核对会话
  try {
    ctx.inject(['sessionController'], (guarded) => {
      try {
        const controller = guarded.sessionController;
        if (!controller || typeof controller.prompt !== 'function') return;
        const original = controller.prompt;
        const guardedPrompt = function guardedPrompt(request, ...args) {
          if (syncAdapter().isBusy && syncAdapter().isBusy()) {
            throw new Error('正在同步，请稍后再发送消息。');
          }
          return original.call(this, request, ...args);
        };
        controller.prompt = guardedPrompt;
        guarded.effect(() => () => { if (controller.prompt === guardedPrompt) controller.prompt = original; });
      } catch { /* 宿主未提供发送入口时忽略 */ }
    });
  } catch { /* 服务不可用 */ }
}

export { name, inject };
