// dsh-workspace-relocate：把 DSH 工作区与会话迁移到另一个 home 的新路径（复制语义）
//
// 工具：
//   workspace_relocate_status    只读：列出探测到的 DSH home、工作区与问题数
//   workspace_relocate_plan      只读预演：要复制/搬目录/改写哪些会话、有哪些冲突
//   workspace_relocate_apply     执行：复制目录 → 补齐会话 → 搬会话目录 → 改写 cwd → 改注册表
//   workspace_relocate_verify    只读：按 DSH 真实规则核对某个 home
//   workspace_relocate_rollback  回退：按备份把注册表、目录、会话文件还原
//
// 设计约束（来自 DSH 源码，务必保留）：
//   会话归属 = realpath(header.cwd) === workspace.path
//   会话文件 = <home>/sessions/<projectKey(header.cwd)>/<id>/session.v4.jsonl.zstd
//   会话是多帧 zstd，header 单独一帧；只能替换第一帧。

import {
  DEFAULT_TARGET_ROOT,
  applyRelocate,
  discover,
  planRelocate,
  rollbackRelocate,
  verifyHome,
  listBackups,
  resolveCurrentHome,
} from './lib/engine.js';

const name = 'dsh-workspace-relocate';
const inject = ['tools'];

const toolOut = {
  schema: { type: 'string' },
  render: (_args, value) => [{ type: 'text', text: String(value) }],
};

function stringify(value) {
  try { return JSON.stringify(value, null, 2); } catch { return String(value); }
}

function makeLogger(ctx) {
  return (level, message) => {
    const line = `[dsh-workspace-relocate] ${message}`;
    try {
      const logger = ctx.logger;
      if (typeof logger === 'function') logger(level, line);
      else if (logger && typeof logger[level] === 'function') logger[level](line);
      else if (logger && typeof logger.info === 'function') logger.info(line);
    } catch {
      // 日志失败不影响功能
    }
  };
}

function normalizeHome(value, fallback) {
  if (value && String(value).trim()) return String(value).trim();
  if (fallback) return fallback;
  const resolved = resolveCurrentHome();
  if (resolved.home) return resolved.home;
  throw new Error('需要 home 参数（无法自动判定当前 home；候选：' + (resolved.candidates || []).join(' / ') + '）');
}

export function apply(ctx, config = {}) {
  const log = makeLogger(ctx);
  const tools = typeof ctx.get === 'function' ? ctx.get('tools') : ctx.tools;
  if (!tools || typeof tools.register !== 'function') {
    log('warn', 'tools 服务不可用，插件未注册任何工具');
    return;
  }
  const targetRoot = (config && config.targetRoot) || DEFAULT_TARGET_ROOT;

  const definitions = [
    {
      name: 'workspace_relocate_status',
      description:
        'Read-only inventory of DSH homes and workspaces on this machine. Reports each home that has a workspace registry, its workspaces (path, session count, whether the directory exists), and how many sessions currently violate DSH ownership rules. Use before planning a migration.',
      parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
      output: toolOut,
      isConcurrencySafe: () => true,
      async execute() {
        return stringify(discover());
      },
    },
    {
      name: 'workspace_relocate_plan',
      description:
        'Dry-run plan for moving workspaces from one DSH home into another home under a target root. No files are written. Reports which workspace directories would be copied or reused, and for every session whether content comes from the source or stays in the target, and whether its session directory must move and its header cwd must be rewritten.',
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string', description: 'Source DSH home (the one to migrate away from).' },
          to: { type: 'string', description: 'Target DSH home that will own the workspaces afterwards.' },
          targetRoot: { type: 'string', description: `Root directory for the copied workspaces. Defaults to ${DEFAULT_TARGET_ROOT}.` },
          titles: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional workspace titles to migrate. Omit to migrate every workspace in the source home.',
          },
        },
        required: ['from', 'to'],
        additionalProperties: false,
      },
      output: toolOut,
      isConcurrencySafe: () => true,
      async execute(args) {
        return stringify(planRelocate({ ...args, targetRoot: args.targetRoot || targetRoot }));
      },
    },
    {
      name: 'workspace_relocate_apply',
      description:
        'Execute the migration planned by workspace_relocate_plan. Copies each workspace directory into the target root, copies or refreshes session files from the source home, moves each session directory to the project-key directory of the new path, rewrites only the header frame of the compressed session log, and registers the workspaces in the target home. Writes a backup under the target home. The source home is only read. Requires confirm: true. Restart the target DSH afterwards so it reloads workspace paths.',
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string', description: 'Source DSH home.' },
          to: { type: 'string', description: 'Target DSH home.' },
          targetRoot: { type: 'string', description: `Root directory for the copied workspaces. Defaults to ${DEFAULT_TARGET_ROOT}.` },
          titles: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional workspace titles to migrate.',
          },
          confirm: { type: 'boolean', description: 'Must be true; the migration writes into the target home.' },
        },
        required: ['from', 'to', 'confirm'],
        additionalProperties: false,
      },
      output: toolOut,
      isConcurrencySafe: () => false,
      async execute(args) {
        const result = applyRelocate({ ...args, targetRoot: args.targetRoot || targetRoot });
        log('info', `迁移完成：workspaces=${result.workspaces.length}, problems=${result.problems}, backup=${result.backupDir}`);
        return stringify(result);
      },
    },
    {
      name: 'workspace_relocate_verify',
      description:
        'Verify a DSH home against the real ownership rules: every registered session must resolve to its workspace path and must be stored under the project-key directory derived from its header cwd. Use after apply, or before migrating to catch a broken state.',
      parameters: {
        type: 'object',
        properties: {
          home: { type: 'string', description: 'DSH home to verify. Defaults to DSH_HOME.' },
        },
        required: [],
        additionalProperties: false,
      },
      output: toolOut,
      isConcurrencySafe: () => true,
      async execute(args) {
        return stringify(verifyHome(normalizeHome(args.home)));
      },
    },
    {
      name: 'workspace_relocate_rollback',
      description:
        'Restore a target DSH home from a backup written by workspace_relocate_apply: restore the workspace registry, move session directories back, restore backed-up session files, and remove sessions the migration created. Requires confirm: true. Omit backupId to use the newest backup. C:\ workspace copies are left in place.',
      parameters: {
        type: 'object',
        properties: {
          home: { type: 'string', description: 'DSH home that was migrated into. Defaults to DSH_HOME.' },
          backupId: { type: 'string', description: 'Backup directory name. Omit for the newest backup.' },
          confirm: { type: 'boolean', description: 'Must be true; rollback writes into the home.' },
        },
        required: ['confirm'],
        additionalProperties: false,
      },
      output: toolOut,
      isConcurrencySafe: () => false,
      async execute(args) {
        const home = normalizeHome(args.home);
        const result = rollbackRelocate({ home, backupId: args.backupId, confirm: args.confirm });
        log('info', `回退完成：backup=${result.backupId}, problems=${result.verify && result.verify.problems}`);
        return stringify(result);
      },
    },
  ];

  // 备份清单也做成只读工具，便于回退前确认
  definitions.push({
    name: 'workspace_relocate_backups',
    description: 'List migration backups stored under a DSH home, newest first, with their source and target roots.',
    parameters: {
      type: 'object',
      properties: { home: { type: 'string', description: 'DSH home. Defaults to DSH_HOME.' } },
      required: [],
      additionalProperties: false,
    },
    output: toolOut,
    isConcurrencySafe: () => true,
    async execute(args) {
      const home = normalizeHome(args.home);
      return stringify({ home, backups: listBackups(home).map((b) => ({ id: b.id, from: b.meta && b.meta.from, to: b.meta && b.meta.to, targetRoot: b.meta && b.meta.targetRoot })) });
    },
  });

  let registered = 0;
  for (const definition of definitions) {
    try {
      ctx.effect(() => {
        const dispose = tools.register(definition);
        registered++;
        return () => {
          try { if (typeof dispose === 'function') dispose(); } catch { /* ignore */ }
        };
      });
    } catch (error) {
      log('warn', `注册工具 ${definition.name} 失败：${error && error.message ? error.message : String(error)}`);
    }
  }
  log('info', `已注册 ${registered} 个迁移工具；默认 targetRoot=${targetRoot}`);
}

export { name, inject };
