// 合并引擎挂载：把跨机搬家引擎接入内部桥接层。
// 引擎注册的路由只进内部 RPC，对外始终只暴露本插件的契约路由。
import { readFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import * as migrateEngine from '../migrate/index.js';
import { installedVersionOf } from './capabilities.js';
import { bridgeRpc } from './bridge/index.js';

/** 已合并进本插件的引擎清单 */
export const MERGED_ENGINES = [
  {
    id: 'workspace-relocate-migrate',
    pkg: 'dsh-workspace-relocate',
    label: '跨机搬家',
    module: migrateEngine,
    serviceNames: ['sessionPersistence', 'workspaceRegistry', 'webServer'],
  },
];

// 历史路由前缀 → 本插件命名空间（兼容旧客户端与旧数据）
const LEGACY_PREFIX_MAP = [
  ['/dsh-sync/api', '/workspace-relocate/api/sync'],
  ['/api/dsh-migrate', '/workspace-relocate/api/migrate'],
  ['/api/dsh-session-path', '/workspace-relocate/api/migrate-session-path'],
];

/** 映射历史路由前缀到本插件命名空间 */
export function mapLegacyPath(path) {
  for (const [from, to] of LEGACY_PREFIX_MAP) {
    if (path.startsWith(from)) return to + path.slice(from.length);
  }
  return path;
}

/** 检测同名包是否被独立安装（避免重复挂载） */
export function detectDuplicateInstall(packageName) {
  const profileDir = process.env.DSH_PROFILE_DIR;
  if (!profileDir) return false;
  try {
    return readFileSync(join(profileDir, 'node_modules', ...packageName.split('/'), 'package.json'), 'utf8').length > 0;
  } catch {
    return false;
  }
}

const debugFile = () => join(tmpdir(), 'wrel-engine-error.log');

// 把一次 handler 调用包起来：异常写诊断文件，再把原错误抛回宿主。
function wrapHandler(path, handler) {
  if (typeof handler !== 'function') return handler;
  return async (req, res) => {
    try {
      return await handler(req, res);
    } catch (error) {
      try {
        appendFileSync(debugFile(), new Date().toISOString() + ' ' + path + '\n' + ((error && (error.stack || error.message)) || error) + '\n\n');
      } catch { /* 诊断写入失败时忽略 */ }
      throw error;
    }
  };
}

// 合并引擎需要宿主 connection 服务做身份校验；挂载时用等价的同源校验替代：
// 跨站/跨源请求拒绝，缺 Origin 的本地请求放行。
function connectionGuard() {
  return {
    requestRejection({ headers }) {
      if (!headers || typeof headers !== 'object') return null;
      const site = String(headers['sec-fetch-site'] || '').toLowerCase();
      if (site === 'cross-site') return 403;
      const origin = headers.origin;
      if (origin === 'null') return 403;
      if (origin) {
        let parsed;
        try {
          parsed = new URL(origin);
        } catch {
          return 403;
        }
        const host = String(headers.host || '').toLowerCase();
        if (/^https?:$/.test(parsed.protocol) && host && parsed.host.toLowerCase() !== host) return 403;
      }
      return null;
    },
  };
}

/** 挂载合并引擎（仅内部 RPC，不注册真实路由） */
export function mountMergedEngines(ctx, log) {
  for (const engine of MERGED_ENGINES) {
    if (!engine.module || typeof engine.module.apply !== 'function') {
      log('warn', `合并引擎 ${engine.id} 不可用，已跳过`);
      continue;
    }
    if (detectDuplicateInstall(engine.pkg)) {
      log('info', `检测到独立安装的 ${engine.pkg}（v${installedVersionOf(engine.pkg) || '?'}），跳过内置副本以免重复挂载`);
      continue;
    }
    const services = Array.isArray(engine.module.inject) && engine.module.inject.length
      ? engine.module.inject
      : engine.serviceNames;
    const mount = (scoped) => {
      // 录下引擎注册的路由，稍后接入内部 RPC。
      const recorded = [];
      const recorder = { register(route) { recorded.push(route); return () => {}; } };
      try {
        const guard = connectionGuard();
        engine.module.apply(new Proxy(scoped, {
          get(target, prop) {
            if (prop === 'webServer') return recorder;
            if (prop === 'get') {
              return (name) => (name === 'connection' ? guard : (
                typeof target.get === 'function' ? target.get(name) : undefined
              ));
            }
            const value = Reflect.get(target, prop);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        }), {});
      } catch (error) {
        log('warn', `挂载合并引擎 ${engine.id} 失败：${(error && error.message) || error}`);
        return;
      }
      // 引擎路由只进内部 RPC，绝不注册到真实服务器：对外只有本插件契约。
      const rpc = bridgeRpc();
      for (const route of recorded) rpc.server.register(route);
      log('info', `已挂载合并引擎 ${engine.id}（${engine.label}）：${recorded.length} 条内部路由（不对外暴露）`);
    };
    try {
      if (typeof ctx.inject === 'function') ctx.inject(services, (guarded) => mount(guarded));
      else mount(ctx);
    } catch (error) {
      log('warn', `合并引擎 ${engine.id} 的服务依赖不可用：${(error && error.message) || error}`);
    }
  }
}
