// 构建：本插件 UI + 合入的 dsh-workspace-migrate 浏览器端（API 前缀改写为本插件命名空间）。
// 生成物 client.js 由本脚本产出，请勿手改。
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8').replace(/^\uFEFF/, '');

// 取出 factory 的函数体（不含最外层花括号）
function extractFactory(source, label) {
  const loadIndex = source.indexOf('__ModuleLoader__.load({');
  if (loadIndex < 0) throw new Error('无法识别模块包装: ' + label);
  const rest = source.slice(loadIndex);
  const match = /factory\s*(?::\s*)?\(?\s*require\s*\)?\s*(?:=>\s*)?\{/.exec(rest);
  if (!match) throw new Error('无法识别 factory 定义: ' + label);
  let body = rest.slice(match.index + match[0].length);
  body = body.replace(/\s*\}\);?\s*$/, '');
  body = body.replace(/\s*\},?\s*$/, '');
  return body;
}

const own = extractFactory(read('client.src.js'), 'client.src.js');
let migrate = extractFactory(read('lib/migrate/client.js'), 'lib/migrate/client.js');
migrate = migrate
  .split("'/api/dsh-migrate'").join("'/workspace-relocate/api/migrate'")
  .split("'/api/dsh-session-path'").join("'/workspace-relocate/api/migrate-session-path'");

const out = `// 由 scripts/build-client.mjs 生成；请修改 client.src.js 或 lib/migrate 后重新构建。
// 组成：本插件 UI + 合入的 dsh-workspace-migrate（lij0000-arch，MIT）浏览器端。
window.__ModuleLoader__.load({
  id: 'dsh-workspace-relocate',
  factory(require) {
    const ownModule = (function () {
${own}
    })();

    // ---- 合入的 dsh-workspace-migrate（MIT, lij0000-arch/dsh-workspace-migrate） ----
    function vendorMigrate(require) {
${migrate}
    }

    // 统一入口：上游的槽位注册被拦截，组件收进这里由本插件页面渲染；
    // 只有非侵入式 overlay 继续交给宿主。
    const views = { migrate: {} };
    window.__WREL_VENDOR_VIEWS__ = views;

    function makeCaptureCtx(realCtx, store) {
      const slots = {
        inject(name, register) {
          if (name === 'shell.overlay') return realCtx.slots.inject(name, register);
          try { return register(); } catch { return undefined; }
        },
        register(options, component) {
          if (options.name === 'shell.overlay') return realCtx.slots.register(options, component);
          const key = options.id || options.key || options.name;
          store[key] = { options, component };
          return () => { delete store[key]; };
        },
      };
      return new Proxy(realCtx, {
        get(target, prop) {
          if (prop === 'slots') return slots;
          const value = Reflect.get(target, prop);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    }

    // 上游 UI 需要 locale；宿主未提供或抛错时给一个能注册/翻译的最小实现。
    const localeStub = (() => {
      const dictionaries = new Map();
      const language = 'zh';
      return {
        register(namespace, lang, dict) { dictionaries.set(namespace + ':' + lang, dict || {}); },
        bind(namespace) {
          return (key) => {
            const dict = dictionaries.get(namespace + ':' + language) || dictionaries.get(namespace + ':zh') || {};
            return dict[key] !== undefined ? dict[key] : key;
          };
        },
        subscribe() { return () => {}; },
        getSnapshot() { return language; },
      };
    })();
    function vendorCtx(ctx) {
      return new Proxy(ctx, {
        get(target, prop) {
          if (prop === 'locale') {
            let real;
            try { real = target.locale || (typeof target.get === 'function' ? target.get('locale') : undefined); }
            catch { real = undefined; }
            return real || localeStub;
          }
          if (prop === 'get') {
            return (name) => {
              let real;
              try { real = typeof target.get === 'function' ? target.get(name) : undefined; }
              catch { real = undefined; }
              if (name === 'locale' && !real) return localeStub;
              return real;
            };
          }
          const value = Reflect.get(target, prop);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    }

    return {
      name: 'dsh-workspace-relocate',
      inject: ['slots'],
      apply(ctx) {
        ownModule.apply(ctx);
        try {
          const mod = vendorMigrate(require);
          if (mod && typeof mod.apply === 'function') mod.apply(makeCaptureCtx(vendorCtx(ctx), views.migrate));
        } catch (error) {
          window.__WREL_VENDOR_ERRORS__ = window.__WREL_VENDOR_ERRORS__ || {};
          window.__WREL_VENDOR_ERRORS__['dsh-workspace-migrate'] = (error && (error.stack || error.message)) || String(error);
          if (typeof console !== 'undefined') console.error('[dsh-workspace-relocate] 合入的迁移面板未能挂载', error);
        }
      },
    };
  },
});
`;

writeFileSync(join(root, 'client.js'), out, 'utf8');
console.log('client.js 已生成:', out.length, '字节');
