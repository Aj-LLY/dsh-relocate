// 跨机搬家的适配层：把本插件契约翻译成 migrate 引擎调用，再把结果映射回契约结构。
import { promises as fsp } from 'node:fs';
import { join } from 'node:path';

const SKIP_DIRS = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', '.cache', '.pnpm-store', 'dist', '.next']);

// 项目文件大小（与会话大小分开统计，便于和导出包对齐）
async function directorySize(root) {
  let total = 0;
  const walk = async (dir) => {
    let entries = [];
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name.toLowerCase())) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) { await walk(full); continue; }
      try { total += (await fsp.stat(full)).size; } catch { /* ignore */ }
    }
  };
  await walk(root);
  return total;
}
const BASE = '/workspace-relocate/api/migrate';
const SESSION_BASE = '/workspace-relocate/api/migrate-session-path';

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function mapPack(raw) {
  return {
    path: raw.path,
    name: raw.name,
    sessionCount: Number(raw.sessions) || 0,
    workspaceCount: Number(raw.workspaces) || 0,
    bytes: Number(raw.bytes) || 0,
    createdAt: raw.createdAt || null,
    imported: Boolean(raw.imported),
    overlap: { existing: Number(raw.existing) || 0, total: Number(raw.total ?? raw.sessions) || 0 },
  };
}

function mapExportResult(raw) {
  if (!raw) return null;
  return {
    mode: raw.mode || 'perProject',
    files: Array.isArray(raw.files) ? raw.files : (raw.path ? [raw.path] : []),
    workspaces: Number(raw.workspaces) || 0,
    sessions: Number(raw.sessions) || 0,
    bytes: Number(raw.bytes) || 0,
    sessionBytes: Number(raw.sessionBytes) || 0,
    filesBytes: Number(raw.filesBytes) || 0,
    attachmentsBytes: Number(raw.attachmentsBytes) || 0,
    filesCopied: Number(raw.filesCopied) || 0,
    filesUnchanged: Number(raw.filesUnchanged) || 0,
    illegalNames: Number(raw.illegalNames) || 0,
    largeFiles: Array.isArray(raw.largeFiles) ? raw.largeFiles : [],
  };
}

function mapTask(raw) {
  const phase = String(raw.phase || raw.status || 'running');
  const state = phase === 'running' ? 'running' : (phase === 'done' ? 'done' : 'failed');
  return {
    id: raw.id,
    kind: raw.kind,
    state,
    progress: {
      stage: raw.message || (state === 'running' ? '处理中…' : ''),
      current: Number(raw.done) || 0,
      total: Number(raw.total) || 0,
    },
    result: state === 'done' ? (raw.kind === 'export' ? mapExportResult(raw.result) : { ...(raw.result || {}), restartRequired: true }) : null,
    error: state === 'failed' ? (raw.error || '任务失败') : null,
  };
}

/** 创建跨机搬家适配器 */
export function createMigrateAdapter(rpc) {
  async function get(path) {
    return rpc.dispatch('GET', BASE + path);
  }
  async function post(path, body) {
    return rpc.dispatch('POST', BASE + path, body);
  }

  return {
    async inventory() {
      const raw = await get('/inventory');
      const bytesById = new Map((raw.sessions || []).map((session) => [String(session.id), Number(session.bytes) || 0]));
      const workspaces = [];
      for (const workspace of raw.workspaces || []) {
        const ids = Array.isArray(workspace.sessionIds) ? workspace.sessionIds.map(String) : [];
        const sessionBytes = ids.reduce((sum, id) => sum + (bytesById.get(id) || 0), 0);
        const filesBytes = workspace.path ? await directorySize(workspace.path) : 0;
        workspaces.push({
          id: workspace.id,
          title: workspace.title,
          path: workspace.path,
          sessionCount: ids.length,
          sessionBytes,
          filesBytes,
          bytes: sessionBytes + filesBytes,
          missingSessions: 0,
        });
      }
      const plugins = raw.plugins && typeof raw.plugins === 'object'
        ? (Array.isArray(raw.plugins) ? { count: raw.plugins.length, items: raw.plugins } : { count: Number(raw.plugins.count) || 0, items: raw.plugins.items || [] })
        : { count: 0, items: [] };
      return {
        home: raw.home,
        migrationsDir: raw.migrationsDir,
        hostPlatform: ({ win32: 'windows', darwin: 'macos' })[raw.hostPlatform] || raw.hostPlatform || 'unknown',
        workspaces,
        hasAttachments: Boolean(raw.hasAttachments),
        bundles: (raw.bundles || []).map(mapPack),
        plugins,
        lastImport: raw.lastImport || null,
      };
    },

    async preview(paths, rootDir, remap) {
      const list = Array.isArray(paths) ? paths.filter(Boolean) : [];
      if (!list.length) throw fail('invalid_request', '没有选择迁移包');
      const query = '/check?path=' + encodeURIComponent(list[0])
        + '&rootDir=' + encodeURIComponent(rootDir || '')
        + '&remap=' + encodeURIComponent(JSON.stringify(remap && typeof remap === 'object' ? remap : {}));
      const raw = await get(query);
      const items = (raw.comparisons || []).map((entry) => ({
        packPath: raw.path,
        sessionId: entry.id,
        title: entry.title || entry.packTitle || entry.id,
        action: entry.verdict || 'new',
        localEvents: entry.localEvents ?? 0,
        packEvents: entry.packEvents ?? 0,
      }));
      return {
        sessions: Number(raw.scanned ?? raw.sessions) || 0,
        attachments: Number(raw.totalRefs) || 0,
        missing: Number(raw.totalMissing) || 0,
        items,
        warnings: raw.advice ? [raw.advice] : [],
        packPath: raw.path,
      };
    },

    async importRun(input) {
      const raw = await post('/import', {
        bundlePaths: Array.isArray(input.paths) ? input.paths.map(String) : [],
        rootDir: input.rootDir || undefined,
        remap: input.remap && typeof input.remap === 'object' ? input.remap : {},
        includeFiles: input.includeFiles !== false,
        overwriteFiles: Boolean(input.overwriteFiles),
        rewritePaths: input.rewritePaths !== false,
        sessionDecisions: input.decisions && typeof input.decisions === 'object' ? input.decisions : {},
        autoDecide: false,
      });
      if (!raw || !raw.taskId) throw fail('engine_error', '导入任务未创建');
      return { taskId: raw.taskId };
    },

    async rollbackLast() {
      const raw = await post('/rollback', { useLast: true });
      if (raw && raw.error) throw fail('conflict', raw.error);
      return { sessions: (raw.sessions || []).length, workspaces: (raw.workspaces || []).length };
    },

    async scan(dir) {
      if (!dir || !String(dir).trim()) throw fail('invalid_request', '缺少目录参数');
      const raw = await get('/scan?dir=' + encodeURIComponent(dir));
      if (raw && raw.error) throw fail('not_found', raw.error);
      return { dir: raw.dir || dir, packs: (raw.bundles || []).map(mapPack) };
    },

    async exportRun(input) {
      const raw = await post('/export', {
        workspaceIds: Array.isArray(input.workspaceIds) ? input.workspaceIds.map(String) : [],
        packageFormat: 'perProject',
        targetPlatform: input.targetPlatform || undefined,
        outDir: input.outDir || undefined,
        includeFiles: input.includeFiles !== false,
        includeAttachments: input.includeAttachments !== false,
        includePlugins: Boolean(input.includePlugins),
        rewritePaths: Boolean(input.rewritePaths),
      });
      if (!raw || !raw.taskId) throw fail('engine_error', '导出任务未创建');
      return { taskId: raw.taskId };
    },

    async exportUpdate(paths) {
      const list = Array.isArray(paths) ? paths.filter(Boolean) : [];
      if (!list.length) throw fail('invalid_request', '没有选择迁移包');
      const raw = await post('/export', { bundlePaths: list });
      if (!raw || !raw.taskId) throw fail('engine_error', '更新任务未创建');
      return { taskId: raw.taskId };
    },

    async sessionsList() {
      const raw = await rpc.dispatch('GET', SESSION_BASE + '/list');
      // 登记数来自工作区表；显示数=引擎口径（与侧栏一致：不含子代理/空/归档会话）
      const inventory = await this.inventory().catch(() => ({ workspaces: [] }));
      const registeredByPath = new Map((inventory.workspaces || []).map((workspace) => [String(workspace.path).toLowerCase(), workspace.sessionCount]));
      return {
        home: raw.home,
        groups: (raw.groups || []).map((group) => ({
          cwd: group.cwd,
          title: group.title,
          workspaceId: group.workspaceId || null,
          registeredCount: registeredByPath.get(String(group.cwd || '').toLowerCase()) ?? null,
          hiddenCount: (() => {
            const total = registeredByPath.get(String(group.cwd || '').toLowerCase());
            return typeof total === 'number' ? Math.max(0, total - (group.sessions || []).length) : null;
          })(),
          sessions: (group.sessions || []).map((session) => ({
            id: session.id, cwd: session.cwd, title: session.title,
            events: session.events ?? null, live: Boolean(session.live),
          })),
        })),
        fixTool: raw.fixTool || null,
      };
    },

    async sessionApply(body) {
      const raw = await rpc.dispatch('POST', SESSION_BASE + '/apply', {
        sessionId: body.sessionId,
        newCwd: body.newCwd,
        rewritePaths: Boolean(body.rewritePaths),
        skipWorkspace: Boolean(body.skipWorkspace),
      });
      return { sessionId: raw.sessionId || body.sessionId, newCwd: raw.newCwd || body.newCwd, rewritten: Number(raw.rewritten) || 0 };
    },

    async workspaceApply(body) {
      const raw = await rpc.dispatch('POST', SESSION_BASE + '/workspace-apply', {
        cwd: body.cwd,
        newCwd: body.newCwd,
        rewritePaths: Boolean(body.rewritePaths),
        copyFiles: Boolean(body.copyFiles),
      });
      return { moved: Number(raw.moved) || 0, rewritten: Number(raw.rewritten) || 0 };
    },

    async reconcile() {
      const raw = await rpc.dispatch('POST', SESSION_BASE + '/reconcile', {});
      return { attached: Number(raw.attached) || 0, matched: Number(raw.matched) || 0, errors: raw.errors || [] };
    },

    async task(id) {
      const raw = await get('/task?id=' + encodeURIComponent(id));
      if (!raw || raw.error) throw fail('not_found', (raw && raw.error) || '任务不存在或已过期');
      return mapTask(raw);
    },
  };
}
