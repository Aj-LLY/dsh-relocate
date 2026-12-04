// 合入的上游宿主端：原样 vendor + 在同一宿主上下文里 apply。
// 两者均为 MIT：dsh-workspace-migrate（lij0000-arch）、dsh-chatsync（dpskk2）。
import { readFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import * as vendorMigrate from '../vendored/migrate/index.js';
import * as vendorChatsync from '../vendored/chatsync/lib/index.js';
import { installedVersionOf } from './capabilities.js';

export const VENDOR_PLUGINS = [
  {
    id: 'dsh-workspace-migrate',
    pkg: 'dsh-workspace-migrate',
    label: '跨机搬家',
    module: vendorMigrate,
    serviceNames: ['sessionPersistence', 'workspaceRegistry'],
  },
  {
    id: 'dsh-chatsync',
    pkg: '@dpskk2/dsh-chatsync',
    label: '持续同步',
    module: vendorChatsync,
    serviceNames: ['webServer'],
  },
];

export function detectStandalonePlugin(packageName) {
  const profileDir = process.env.DSH_PROFILE_DIR;
  if (!profileDir) return false;
  try { return readFileSync(join(profileDir, 'node_modules', ...packageName.split('/'), 'package.json'), 'utf8').length > 0; }
  catch { return false; }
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
    // 合入的上游路由出异常时把堆栈写到临时文件，便于定位（不改变响应行为）。
    const debugFile = join(tmpdir(), 'wrel-vendor-error.log');
    const wrapServer = (server) => ({
      register: (route) => server.register({
        ...route,
        handler: async (req, res) => {
          try { return await route.handler(req, res); }
          catch (error) {
            try { appendFileSync(debugFile, new Date().toISOString() + ' ' + route.path + '\n' + ((error && (error.stack || error.message)) || error) + '\n\n'); }
            catch { /* ignore */ }
            throw error;
          }
        },
      }),
    });
    const wrapScoped = (scoped) => new Proxy(scoped, {
      get(target, prop) {
        if (prop === 'webServer') { const server = Reflect.get(target, prop); return server ? wrapServer(server) : server; }
        const value = Reflect.get(target, prop);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });

    const mount = (scoped) => {
      try {
        vendor.module.apply(wrapScoped(scoped), {});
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
