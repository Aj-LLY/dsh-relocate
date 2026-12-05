// 插件对外 HTTP 接口：本地迁移、目录浏览、版本检查、能力探测、一键更新。
import {
  DEFAULT_TARGET_ROOT,
  applyRelocate,
  discover,
  planRelocate,
  rollbackRelocate,
  verifyHome,
  listBackups,
  listDirectories,
  homePlaces,
  workspaceRoots,
  rebuildRegistry,
  quarantineShadows,
} from '../engine.js';
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { guard, readBody, sendJson } from './guard.js';
import { normalizeHome } from './util.js';
import { checkUpdate, installedVersion, runUpdate } from './update.js';
import { detectCapabilities, installCapability } from './capabilities.js';
import { migrateAdapter, syncAdapter } from './bridge/index.js';

function query(req) {
  return new URL(req.url || '/', 'http://localhost');
}

/** 返回全部契约路由定义 */
export function relocateRoutes(ctx, log) {
  const routes = [
    {
      method: 'GET',
      path: '/workspace-relocate/api/status',
      handler: guard(async (req, res) => {
        const url = String((req && req.url) || '');
        const fresh = /[?&]fresh=1/.test(url);
        const now = Date.now();
        if (!fresh && statusCache.data && now - statusCache.at < 8000) {
          sendJson(res, 200, { ok: true, data: statusCache.data });
          return;
        }
        const info = discover();
        let backups = [];
        try { backups = listBackups(info.currentHome || '').map((b) => ({ id: b.id, from: b.meta && b.meta.from, to: b.meta && b.meta.to, targetRoot: b.meta && b.meta.targetRoot })); }
        catch { backups = []; }
        const data = { ...info, version: installedVersion(), backups };
        statusCache = { at: now, data };
        sendJson(res, 200, { ok: true, data });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/update-check',
      handler: guard(async (_req, res) => sendJson(res, 200, { ok: true, data: checkUpdate() })),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/roots',
      handler: guard(async (req, res) => {
        const home = query(req).searchParams.get('home') || '';
        sendJson(res, 200, { ok: true, data: { home, roots: workspaceRoots(home) } });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/places',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: { places: homePlaces() } });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/browse',
      handler: guard(async (req, res) => {
        sendJson(res, 200, { ok: true, data: listDirectories(query(req).searchParams.get('path') || '') });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/capabilities',
      handler: guard(async (_req, res) => sendJson(res, 200, { ok: true, data: { capabilities: detectCapabilities() } })),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/capabilities/install',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: '需要 confirm: true' }); return; }
        const result = installCapability(body.id);
        log(result.installed ? 'info' : 'warn', `安装 ${body.id}: ${result.installed ? '成功 ' + result.version : '失败 ' + result.error}`);
        sendJson(res, result.installed ? 200 : 500, { ok: result.installed, data: result, error: result.error || undefined });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/update',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: '需要 confirm: true' }); return; }
        const result = runUpdate();
        log(result.updated ? 'info' : 'warn', `更新${result.updated ? '完成' : '失败'}：${result.installed}`);
        sendJson(res, result.updated ? 200 : 500, { ok: result.updated, data: result, error: result.error || undefined });
      }),
    },
    // ---- 跨机搬家：导出 ----
    {
      method: 'GET',
      path: '/workspace-relocate/api/export/inventory',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await migrateAdapter().inventory() });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/export/scan',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, { ok: true, data: await migrateAdapter().scan(body.dir) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/export/run',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, { ok: true, data: await migrateAdapter().exportRun(body) });
      }),
    },
    // ---- 持续同步 ----
    {
      method: 'GET',
      path: '/workspace-relocate/api/sync/status',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await syncAdapter().status() });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/config',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, { ok: true, data: await syncAdapter().config(body.patch) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/run',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } }); return; }
        sendJson(res, 200, { ok: true, data: await syncAdapter().run() });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/offline',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } }); return; }
        sendJson(res, 200, { ok: true, data: await syncAdapter().offline() });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/cancel',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await syncAdapter().cancel() });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/sync/backups',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await syncAdapter().backups() });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/backups/restore',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } }); return; }
        sendJson(res, 200, { ok: true, data: await syncAdapter().restoreBackup(body.id) });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/sync/settings/version',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await syncAdapter().settingsVersion() });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/settings/clear',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } }); return; }
        sendJson(res, 200, { ok: true, data: await syncAdapter().clearSettingsVersion() });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/sync/onboarding',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await syncAdapter().onboarding() });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/github/connect',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } }); return; }
        sendJson(res, 200, { ok: true, data: await syncAdapter().connectGitHub() });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/sync/preview',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await syncAdapter().preview() });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/sync/doctor',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await syncAdapter().doctor() });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/sync/conflicts',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await syncAdapter().conflicts() });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/conflicts/detail',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, { ok: true, data: await syncAdapter().conflict(body.id) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/conflicts/create-session',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } }); return; }
        sendJson(res, 200, { ok: true, data: await syncAdapter().createConflictSession(body.id) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/conflicts/restore',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } }); return; }
        sendJson(res, 200, { ok: true, data: await syncAdapter().restore(body.id) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sync/cleanup',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } }); return; }
        sendJson(res, 200, { ok: true, data: await syncAdapter().cleanup(body.days) });
      }),
    },
    // ---- 跨机搬家：导入 ----
    {
      method: 'POST',
      path: '/workspace-relocate/api/import/scan',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, { ok: true, data: await migrateAdapter().scan(body.dir) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/import/preview',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, { ok: true, data: await migrateAdapter().preview(body.paths, body.rootDir, body.remap) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/import/run',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } }); return; }
        sendJson(res, 200, { ok: true, data: await migrateAdapter().importRun(body) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/import/rollback',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } }); return; }
        sendJson(res, 200, { ok: true, data: await migrateAdapter().rollbackLast() });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/export/update',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, { ok: true, data: await migrateAdapter().exportUpdate(body.paths) });
      }),
    },
    // ---- 会话路径 ----
    {
      method: 'GET',
      path: '/workspace-relocate/api/sessions',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await migrateAdapter().sessionsList() });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sessions/apply',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, { ok: true, data: await migrateAdapter().sessionApply(body) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sessions/workspace-apply',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, { ok: true, data: await migrateAdapter().workspaceApply(body) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/sessions/reconcile',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: await migrateAdapter().reconcile() });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/tasks',
      handler: guard(async (req, res) => {
        const id = query(req).searchParams.get('id') || '';
        sendJson(res, 200, { ok: true, data: await migrateAdapter().task(id) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/plan',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, {
          ok: true,
          data: planRelocate({
            from: body.from,
            to: body.to,
            targetRoot: body.targetRoot || DEFAULT_TARGET_ROOT,
            titles: body.titles,
            sessionIds: body.sessionIds,
          }),
        });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/apply',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: '需要 confirm: true' }); return; }
        const result = applyRelocate({
          from: body.from,
          to: body.to,
          targetRoot: body.targetRoot || DEFAULT_TARGET_ROOT,
          titles: body.titles,
          sessionIds: body.sessionIds,
          confirm: true,
        });
        log('info', `UI 迁移完成：workspaces=${result.workspaces.length}, problems=${result.problems}`);
        sendJson(res, 200, { ok: true, data: result });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/repair/registry',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        const dryRun = body.dryRun === true;
        if (!dryRun && body.confirm !== true) {
          sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } });
          return;
        }
        const home = normalizeHome(body.home || '');
        sendJson(res, 200, { ok: true, data: rebuildRegistry({ home, confirm: body.confirm === true, dryRun, pruneMissing: body.pruneMissing === true }) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/repair/cleanup',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) {
          sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } });
          return;
        }
        const home = normalizeHome(body.home || '');
        sendJson(res, 200, { ok: true, data: quarantineShadows({ home, confirm: true }) });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/restart',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) {
          sendJson(res, 400, { ok: false, error: { code: 'invalid_request', message: '需要 confirm: true' } });
          return;
        }
        // 由独立脚本重启整个桌面应用：先结束所有同名进程，再重新启动。
        // 不能只让 host 子进程退出——桌面壳会把它当成 host 崩溃（crash-*.log）。
        const executable = process.execPath;
        const base = String(executable || '').toLowerCase();
        if (!base || !(base.endsWith('.exe') || base.includes('harness') || base.includes('electron'))) {
          sendJson(res, 400, { ok: false, error: { code: 'unsupported', message: '当前运行方式不支持自动重启，请手动退出并重新打开 DSH' } });
          return;
        }
        const escaped = executable.replace(/'/g, "''");
        const scriptPath = join(tmpdir(), 'dsh-restart-' + Date.now() + '.ps1');
        const script = [
          'Start-Sleep -Seconds 2',
          "Get-Process | Where-Object { try { $_.Path -eq '" + escaped + "' } catch { $false } } | Stop-Process -Force -ErrorAction SilentlyContinue",
          'Start-Sleep -Milliseconds 1500',
          "Start-Process -FilePath '" + escaped + "'",
          "Remove-Item -LiteralPath '" + scriptPath.replace(/'/g, "''") + "' -Force -ErrorAction SilentlyContinue",
        ].join("\r\n");
        try {
          writeFileSync(scriptPath, script, 'utf8');
          spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', scriptPath], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          }).unref();
        } catch (error) {
          try { rmSync(scriptPath, { force: true }); } catch { /* ignore */ }
          sendJson(res, 500, { ok: false, error: { code: 'engine_error', message: '无法启动重启脚本：' + ((error && error.message) || error) } });
          return;
        }
        sendJson(res, 200, { ok: true, data: { scheduled: true, executable, message: 'DSH 将在大约 4 秒内自动重启' } });      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/verify',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        sendJson(res, 200, { ok: true, data: verifyHome(normalizeHome(body.home)) });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/backups',
      handler: guard(async (req, res) => {
        const home = query(req).searchParams.get('home') || normalizeHome(undefined);
        const backups = listBackups(home).map((b) => ({ id: b.id, from: b.meta && b.meta.from, to: b.meta && b.meta.to, targetRoot: b.meta && b.meta.targetRoot, createdAt: b.meta && b.meta.createdAt }));
        sendJson(res, 200, { ok: true, data: { home, backups } });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/rollback',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: '需要 confirm: true' }); return; }
        const result = rollbackRelocate({ home: normalizeHome(body.home), backupId: body.backupId, confirm: true });
        sendJson(res, 200, { ok: true, data: result });
      }),
    },
  ];
  return routes;
}

// webServer 是可选服务：没有它时插件保持可用（只剩 Agent 工具）。
let statusCache = { at: 0, data: null };

/** 把路由注册到 webServer */
export function registerRoutes(ctx, log) {
  const routes = relocateRoutes(ctx, log);
  const install = (webServer) => {
    if (!webServer || typeof webServer.register !== 'function') {
      log('warn', 'webServer 不可用：迁移页面不会出现，Agent 工具仍可用');
      return;
    }
    const disposers = [];
    for (const route of routes) {
      try { disposers.push(webServer.register(route)); }
      catch (error) { log('warn', `注册路由 ${route.path} 失败：${(error && error.message) || error}`); }
    }
    if (disposers.length) {
      ctx.effect(() => () => {
        for (const dispose of disposers.splice(0)) {
          try { if (typeof dispose === 'function') dispose(); } catch { /* ignore */ }
        }
      });
      log('info', `已注册 ${disposers.length} 个迁移 API 路由`);
    }
  };
  if (typeof ctx.inject === 'function') ctx.inject(['webServer'], (guarded) => install(guarded.webServer));
  else install(ctx.webServer);
}
