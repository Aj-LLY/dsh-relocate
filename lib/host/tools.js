// 迁移与同步 Agent 工具：与 HTTP 接口共用同一套引擎实现。
import {
  DEFAULT_TARGET_ROOT,
  applyRelocate,
  discover,
  planRelocate,
  rollbackRelocate,
  verifyHome,
  listBackups,
  rebuildRegistry,
} from '../engine.js';
import { normalizeHome, stringify, toolOut } from './util.js';
import { syncAdapter } from './bridge/index.js';

function definitions({ log, targetRoot }) {
  return [
    {
      name: 'sync_status',
      description: '只读检查本机同步配置、最近一次同步结果与冲突数量；不联网、不写盘、不读取会话正文。',
      parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
      output: toolOut,
      isConcurrencySafe: () => true,
      async execute() {
        return stringify(await syncAdapter().status());
      },
    },
    {
      name: 'sync_preview',
      description: '只读统计本机待同步的会话新增/修改/删除、登记表变化与附件新增数量；不连接远端、不返回正文或路径。',
      parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
      output: toolOut,
      isConcurrencySafe: () => true,
      async execute() {
        return stringify(await syncAdapter().preview());
      },
    },
    {
      name: 'sync_doctor',
      description: '只读诊断 Git/Node 版本、工作树、配置文件、远程地址与上次结果；不上传、不修改设置。',
      parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
      output: toolOut,
      isConcurrencySafe: () => true,
      async execute() {
        return stringify(await syncAdapter().doctor());
      },
    },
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
      name: 'workspace_relocate_rebuild_registry',
      description:
        'Rebuild a DSH workspace registry from session log headers: scans <home>/sessions, reads each header cwd, groups sessions by path and rewrites storages/workspace.json. Use dryRun first; writing requires confirm: true, and the target DSH must be fully closed.',
      parameters: {
        type: 'object',
        properties: {
          home: { type: 'string', description: 'DSH home to repair. Omit to use the current home.' },
          dryRun: { type: 'boolean', description: 'Only report what would change; no files are written.' },
          confirm: { type: 'boolean', description: 'Must be true to write the rebuilt registry.' },
        },
        required: [],
        additionalProperties: false,
      },
      output: toolOut,
      isConcurrencySafe: (args) => Boolean(args && args.dryRun === true),
      async execute(args) {
        const home = normalizeHome((args && args.home) || '');
        return stringify(rebuildRegistry({ home, confirm: Boolean(args && args.confirm), dryRun: Boolean(args && args.dryRun) }));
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
          titles: { type: 'array', items: { type: 'string' }, description: 'Optional workspace titles to migrate. Omit to migrate every workspace in the source home.' },
          sessionIds: { type: 'array', items: { type: 'string' }, description: 'Optional session ids to migrate. Omit to migrate every session of the selected workspaces.' },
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
          titles: { type: 'array', items: { type: 'string' }, description: 'Optional workspace titles to migrate.' },
          sessionIds: { type: 'array', items: { type: 'string' }, description: 'Optional session ids to migrate. Omit to migrate every session of the selected workspaces.' },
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
        properties: { home: { type: 'string', description: 'DSH home to verify. Defaults to DSH_HOME.' } },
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
    },
    {
      name: 'workspace_relocate_rollback',
      description:
        'Restore a target DSH home from a backup written by workspace_relocate_apply: restore the workspace registry, move session directories back, restore backed-up session files, and remove sessions the migration created. Requires confirm: true. Omit backupId to use the newest backup. C: workspace copies are left in place.',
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
}

/** 注册 Agent 工具 */
export function registerTools(ctx, tools, log, targetRoot) {
  if (!tools || typeof tools.register !== 'function') {
    log('warn', 'tools 服务不可用，插件未注册任何工具');
    return 0;
  }
  let registered = 0;
  for (const definition of definitions({ log, targetRoot })) {
    try {
      ctx.effect(() => {
        const dispose = tools.register(definition);
        registered++;
        return () => {
          try { if (typeof dispose === 'function') dispose(); } catch { /* ignore */ }
        };
      });
    } catch (error) {
      log('warn', `注册工具 ${definition.name} 失败：${(error && error.message) || error}`);
    }
  }
  log('info', `已注册 ${registered} 个迁移工具；默认 targetRoot=${targetRoot}`);
  return registered;
}
