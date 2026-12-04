// dsh-workspace-relocate：把 DSH 工作区与会话迁移到另一个 home 的新路径（复制语义）
//
// Agent 工具（6 个）与 Web UI（侧栏「迁移」页）共用同一套引擎，操作只有一份实现。
//   workspace_relocate_status / _plan / _apply / _verify / _backups / _rollback
//
// 设计约束（来自 DSH 源码，务必保留）：
//   会话归属 = realpath(header.cwd) === workspace.path
//   会话文件 = <home>/sessions/<projectKey(header.cwd)>/<id>/session.v4.jsonl.zstd
//   会话是多帧 zstd，header 单独一帧；只能替换第一帧。

import { readFileSync, copyFileSync, writeFileSync } from 'node:fs';
import * as vendorMigrate from './vendor/migrate/index.js';
import * as vendorChatsync from './vendor/chatsync/lib/index.js';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

import {
  DEFAULT_TARGET_ROOT,
  applyRelocate,
  discover,
  planRelocate,
  rollbackRelocate,
  verifyHome,
  listBackups,
  resolveCurrentHome,
  workspaceRoots,
  listDirectories,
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

function normalizeHome(value) {
  if (value && String(value).trim()) return String(value).trim();
  const resolved = resolveCurrentHome();
  if (resolved.home) return resolved.home;
  throw new Error('需要 home 参数（无法自动判定当前 home；候选：' + (resolved.candidates || []).join(' / ') + '）');
}

// ---------------- 合入的上游能力 ----------------
// 两者均为 MIT：dsh-workspace-migrate（lij0000-arch）、dsh-chatsync（dpskk2）。
// 合入方式是"原样 vendor + 在同一个宿主上下文里 apply"，不修改其源码。
const VENDOR_PLUGINS = [
  { id: 'dsh-workspace-migrate', pkg: 'dsh-workspace-migrate', label: '跨机搬家', module: vendorMigrate },
  { id: 'dsh-chatsync', pkg: '@dpskk2/dsh-chatsync', label: '持续同步', module: vendorChatsync },
];

function detectStandalonePlugin(packageName) {
  const profileDir = process.env.DSH_PROFILE_DIR;
  if (!profileDir) return false;
  const dir = join(profileDir, 'node_modules', ...packageName.split('/'));
  return existsSyncSafe(join(dir, 'package.json'));
}

function existsSyncSafe(file) {
  try { return readFileSync(file, 'utf8').length > 0; } catch { return false; }
}

function mountVendorPlugins(ctx, log) {
  for (const vendor of VENDOR_PLUGINS) {
    if (!vendor.module || typeof vendor.module.apply !== 'function') {
      log('warn', `合入的 ${vendor.id} 模块不可用，已跳过`);
      continue;
    }
    if (detectStandalonePlugin(vendor.pkg)) {
      log('info', `检测到独立安装的 ${vendor.pkg}，跳过内置副本以免重复挂载`);
      continue;
    }
    const services = Array.isArray(vendor.module.inject) ? vendor.module.inject : [];
    const mount = (scoped) => {
      try {
        vendor.module.apply(scoped, {});
        log('info', `已合入 ${vendor.id}（${vendor.label}）`);
      } catch (error) {
        log('warn', `合入 ${vendor.id} 失败：${(error && error.message) || error}`);
      }
    };
    try {
      if (typeof ctx.inject === 'function') ctx.inject(services, (guarded) => mount(guarded));
      else mount(ctx);
    } catch (error) {
      log('warn', `合入 ${vendor.id} 的服务依赖不可用：${(error && error.message) || error}`);
    }
  }
}

// ---------------- Web UI 的 HTTP 接口 ----------------
const MAX_BODY_BYTES = 1024 * 1024;

function sendJson(res, code, payload) {
  if (!res || typeof res.writeHead !== 'function') return;
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

// 只接受本站页面发起的同源 JSON 请求，其它网页无法驱动迁移。
function requestRejection(req) {
  const headers = req?.headers;
  if (!headers || typeof headers !== 'object') return null;
  const site = String(headers['sec-fetch-site'] || '').toLowerCase();
  if (site === 'cross-site') return 'cross-site';
  const origin = headers.origin;
  if (origin === 'null') return 'opaque-origin';
  if (origin) {
    let parsed;
    try { parsed = new URL(origin); } catch { return 'invalid-origin'; }
    const host = String(headers.host || '').toLowerCase();
    if (/^https?:$/.test(parsed.protocol) && host && parsed.host.toLowerCase() !== host) return 'cross-origin';
  }
  if (req.method && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const length = Number(headers['content-length'] || 0);
    if (length > MAX_BODY_BYTES) return 'too-large';
    if (length > 0 && !/^application\/json\s*(?:;|$)/i.test(String(headers['content-type'] || ''))) return 'content-type';
  }
  return null;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) { reject(new Error('请求体过大')); req.destroy?.(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (error) { reject(new Error('请求体不是合法 JSON')); }
    });
    req.on('error', reject);
  });
}

function guard(handler) {
  return async (req, res) => {
    const reason = requestRejection(req);
    if (reason) {
      sendJson(res, reason === 'too-large' ? 413 : reason === 'content-type' ? 415 : 403, {
        ok: false, error: '请求来源或格式不被接受（' + reason + '），请从 DSH 的迁移页面操作。',
      });
      return;
    }
    try { await handler(req, res); }
    catch (error) { sendJson(res, 500, { ok: false, error: (error && error.message) || String(error) }); }
  };
}

// ---------------- 更新检查 ----------------
const REPO = 'Aj-LLY/dsh-relocate';
const REPO_URL = 'https://github.com/' + REPO + '.git';

function installedVersion() {
  try {
    const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
    return pkg.version || '0.0.0';
  } catch { return '0.0.0'; }
}

// 宿主进程不读系统代理；这里取出 WinINET 代理，供 git 使用。
function systemProxyEnv() {
  const env = { ...process.env };
  try {
    const out = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], { encoding: 'utf8', timeout: 4000, windowsHide: true });
    const enabled = /ProxyEnable\s+REG_DWORD\s+0x0*1/i.test(out);
    const match = /ProxyServer\s+REG_SZ\s+(\S+)/i.exec(out);
    if (enabled && match) {
      const server = match[1].trim();
      const value = /^[a-z]+:\/\//i.test(server) ? server : 'http://' + server;
      env.HTTPS_PROXY = value;
      env.HTTP_PROXY = value;
      env.ALL_PROXY = value;
      env.NO_PROXY = 'localhost,127.0.0.1';
    }
  } catch { /* 无代理时直连 */ }
  return env;
}

function parseVersion(text) {
  return String(text || '').replace(/^v/i, '').split(/[.-]/).slice(0, 3).map((part) => parseInt(part, 10) || 0);
}
function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  }
  return 0;
}

function checkUpdate() {
  const installed = installedVersion();
  const profile = process.env.DSH_PROFILE || 'desktop';
  const result = {
    installed,
    latest: null,
    hasUpdate: false,
    updateCommand: 'dsh plugin --profile ' + profile + ' add github:' + REPO,
    restartRequired: true,
    checkedAt: new Date().toISOString(),
    error: null,
  };
  try {
    const out = execFileSync('git', ['ls-remote', '--tags', '--refs', REPO_URL], {
      encoding: 'utf8', timeout: 12000, windowsHide: true, env: systemProxyEnv(),
    });
    const versions = out.split('\n')
      .map((line) => /refs\/tags\/v?(\d+\.\d+\.\d+)$/.exec(line.trim()))
      .filter(Boolean)
      .map((match) => match[1]);
    if (versions.length) {
      versions.sort((a, b) => compareVersions(a, b));
      result.latest = versions[versions.length - 1];
      result.hasUpdate = compareVersions(result.latest, installed) > 0;
    }
  } catch (error) {
    result.error = '无法读取远端版本（' + ((error && error.message) || error) + '）';
  }
  return result;
}

// ---------------- 可组合的跨机能力 ----------------
// 工作台只负责"入口统一 + 探测 + 一键安装"，不复制上游代码；两者都是 MIT。
const CAPABILITIES = [
  {
    id: 'workspace-migrate',
    package: 'dsh-workspace-migrate',
    title: '跨机搬家（一次性）',
    summary: '把工作区、对话与项目文件打包成 .dshmig，在另一台电脑导入；导入时用官方服务重建会话。适合换电脑/搬家。',
    entryHint: '设置 → 迁移到另一台电脑',
    panelKey: null,
    installSpec: 'dsh-workspace-migrate',
    needs: '离线可用',
  },
  {
    id: 'chatsync',
    package: '@dpskk2/dsh-chatsync',
    title: '跨机持续同步',
    summary: '把会话、附件、设置与项目文件同步到你自己的私有 Git 仓库，两台电脑双向同步并处理冲突。适合长期两台机器来回用。',
    entryHint: '侧栏 → 同步',
    panelKey: 'dsh-sync',
    installSpec: '@dpskk2/dsh-chatsync',
    needs: '需要 Git 与 GitHub CLI（或其它托管站的私有仓库）',
  },
];

function packageDir(packageName) {
  const profileDir = process.env.DSH_PROFILE_DIR;
  if (!profileDir) return null;
  return join(profileDir, 'node_modules', ...packageName.split('/'));
}

function installedVersionOf(packageName) {
  try {
    const dir = packageDir(packageName);
    if (!dir) return null;
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8').replace(/^\uFEFF/, ''));
    return pkg.version || '0.0.0';
  } catch { return null; }
}

function detectCapabilities() {
  return CAPABILITIES.map((cap) => {
    const version = installedVersionOf(cap.package);
    return {
      id: cap.id,
      package: cap.package,
      title: cap.title,
      summary: cap.summary,
      entryHint: cap.entryHint,
      panelKey: cap.panelKey,
      needs: cap.needs,
      installSpec: cap.installSpec,
      installed: version !== null,
      version,
    };
  });
}

// 装完把包名写进 profile 的 dsh.profile.bundles（等价于插件管理器的"选中"步骤）。
function ensureBundleSelected(packageName) {
  const profileDir = process.env.DSH_PROFILE_DIR;
  if (!profileDir) return false;
  try {
    const file = join(profileDir, 'package.json');
    const json = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    json.dsh = json.dsh || {};
    json.dsh.profile = json.dsh.profile || {};
    const bundles = Array.isArray(json.dsh.profile.bundles) ? json.dsh.profile.bundles : [];
    if (bundles.includes(packageName)) return false;
    copyFileSync(file, file + '.bak-relocate');
    json.dsh.profile.bundles = [packageName, ...bundles];
    writeFileSync(file, JSON.stringify(json, null, 2) + '\n', 'utf8');
    return true;
  } catch { return false; }
}

function installCapability(id) {
  const cap = CAPABILITIES.find((entry) => entry.id === id);
  if (!cap) throw new Error('未知能力: ' + id);
  const profile = process.env.DSH_PROFILE || 'desktop';
  const result = { id, package: cap.package, installed: false, version: null, bundleSelected: false, restartRequired: true, output: '', error: null };
  try {
    const output = execFileSync('cmd', ['/c', 'dsh', 'plugin', '--profile', profile, 'add', cap.installSpec], {
      encoding: 'utf8', timeout: 300000, windowsHide: true, env: systemProxyEnv(),
    });
    result.output = String(output || '').split('\n').slice(-6).join('\n').trim();
  } catch (error) {
    result.error = ((error && error.message) || '安装失败').trim();
    result.output = ((error && error.stdout ? String(error.stdout) : '') + (error && error.stderr ? String(error.stderr) : '')).split('\n').slice(-8).join('\n').trim();
    return result;
  }
  result.version = installedVersionOf(cap.package);
  result.installed = result.version !== null;
  result.bundleSelected = ensureBundleSelected(cap.package);
  return result;
}

// 一键更新：在宿主里执行 dsh plugin add，替换 profile 里的插件包。
// 宿主插件在 DSH 启动时加载，所以更新后必须重启才生效（这是 DSH 的机制，不是插件选择）。
function runUpdate() {
  const profile = process.env.DSH_PROFILE || 'desktop';
  const command = 'dsh plugin --profile ' + profile + ' add github:' + REPO;
  const result = { updated: false, command, restartRequired: true, installed: installedVersion(), output: '', error: null };
  try {
    const output = execFileSync('cmd', ['/c', 'dsh', 'plugin', '--profile', profile, 'add', 'github:' + REPO], {
      encoding: 'utf8',
      timeout: 300000,
      windowsHide: true,
      env: systemProxyEnv(),
    });
    result.output = String(output || '').split('\n').slice(-6).join('\n').trim();
    result.installed = installedVersion();
    result.updated = true;
  } catch (error) {
    const stdout = error && error.stdout ? String(error.stdout) : '';
    const stderr = error && error.stderr ? String(error.stderr) : '';
    result.error = ((error && error.message) || '更新失败').trim();
    result.output = (stdout + stderr).split('\n').slice(-8).join('\n').trim();
  }
  return result;
}

function registerRelocateRoutes(ctx, log) {
  const routes = [
    {
      method: 'GET',
      path: '/workspace-relocate/api/status',
      handler: guard(async (_req, res) => {
        const info = discover();
        let backups = [];
        try { backups = listBackups(info.currentHome || '').map((b) => ({ id: b.id, from: b.meta && b.meta.from, to: b.meta && b.meta.to, targetRoot: b.meta && b.meta.targetRoot })); }
        catch { backups = []; }
        sendJson(res, 200, { ok: true, data: { ...info, backups } });
      }),
    },    {
      method: 'GET',
      path: '/workspace-relocate/api/update-check',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: checkUpdate() });
      }),
    },    {
      method: 'GET',
      path: '/workspace-relocate/api/roots',
      handler: guard(async (req, res) => {
        const url = new URL(req.url || '/', 'http://localhost');
        const home = url.searchParams.get('home') || '';
        sendJson(res, 200, { ok: true, data: { home, roots: workspaceRoots(home) } });
      }),
    },
    {
      method: 'GET',
      path: '/workspace-relocate/api/browse',
      handler: guard(async (req, res) => {
        const url = new URL(req.url || '/', 'http://localhost');
        sendJson(res, 200, { ok: true, data: listDirectories(url.searchParams.get('path') || '') });
      }),
    },    {
      method: 'GET',
      path: '/workspace-relocate/api/capabilities',
      handler: guard(async (_req, res) => {
        sendJson(res, 200, { ok: true, data: { capabilities: detectCapabilities() } });
      }),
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
    {
      method: 'POST',
      path: '/workspace-relocate/api/plan',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        const plan = planRelocate({ from: body.from, to: body.to, targetRoot: body.targetRoot || DEFAULT_TARGET_ROOT, titles: body.titles, sessionIds: body.sessionIds });
        sendJson(res, 200, { ok: true, data: plan });
      }),
    },
    {
      method: 'POST',
      path: '/workspace-relocate/api/apply',
      handler: guard(async (req, res) => {
        const body = await readBody(req);
        if (body.confirm !== true) { sendJson(res, 400, { ok: false, error: '需要 confirm: true' }); return; }
        const result = applyRelocate({ from: body.from, to: body.to, targetRoot: body.targetRoot || DEFAULT_TARGET_ROOT, titles: body.titles, sessionIds: body.sessionIds, confirm: true });
        log('info', `UI 迁移完成：workspaces=${result.workspaces.length}, problems=${result.problems}`);
        sendJson(res, 200, { ok: true, data: result });
      }),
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
        const url = new URL(req.url || '/', 'http://localhost');
        const home = url.searchParams.get('home') || normalizeHome(undefined);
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
  // webServer 是可选服务：没有它时插件保持可用（只剩 Agent 工具），而不是整个不激活。
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (guarded) => install(guarded.webServer));
  } else {
    install(ctx.webServer);
  }
}

// ---------------- Agent 工具 ----------------
export function apply(ctx, config = {}) {
  const log = makeLogger(ctx);
  const tools = typeof ctx.get === 'function' ? ctx.get('tools') : ctx.tools;
  const targetRoot = (config && config.targetRoot) || DEFAULT_TARGET_ROOT;

  registerRelocateRoutes(ctx, log);
  mountVendorPlugins(ctx, log);

  if (!tools || typeof tools.register !== 'function') {
    log('warn', 'tools 服务不可用，插件未注册任何工具');
    return;
  }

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
          sessionIds: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional session ids to migrate. Omit to migrate every session of the selected workspaces.',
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
          sessionIds: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional session ids to migrate. Omit to migrate every session of the selected workspaces.',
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
      log('warn', `注册工具 ${definition.name} 失败：${(error && error.message) || error}`);
    }
  }
  log('info', `已注册 ${registered} 个迁移工具；默认 targetRoot=${targetRoot}`);
}

export { name, inject };
