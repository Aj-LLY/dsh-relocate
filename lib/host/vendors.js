// 合入的上游引擎：原样 vendor + 统一改写路由到本插件的 API 命名空间。
// dsh-workspace-migrate（MIT, lij0000-arch）、dsh-chatsync（MIT, dpskk2）。
import { readFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import * as vendorMigrate from '../migrate/index.js';
import * as vendorChatsync from '../chatsync/lib/index.js';
import { installedVersionOf } from './capabilities.js';
import { upstreamRpc } from './upstream/index.js';

export const VENDOR_PLUGINS = [
  {
    id: 'dsh-workspace-migrate',
    pkg: 'dsh-workspace-migrate',
    label: '跨机搬家',
    module: vendorMigrate,
    serviceNames: ['sessionPersistence', 'workspaceRegistry', 'webServer'],
  },
  {
    id: 'dsh-chatsync',
    pkg: '@dpskk2/dsh-chatsync',
    label: '持续同步',
    module: vendorChatsync,
    serviceNames: ['webServer'],
  },
];

// 上游使用过的路径前缀 -> 本插件的命名空间
const PREFIX_MAP = [
  ['/dsh-sync/api', '/workspace-relocate/api/sync'],
  ['/api/dsh-migrate', '/workspace-relocate/api/migrate'],
  ['/api/dsh-session-path', '/workspace-relocate/api/migrate-session-path'],
];

export function mapVendorPath(path) {
  for (const [from, to] of PREFIX_MAP) {
    if (path.startsWith(from)) return to + path.slice(from.length);
  }
  return path;
}

export function detectStandalonePlugin(packageName) {
  const profileDir = process.env.DSH_PROFILE_DIR;
  if (!profileDir) return false;
  try { return readFileSync(join(profileDir, 'node_modules', ...packageName.split('/'), 'package.json'), 'utf8').length > 0; }
  catch { return false; }
}

const debugFile = () => join(tmpdir(), 'wrel-vendor-error.log');

// 把一次 handler 调用包起来：异常写诊断文件，再把原错误抛回宿主。
function wrapHandler(path, handler) {
  if (typeof handler !== 'function') return handler;
  return async (req, res) => {
    try { return await handler(req, res); }
    catch (error) {
      try { appendFileSync(debugFile(), new Date().toISOString() + ' ' + path + '\n' + ((error && (error.stack || error.message)) || error) + '\n\n'); }
      catch { /* ignore */ }
      throw error;
    }
  };
}

// 上游 migrate 用宿主的 connection 服务做身份校验；合并挂载时它拿不到该服务，
// 这里提供等价的同源校验：跨站/跨源请求拒绝，缺 Origin 的本地请求放行。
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
        try { parsed = new URL(origin); } catch { return 403; }
        const host = String(headers.host || '').toLowerCase();
        if (/^https?:$/.test(parsed.protocol) && host && parsed.host.toLowerCase() !== host) return 403;
      }
      return null;
    },
  };
}

export function mountVendorPlugins(ctx, log) {
  for (const vendor of VENDOR_PLUGINS) {
    if (!vendor.module || typeof vendor.module.apply !== 'function') {
      log('warn', `合入的 ${vendor.id} 模块不可用，已跳过`);
      continue;
    }
    if (detectStandalonePlugin(vendor.pkg)) {
      log('info', `检测到独立安装的 ${vendor.pkg}（v${installedVersionOf(vendor.pkg) || '?'}），跳过内置副本以免重复挂载`);
      continue;
    }
    const services = Array.isArray(vendor.module.inject) && vendor.module.inject.length
      ? vendor.module.inject
      : vendor.serviceNames;
    const mount = (scoped) => {
      // 录下上游注册的路由，稍后改写到本插件命名空间再注册到真实 webServer。
      const recorded = [];
      const recorder = { register(route) { recorded.push(route); return () => {}; } };
      try {
        const guard = connectionGuard();
        vendor.module.apply(new Proxy(scoped, {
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
        log('warn', `合入 ${vendor.id} 失败：${(error && error.message) || error}`);
        return;
      }
      const real = scoped.webServer;
      if (!real || typeof real.register !== 'function') {
        log('warn', `合入 ${vendor.id} 时没有可用的 webServer，接口未挂载`);
        return;
      }
      let registered = 0;
      const rpc = upstreamRpc();
      for (const route of recorded) rpc.server.register(route);
      for (const route of recorded) {
        const mapped = { ...route, path: mapVendorPath(route.path) };
        mapped.handler = wrapHandler(mapped.path, route.handler);
        try { real.register(mapped); registered++; }
        catch (error) { log('warn', `注册 ${mapped.path} 失败：${(error && error.message) || error}`); }
      }
      log('info', `已合入 ${vendor.id}（${vendor.label}）：${registered} 条路由`);
    };
    try {
      if (typeof ctx.inject === 'function') ctx.inject(services, (guarded) => mount(guarded));
      else mount(ctx);
    } catch (error) {
      log('warn', `合入 ${vendor.id} 的服务依赖不可用：${(error && error.message) || error}`);
    }
  }
}
