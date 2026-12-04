// 把本插件的 UI 与两个上游插件的浏览器端 bundle 合成一个文件。
// 上游代码原样保留在 vendor/ 下（含各自 LICENSE），这里只做包装层改写：
//   window.__ModuleLoader__.load({ id, factory(require){ ... } })
//   ->  function vendorX(require){ ... }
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
  // 去掉结尾的 `});` / `})`，再去掉 factory 自身的收尾 `}` 或 `},`
  body = body.replace(/\s*\}\);?\s*$/, '');
  body = body.replace(/\s*\},?\s*$/, '');
  return body;
}

const own = extractFactory(read('client.src.js'), 'client.src.js');
const migrate = extractFactory(read('lib/vendored/migrate/client.js'), 'lib/vendored/migrate/client.js');
const chatsync = extractFactory(read('lib/vendored/chatsync/lib/client.js'), 'lib/vendored/chatsync/lib/client.js');

const out = `// 由 scripts/build-client.mjs 生成；请修改 client.src.js 或 lib/vendored/ 后重新构建。
// 组成：本插件 UI + 合入的 dsh-workspace-migrate（lij0000-arch）与 dsh-chatsync（dpskk2）浏览器端。
window.__ModuleLoader__.load({
  id: 'dsh-workspace-relocate',
  factory(require) {
    const ownModule = (function () {
${own}
    })();

    // ---- vendor: dsh-workspace-migrate (MIT, lij0000-arch/dsh-workspace-migrate) ----
    function vendorMigrate(require) {
${migrate}
    }

    // ---- vendor: dsh-chatsync (MIT, dpskk2/dsh-chatsync) ----
    function vendorChatsync(require) {
${chatsync}
    }

    const vendors = [
      { id: 'dsh-workspace-migrate', load: vendorMigrate },
      { id: 'dsh-chatsync', load: vendorChatsync },
    ];

    // 上游 UI 需要 locale 服务；宿主未提供时给一个最小桩，避免整块 UI 挂不上。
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
              catch { real = undefined; } // cordis 对未 inject 的服务会抛错
              if (name === 'locale' && !real) return localeStub;
              return real;
            };
          }
          const value = Reflect.get(target, prop);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    }

    // 统一入口：上游的侧栏与主面板注册被拦截，组件收进这里，由本插件页面渲染；
    // 只有非侵入式槽位（启动提示 overlay、同步配置设置分节）继续交给宿主。
    const views = { migrate: {}, chatsync: {} };
    window.__WREL_VENDOR_VIEWS__ = views;

    function makeCaptureCtx(realCtx, store) {
      const forward = (options) => options.name === 'shell.overlay'
        || (options.name === 'settings.section' && options.id === 'dsh-sync-manage');
      const slots = {
        inject(name, register) {
          if (name === 'shell.overlay') return realCtx.slots.inject(name, register);
          try { return register(); } catch (error) { if (typeof console !== 'undefined') console.error('[dsh-workspace-relocate] 上游槽位注册失败', name, error); }
          return undefined;
        },
        register(options, component) {
          if (forward(options)) return realCtx.slots.register(options, component);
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

    return {
      name: 'dsh-workspace-relocate',
      inject: ['slots'],
      apply(ctx) {
        ownModule.apply(ctx);
        for (const entry of vendors) {
          try {
            const mod = entry.load(require);
            if (mod && typeof mod.apply === 'function') mod.apply(makeCaptureCtx(vendorCtx(ctx), views[entry.id === 'dsh-workspace-migrate' ? 'migrate' : 'chatsync']));
          } catch (error) {
            // 上游 UI 失败不应拖垮本插件，但要把原因留在页面上
            window.__WREL_VENDOR_ERRORS__ = window.__WREL_VENDOR_ERRORS__ || {};
            window.__WREL_VENDOR_ERRORS__[entry.id] = (error && (error.stack || error.message)) || String(error);
            if (typeof console !== 'undefined') console.error('[dsh-workspace-relocate] 合入的 ' + entry.id + ' 未能挂载', error);
          }
        }
      },
    };
  },
});
`;

writeFileSync(join(root, 'client.js'), out, 'utf8');
console.log('client.js 已生成:', out.length, '字节');
