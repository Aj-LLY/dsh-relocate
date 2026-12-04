// 由 scripts/build-client.mjs 生成；请修改 client.src.js 或 lib/migrate、lib/chatsync 后重新构建。
// 组成：本插件 UI + 合入的 dsh-workspace-migrate（lij0000-arch）与 dsh-chatsync（dpskk2）浏览器端。
window.__ModuleLoader__.load({
  id: 'dsh-workspace-relocate',
  factory(require) {
    const ownModule = (function () {

    const React = require('react');
    const { useState, useEffect, useCallback, useMemo } = React;
    const h = React.createElement;

    const API = '/workspace-relocate/api';
    let nav = null;

    async function call(path, options) {
      const response = await fetch(API + path, options);
      let payload = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (!response.ok || !payload || payload.ok === false) {
        throw new Error((payload && payload.error) || ('请求失败：' + response.status));
      }
      return payload.data;
    }
    const getStatus = () => call('/status');
    const checkUpdate = () => call('/update-check');
    const postJson = (path, body) => call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const planRelocate = (body) => postJson('/plan', body);
    const applyRelocate = (body) => postJson('/apply', body);
    const verifyHome = (home) => postJson('/verify', { home });
    const listBackups = (home) => call('/backups' + (home ? '?home=' + encodeURIComponent(home) : ''));
    const getRoots = (home) => call('/roots' + (home ? '?home=' + encodeURIComponent(home) : ''));
    const browse = (dir) => call('/browse' + (dir ? '?path=' + encodeURIComponent(dir) : ''));
    const runUpdate = () => postJson('/update', { confirm: true });
    async function fetchJson(url, options) {
      const response = await fetch(url, options);
      let payload = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (!response.ok || !payload || payload.ok === false) {
        throw new Error((payload && payload.error) || ('请求失败：' + response.status));
      }
      return payload;
    }
    const syncGet = (path) => fetchJson('/dsh-sync/api' + path);
    const syncPost = (path, body) => fetchJson('/dsh-sync/api' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}),
    });

    const getCapabilities = () => call('/capabilities');
    const installCapability = (id) => postJson('/capabilities/install', { id, confirm: true });
    const rollback = (body) => postJson('/rollback', body);

    const CONTENT_LABEL = {
      'copy-source': ['源端复制', 'ok'],
      'copy-source-newer': ['源端更新', 'ok'],
      'keep-target-newer': ['目标端更新', 'warn'],
      'same-events': ['两边一致', 'ok'],
      'prefer-source-on-conflict': ['冲突·以源为准', 'warn'],
      'conflict-keep-target': ['冲突·保留目标', 'bad'],
    };
    function contentBadge(content) {
      const known = CONTENT_LABEL[content];
      if (known) return h('span', { className: 'wrel-badge', 'data-tone': known[1] }, known[0]);
      return h('span', { className: 'wrel-badge', 'data-tone': 'warn' }, '待复制');
    }
    function shortId(id) { return String(id || '').replace(/^session-/, '').slice(0, 8); }
    function formatSize(bytes) {
      if (!bytes) return '0 B';
      if (bytes < 1024) return bytes + ' B';
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
      return (bytes / 1024 / 1024).toFixed(1) + ' MB';
    }
    function formatTime(iso) {
      if (!iso) return '';
      try { return new Date(iso).toLocaleString(); } catch { return iso; }
    }

    const CSS = `
.wrel-wrap{max-width:940px;margin:0 auto;padding:28px 24px 56px;color:var(--dsw-alias-text-1,#1f2329);font-size:14px;line-height:1.6}
.wrel-page{width:100%;height:100%;max-height:100%;overflow-y:auto;overflow-x:hidden;box-sizing:border-box;scrollbar-gutter:stable}
.wrel-head h1{font-size:22px;margin:0 0 6px;font-weight:600}
.wrel-head p{margin:0;color:var(--dsw-alias-text-2,#5c6670);font-size:13px}
.wrel-steps{display:flex;gap:10px;margin:22px 0 18px}
.wrel-step{flex:1;display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:10px;border:1px solid var(--dsw-alias-border-1,#e3e7ec);background:var(--dsw-alias-bg-2,#f6f8fa);color:var(--dsw-alias-text-2,#5c6670);font-size:13px}
.wrel-step[data-active="true"]{background:#4d6bfe;border-color:#4d6bfe;color:#fff;font-weight:600}
.wrel-step[data-done="true"]{border-color:#8bb2ff;color:#2f56d8}
.wrel-card{border:1px solid var(--dsw-alias-border-1,#e3e7ec);border-radius:12px;padding:20px 22px;margin-bottom:16px;background:var(--dsw-alias-bg-1,#fff)}
.wrel-card h2{font-size:15px;margin:0 0 4px;font-weight:600}
.wrel-hint{margin:0 0 16px;color:var(--dsw-alias-text-2,#5c6670);font-size:13px}
.wrel-field{margin-bottom:14px}
.wrel-field label{display:block;font-size:13px;margin-bottom:5px;color:var(--dsw-alias-text-2,#5c6670)}
.wrel-field input{width:100%;box-sizing:border-box;padding:9px 11px;border-radius:8px;border:1px solid var(--dsw-alias-border-1,#d9dee5);background:var(--dsw-alias-bg-1,#fff);color:inherit;font-size:13px;font-family:inherit}
.wrel-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.wrel-btn{border:1px solid var(--dsw-alias-border-1,#d9dee5);background:var(--dsw-alias-bg-1,#fff);color:inherit;padding:8px 16px;border-radius:8px;font-size:13px;cursor:pointer;font-family:inherit}
.wrel-btn:hover:not(:disabled){border-color:#4d6bfe;color:#2f56d8}
.wrel-btn[data-primary="true"]{background:#4d6bfe;border-color:#4d6bfe;color:#fff}
.wrel-btn[data-primary="true"]:hover:not(:disabled){background:#3f5be0;color:#fff}
.wrel-btn[data-danger="true"]{border-color:#e5484d;color:#e5484d}
.wrel-btn[data-small="true"]{padding:4px 10px;font-size:12px}
.wrel-btn:disabled{opacity:.5;cursor:not-allowed}
.wrel-table{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 12px}
.wrel-table th,.wrel-table td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-1,#eef1f4);vertical-align:top}
.wrel-table th{font-weight:600;color:var(--dsw-alias-text-2,#5c6670);font-size:12px}
.wrel-mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;word-break:break-all}
.wrel-badge{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;background:var(--dsw-alias-bg-2,#f0f3f7);color:var(--dsw-alias-text-2,#5c6670)}
.wrel-badge[data-tone="ok"]{background:#e7f8ee;color:#1f7a44}
.wrel-badge[data-tone="warn"]{background:#fff6e5;color:#9a6200}
.wrel-badge[data-tone="bad"]{background:#fdecec;color:#c02a2f}
.wrel-error{border:1px solid #e5484d;background:#fdecec;color:#a11b20;padding:10px 14px;border-radius:8px;margin-bottom:14px;font-size:13px;white-space:pre-wrap}
.wrel-ok{border:1px solid #2f9e63;background:#e9f8f0;color:#1f7a44;padding:10px 14px;border-radius:8px;margin-bottom:14px;font-size:13px}
.wrel-update{border:1px solid #d9b45a;background:#fffaec;color:#7a5600;padding:10px 14px;border-radius:8px;margin-bottom:14px;font-size:13px;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.wrel-check{display:flex;align-items:flex-start;gap:8px;font-size:13px;margin:10px 0 16px}
.wrel-check input{margin-top:3px}
.wrel-summary{display:flex;gap:18px;flex-wrap:wrap;margin:8px 0 14px;font-size:13px}
.wrel-summary b{font-size:16px}
.wrel-list{list-style:none;margin:0;padding:0}
.wrel-list li{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--dsw-alias-border-1,#eef1f4);font-size:13px}
.wrel-muted{color:var(--dsw-alias-text-2,#5c6670);font-size:12px}
.wrel-sessions{margin:4px 0 12px 8px;padding:10px 12px;border:1px dashed var(--dsw-alias-border-1,#e3e7ec);border-radius:8px;background:var(--dsw-alias-bg-2,#fafbfc)}
.wrel-sessions table{margin:0}
.wrel-sessions th,.wrel-sessions td{padding:5px 8px;font-size:12px}
.wrel-homes{margin:6px 0 2px;display:flex;flex-direction:column;gap:6px}
.wrel-home{font-size:12px;color:var(--dsw-alias-text-2,#5c6670);border:1px solid var(--dsw-alias-border-1,#eef1f4);border-radius:8px;padding:7px 10px;line-height:1.5}
.wrel-home b{color:var(--dsw-alias-text-1,#1f2329);font-size:13px}
.wrel-select{width:100%;box-sizing:border-box;padding:9px 11px;border-radius:8px;border:1px solid var(--dsw-alias-border-1,#d9dee5);background:var(--dsw-alias-bg-1,#fff);color:inherit;font-size:13px;font-family:inherit}
.wrel-select:focus{outline:2px solid #4d6bfe33;border-color:#4d6bfe}
.wrel-scroll{max-height:52vh;overflow-y:auto;overflow-x:hidden;border:1px solid var(--dsw-alias-border-1,#e3e7ec);border-radius:10px;padding:2px 10px;margin:6px 0 14px}
.wrel-scroll table{margin:4px 0}
.wrel-tabs{display:flex;gap:8px;margin:20px 0 16px;border-bottom:1px solid var(--dsw-alias-border-1,#e3e7ec);padding-bottom:0}
.wrel-tab{border:0;background:transparent;color:var(--dsw-alias-text-2,#5c6670);font-size:14px;padding:8px 4px 10px;margin-right:18px;cursor:pointer;border-bottom:2px solid transparent;font-family:inherit}
.wrel-tab[data-active="true"]{color:#4d6bfe;border-bottom-color:#4d6bfe;font-weight:600}
.wrel-cap{display:flex;flex-direction:column;gap:10px}
.wrel-cap-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.wrel-cap-head b{font-size:15px}
.wrel-vendor{margin-top:14px;border-top:1px dashed var(--dsw-alias-border-1,#e3e7ec);padding-top:12px}
.wrel-cap-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.wrel-picker{border:1px solid var(--dsw-alias-border-1,#d3d9e2);border-radius:10px;padding:10px 12px;margin:8px 0 4px;background:var(--dsw-alias-bg-2,#fafbfc)}
.wrel-picker-list{max-height:220px;overflow-y:auto;margin-top:8px;display:flex;flex-direction:column;gap:2px}
.wrel-dir{text-align:left;border:0;background:transparent;padding:6px 8px;border-radius:6px;font-size:13px;cursor:pointer;color:inherit;font-family:inherit}
.wrel-dir:hover{background:var(--dsw-alias-bg-3,#eef1f6);color:#2f56d8}
.wrel-nav-icon{display:inline-flex;align-items:center;justify-content:center;width:100%;height:100%;cursor:pointer}
`;

    function norm(p) { return String(p || '').replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase(); }

    function HomePicker(props) {
      const homes = props.homes || [];
      const selectedKnown = homes.some((home) => norm(home.path) === norm(props.value));
      return h('div', { className: 'wrel-field' },
        h('label', null, props.label),
        props.manual
          ? h('input', {
            value: props.value || '',
            placeholder: 'C:\\Users\\<你>\\.dsh',
            spellCheck: false,
            onChange: (event) => props.onChange(event.target.value),
          })
          : h('select', {
            className: 'wrel-select',
            value: selectedKnown ? props.value : '',
            onChange: (event) => {
              if (event.target.value === '__manual__') props.onManual();
              else props.onChange(event.target.value);
            },
          },
            h('option', { value: '' }, '请选择…'),
            homes.map((home) => h('option', { key: home.path, value: home.path },
              (home.app || 'DSH 数据目录') + ' — ' + home.path + (home.hasStore ? '' : '（无工作区登记）'))),
            h('option', { value: '__manual__' }, '手动输入路径…')),
        props.manual
          ? h('div', { className: 'wrel-row', style: { marginTop: 6 } },
            h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: props.onSelect }, '改回下拉选择'))
          : null);
    }

    function HomeList(props) {
      const homes = props.homes || [];
      if (!homes.length) return null;
      return h('div', { className: 'wrel-homes' }, homes.map((home) => h('div', { key: home.path, className: 'wrel-home' },
        h('b', null, home.app || 'DSH 数据目录'),
        home.appVersion ? '（v' + home.appVersion + '）' : '',
        ' · ',
        h('span', { className: 'wrel-mono' }, home.path),
        h('br'),
        home.hasStore
          ? (home.workspaceCount + ' 个工作区 / ' + home.sessionCount + ' 个会话' + (home.lastUsedAt ? ' · 最后使用 ' + formatTime(home.lastUsedAt) : ''))
          : '没有工作区登记（storages/workspace.json）')));
    }

    function RootField(props) {
      const value = props.value || '';
      const inList = (props.roots || []).some((root) => norm(root.path) === norm(value));
      return h('div', { className: 'wrel-field' },
        h('label', null, '目标根目录（复制出来的工作区放在这里）'),
        props.manual
          ? h('div', { className: 'wrel-row' },
            h('input', {
              value,
              spellCheck: false,
              style: { flex: '1 1 320px' },
              placeholder: 'C:\\Users\\<你>\\Documents\\deepseek-harness',
              onChange: (event) => props.onChange(event.target.value),
            }),
            h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: props.onBrowse }, '浏览…'),
            h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: props.onSelect }, '改回推荐'))
          : h('select', {
            className: 'wrel-select',
            value: inList ? value : '',
            onChange: (event) => {
              if (event.target.value === '__manual__') props.onManual();
              else props.onChange(event.target.value);
            },
          },
            h('option', { value: '' }, '请选择目录…'),
            (props.roots || []).map((root) => h('option', { key: root.path, value: root.path }, root.label + ' — ' + root.path)),
            h('option', { value: '__manual__' }, '手动选择目录…')),
        h('div', { className: 'wrel-muted', style: { marginTop: 4 } },
          '推荐值来自目标端软件的默认工作区目录；也可以手动输入或用「浏览…」选择。'));
    }

    function Tabs(props) {
      const items = [
        { id: 'local', label: '本地迁移' },
        { id: 'export', label: '跨机搬家' },
        { id: 'sync', label: '持续同步' },
      ];
      return h('div', { className: 'wrel-tabs' }, items.map((item) => h('button', {
        key: item.id,
        className: 'wrel-tab',
        type: 'button',
        'data-active': props.tab === item.id,
        onClick: () => props.onChange(item.id),
      }, item.label)));
    }

    // 持续同步的配置界面：只用 config / startup / run 三个稳定接口。
    function SyncConfig() {
      const [form, setForm] = useState(null);
      const [startup, setStartup] = useState(null);
      const [busy, setBusy] = useState('');
      const [message, setMessage] = useState(null);

      const load = useCallback(async () => {
        try {
          const data = await syncGet('/config');
          const cfg = data.config || {};
          setForm({
            remote: cfg.remote || '',
            branch: cfg.branch || 'main',
            enabled: cfg.enabled !== false,
            intervalSeconds: cfg.intervalSeconds || 300,
            workspaceSync: cfg.workspaceSync !== false,
            autoPullOnStart: cfg.autoPullOnStart !== false,
            autoPushOnExit: cfg.autoPushOnExit !== false,
          });
          setMessage(null);
          const startupData = await syncGet('/startup').catch(() => null);
          setStartup(startupData && startupData.startup ? startupData.startup : null);
        } catch (error) {
          setMessage({ ok: false, text: '读取同步配置失败：' + error.message });
        }
      }, []);

      useEffect(() => { load(); }, []);

      if (!form) return h('p', { className: 'wrel-muted' }, message ? message.text : '正在读取同步配置…');
      const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

      async function save() {
        setBusy('save');
        try {
          await syncPost('/config', form);
          setMessage({ ok: true, text: '配置已保存。' });
          await load();
        } catch (error) { setMessage({ ok: false, text: '保存失败：' + error.message }); }
        finally { setBusy(''); }
      }
      async function runNow() {
        setBusy('run');
        try {
          const result = await syncPost('/run', {});
          setMessage({ ok: true, text: (result && result.message) || '已开始同步。' });
        } catch (error) { setMessage({ ok: false, text: '同步失败：' + error.message }); }
        finally { setBusy(''); }
      }

      return h('div', null,
        h('div', { className: 'wrel-summary' },
          h('span', null, '模式 ', h('b', null, form.enabled ? '自动' : '手动')),
          h('span', null, '远端 ', h('span', { className: 'wrel-mono' }, form.remote || '（未配置）')),
          startup ? h('span', null, '启动同步 ', h('b', null, startup.phase || '未知')) : null),
        h(Field, { label: '私有仓库地址（例如 git@github.com:you/dsh-sync.git）', value: form.remote, onChange: (value) => set('remote', value) }),
        h(Field, { label: '分支', value: form.branch, onChange: (value) => set('branch', value) }),
        h(Field, { label: '自动同步间隔（秒）', value: String(form.intervalSeconds), onChange: (value) => set('intervalSeconds', Number(value) || 300) }),
        h('div', { className: 'wrel-row', style: { marginBottom: 12 } },
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: form.enabled, onChange: (event) => set('enabled', event.target.checked) }),
            h('span', null, '自动同步')),
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: form.workspaceSync, onChange: (event) => set('workspaceSync', event.target.checked) }),
            h('span', null, '同步工作区文件')),
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: form.autoPullOnStart, onChange: (event) => set('autoPullOnStart', event.target.checked) }),
            h('span', null, '启动时拉取')),
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: form.autoPushOnExit, onChange: (event) => set('autoPushOnExit', event.target.checked) }),
            h('span', null, '退出时推送'))),
        h('div', { className: 'wrel-row' },
          h('button', { className: 'wrel-btn', type: 'button', 'data-primary': 'true', disabled: !!busy, onClick: save }, busy === 'save' ? '保存中…' : '保存配置'),
          h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy, onClick: runNow }, busy === 'run' ? '同步中…' : '立即同步'),
          h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy, onClick: load }, '重新读取')),
        message ? h('p', { className: message.ok ? 'wrel-ok' : 'wrel-error', style: { marginTop: 10 } }, message.text) : null);
    }

    // 合入面板的统一入口：上游组件被构建层拦截后收在 window.__WREL_VENDOR_VIEWS__，
    // 这里按能力 id 取出来直接渲染在本页面标签内。
    function vendorView(cap) {
      const views = (typeof window !== 'undefined' && window.__WREL_VENDOR_VIEWS__) || null;
      if (!views) return h('p', { className: 'wrel-muted' }, '合入面板尚未加载。');
      const bucket = views[cap.id === 'workspace-migrate' ? 'migrate' : 'chatsync'];
      const key = cap.id === 'workspace-migrate' ? 'migration' : 'dsh-sync-panel';
      const entry = bucket && bucket[key];
      if (!entry || !entry.component) {
        const errors = (typeof window !== 'undefined' && window.__WREL_VENDOR_ERRORS__) || {};
        const error = errors[cap.package] || errors[cap.id];
        return h('div', null,
          h('p', { className: 'wrel-muted' }, '未取到合入面板（可能被独立安装的上游接管）。'),
          error ? h('pre', { className: 'wrel-mono', style: { whiteSpace: 'pre-wrap', color: '#a11b20', maxHeight: 160, overflow: 'auto' } }, String(error).slice(0, 600)) : null);
      }
      return h(entry.component);
    }

    function CapabilityCard(props) {
      const cap = props.cap;
      if (!cap) {
        return h('div', { className: 'wrel-card' }, h('p', { className: 'wrel-muted' }, '正在读取能力状态…'));
      }
      const sourceLine = cap.id === 'workspace-migrate'
        ? '合入自 lij0000-arch/dsh-workspace-migrate（MIT）'
        : '合入自 dpskk2/dsh-chatsync（MIT）';
      return h('div', { className: 'wrel-card' },
        h('div', { className: 'wrel-cap' },
          h('div', { className: 'wrel-cap-head' },
            h('b', null, cap.title),
            h('span', { className: 'wrel-badge', 'data-tone': 'ok' }, '已内置'),
            h('span', { className: 'wrel-badge' }, cap.needs)),
          h('p', { className: 'wrel-hint', style: { margin: 0 } }, cap.summary),
          h('p', { className: 'wrel-muted', style: { margin: 0 } }, sourceLine + '，已内嵌在下方。'),
          cap.installed
            ? h('p', { className: 'wrel-muted', style: { margin: 0 } }, '另外检测到独立安装的 ' + cap.package + ' v' + cap.version + '，为避免重复，内置副本已让位。')
            : null,
          h('div', { className: 'wrel-vendor' }, vendorView(cap)),
          props.message ? h('p', { className: 'wrel-muted', style: { margin: 0 } }, props.message) : null));
    }

    function Steps(props) {
      const labels = ['1. 选择目录', '2. 预演确认', '3. 执行与校验'];
      return h('div', { className: 'wrel-steps' }, labels.map((label, index) => h('div', {
        key: label,
        className: 'wrel-step',
        'data-active': index + 1 === props.step,
        'data-done': index + 1 < props.step,
      }, label)));
    }

    function Field(props) {
      return h('div', { className: 'wrel-field' },
        h('label', null, props.label),
        h('input', {
          value: props.value || '',
          placeholder: props.placeholder || undefined,
          list: props.list || undefined,
          spellCheck: false,
          onChange: (event) => props.onChange(event.target.value),
        }));
    }

    function UpdateBanner(props) {
      const info = props.info;
      const [updating, setUpdating] = useState(false);
      const [result, setResult] = useState(null);
      if (!info) return null;
      async function doUpdate() {
        if (!window.confirm('更新会替换插件包（不需要卸载），完成后需要重启 DSH 才生效。继续？')) return;
        setUpdating(true); setResult(null);
        try {
          const data = await runUpdate();
          setResult({ ok: true, text: '已更新到 v' + (data.installed || '?') + '，请重启 DSH 使新版本生效。' });
          props.onCheck?.();
        } catch (e) {
          setResult({ ok: false, text: '更新失败：' + e.message });
        } finally { setUpdating(false); }
      }
      if (info.hasUpdate || result) {
        return h('div', { className: 'wrel-update' },
          h('span', null,
            result ? result.text
              : '发现新版本 v' + info.latest + '（当前 v' + info.installed + '）。更新会替换插件包，宿主只在启动时加载插件，所以更新后需要重启 DSH。'),
          h('div', { className: 'wrel-row' },
            info.hasUpdate ? h('button', {
              className: 'wrel-btn', type: 'button', 'data-small': 'true', 'data-primary': 'true',
              disabled: updating, onClick: doUpdate,
            }, updating ? '更新中…' : '立即更新') : null,
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-small': 'true',
              onClick: () => { try { navigator.clipboard.writeText(info.updateCommand); } catch { /* ignore */ } },
            }, '复制更新命令'),
            h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: props.onCheck, disabled: props.checking }, props.checking ? '检查中…' : '重新检查')));
      }
      return h('div', { className: 'wrel-muted' },
        '当前版本 v' + info.installed + (info.error ? '（检查更新失败：' + info.error + '）' : '，已是最新。'),
        h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', style: { marginLeft: 8 }, onClick: props.onCheck, disabled: props.checking }, props.checking ? '检查中…' : '检查更新'));
    }

    function SessionPicker(props) {
      const workspace = props.workspace;
      const chosen = props.chosen || {};
      const selectable = workspace.sessions.filter((session) => !session.action);
      const chosenCount = selectable.filter((session) => chosen[session.sessionId] !== false).length;
      const head = h('thead', null, h('tr', null,
        h('th', null, ''),
        h('th', null, '会话'),
        h('th', null, '大小'),
        h('th', null, '最后更新'),
        h('th', null, '内容')));
      const rows = workspace.sessions.map((session) => {
        if (session.action) {
          return h('tr', { key: session.sessionId },
            h('td', null, h('input', { type: 'checkbox', disabled: true })),
            h('td', { className: 'wrel-mono' }, shortId(session.sessionId)),
            h('td', { colSpan: 3 }, h('span', { className: 'wrel-badge', 'data-tone': 'bad' }, session.action === 'missing-in-source' ? '源端缺文件' : '读取异常')));
        }
        return h('tr', { key: session.sessionId },
          h('td', null, h('input', {
            type: 'checkbox',
            checked: chosen[session.sessionId] !== false,
            onChange: () => props.onToggle(session.sessionId),
          })),
          h('td', { className: 'wrel-mono' }, shortId(session.sessionId)),
          h('td', null, formatSize(session.sizeBytes)),
          h('td', null, formatTime(session.updatedAt)),
          h('td', null, contentBadge(session.content)));
      });
      const body = h('tbody', null, rows);
      return h('div', { className: 'wrel-sessions' },
        h('div', { className: 'wrel-row', style: { marginBottom: 6 } },
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => props.onAll(true) }, '全选'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => props.onAll(false) }, '全不选'),
          h('span', { className: 'wrel-muted' }, '已选 ' + chosenCount + ' / ' + selectable.length + ' 个会话')),
        h('table', null, head, body));
    }

    function Page() {
      const [step, setStep] = useState(1);
      const [status, setStatus] = useState(null);
      const [from, setFrom] = useState('');
      const [to, setTo] = useState('');
      const [targetRoot, setTargetRoot] = useState('');
      const [plan, setPlan] = useState(null);
      const [excluded, setExcluded] = useState([]);
      const [selection, setSelection] = useState({});
      const [openWorkspaces, setOpenWorkspaces] = useState([]);
      const [confirmed, setConfirmed] = useState(false);
      const [closedClients, setClosedClients] = useState(false);
      const [result, setResult] = useState(null);
      const [verified, setVerified] = useState(null);
      const [backups, setBackups] = useState([]);
      const [busy, setBusy] = useState('');
      const [error, setError] = useState(null);
      const [updateInfo, setUpdateInfo] = useState(null);
      const [checkingUpdate, setCheckingUpdate] = useState(false);
      const [fromManual, setFromManual] = useState(false);
      const [toManual, setToManual] = useState(false);
      const [targetManual, setTargetManual] = useState(false);
      const [roots, setRoots] = useState([]);
      const [pickerOpen, setPickerOpen] = useState(false);
      const [pickerData, setPickerData] = useState(null);
      const [tab, setTab] = useState('local');
      const [caps, setCaps] = useState([]);
      const [capBusy, setCapBusy] = useState('');
      const [capMsg, setCapMsg] = useState(null);

      const loadUpdate = useCallback(async () => {
        setCheckingUpdate(true);
        try { setUpdateInfo(await checkUpdate()); }
        catch (e) { setUpdateInfo({ installed: '?', hasUpdate: false, error: e.message }); }
        finally { setCheckingUpdate(false); }
      }, []);

      const refreshStatus = useCallback(async () => {
        const info = await getStatus();
        setStatus(info);
        setBackups(info.backups || []);
        setFrom((current) => current || ((info.homes.find((home) => home.hasStore && home.label !== 'current (DSH_HOME)') || info.homes.find((home) => home.hasStore) || {}).path || ''));
        setTo((current) => current || info.currentHome || '');
        return info;
      }, []);

      useEffect(() => {
        refreshStatus().catch((e) => setError(e.message));
        getCapabilities().then((data) => setCaps(data.capabilities || [])).catch(() => { /* 旧宿主没有该接口 */ });
      }, []);

      useEffect(() => {
        if (!to) return undefined;
        let alive = true;
        const fallback = [{ kind: 'fallback', path: 'C:\\DSH-workspace', label: '默认目标目录' }];
        getRoots(to).then((data) => {
          if (!alive) return;
          const list = (data.roots && data.roots.length) ? data.roots : fallback;
          setRoots(list);
          setTargetRoot((current) => current || ((list[0] && list[0].path) || ''));
        }).catch(() => {
          if (!alive) return;
          setRoots(fallback);
          setTargetRoot((current) => current || fallback[0].path);
        });
        return () => { alive = false; };
      }, [to]);

      const selectedWorkspaces = useMemo(() => (plan ? plan.workspaces.filter((w) => !excluded.includes(w.title)) : []), [plan, excluded]);
      const selectedSessionIds = useMemo(() => {
        const ids = [];
        for (const workspace of selectedWorkspaces) {
          const chosen = selection[workspace.title] || {};
          for (const session of workspace.sessions) {
            if (session.action) continue;
            if (chosen[session.sessionId] !== false) ids.push(session.sessionId);
          }
        }
        return ids;
      }, [selectedWorkspaces, selection]);

      function initSelection(data) {
        const next = {};
        for (const workspace of data.workspaces) {
          next[workspace.title] = Object.fromEntries(workspace.sessions.filter((s) => !s.action).map((s) => [s.sessionId, true]));
        }
        setSelection(next);
        setOpenWorkspaces(data.workspaces.map((w) => w.title));
      }
      function toggleSession(title, id) {
        setSelection((current) => {
          const existing = current[title] || {};
          return { ...current, [title]: { ...existing, [id]: existing[id] === false } };
        });
      }
      function setAllSessions(title, value) {
        setSelection((current) => {
          const workspace = plan.workspaces.find((w) => w.title === title);
          const list = workspace ? workspace.sessions.filter((s) => !s.action) : [];
          return { ...current, [title]: Object.fromEntries(list.map((s) => [s.sessionId, value])) };
        });
      }

      async function doInstallCap(cap) {
        if (!window.confirm('安装 ' + cap.package + '？安装完成后需要重启 DSH 生效。')) return;
        setCapBusy(cap.id); setCapMsg(null);
        try {
          const result = await installCapability(cap.id);
          setCapMsg('已安装 ' + cap.package + (result.version ? ' v' + result.version : '') + '，请重启 DSH 生效。');
          const data = await getCapabilities();
          setCaps(data.capabilities || []);
        } catch (e) {
          setCapMsg('安装失败：' + e.message);
        } finally { setCapBusy(''); }
      }
      function openCap(cap) {
        if (cap.panelKey && nav && typeof nav.selectPanel === 'function') {
          try { nav.selectPanel(cap.panelKey); return; } catch { /* 继续尝试设置页 */ }
        }
        if (nav && typeof nav.openSettings === 'function') {
          try { nav.openSettings(); return; } catch { /* 忽略 */ }
        }
        setCapMsg('请手动打开：' + cap.entryHint);
      }

      async function openPicker(path) {
        setPickerOpen(true);
        try { setPickerData(await browse(path || '')); }
        catch (e) { setError(e.message); }
      }
      function chooseDir() {
        if (pickerData && pickerData.path) { setTargetRoot(pickerData.path); setTargetManual(true); }
        setPickerOpen(false);
      }

      async function runPlan() {
        setError(null); setBusy('plan');
        try {
          const data = await planRelocate({ from, to, targetRoot });
          setPlan(data);
          setExcluded([]);
          setConfirmed(false);
          initSelection(data);
          setStep(2);
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      async function runApply() {
        setError(null); setBusy('apply');
        try {
          const data = await applyRelocate({
            from,
            to,
            targetRoot,
            titles: selectedWorkspaces.map((w) => w.title),
            sessionIds: selectedSessionIds,
            confirm: true,
          });
          setResult(data);
          setStep(3);
          const info = await getStatus().catch(() => null);
          if (info) { setStatus(info); setBackups(info.backups || []); }
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      async function runVerify(home) {
        setError(null); setBusy('verify');
        try { setVerified(await verifyHome(home || to)); }
        catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      async function runRollback(id) {
        if (!window.confirm('回退会恢复注册表、把会话目录搬回并按备份还原文件。确定继续？')) return;
        setError(null); setBusy('rollback');
        try {
          const data = await rollback({ home: to, backupId: id, confirm: true });
          setResult(null); setVerified(null);
          const info = await getStatus().catch(() => null);
          if (info) { setStatus(info); setBackups(info.backups || []); }
          window.alert('回退完成：搬回目录 ' + data.dirsMovedBack + '，还原文件 ' + data.filesRestored + '，问题数 ' + (data.verify && data.verify.problems));
          setStep(1);
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      const homeOptions = (status && status.homes ? status.homes : []).map((home) => home.path);
      const planRows = [];
      if (plan) {
        for (const workspace of plan.workspaces) {
          const checked = !excluded.includes(workspace.title);
          const chosen = selection[workspace.title] || {};
          const chosenCount = workspace.sessions.filter((s) => !s.action && chosen[s.sessionId] !== false).length;
          const open = openWorkspaces.includes(workspace.title);
          planRows.push(h('tr', { key: workspace.title + '-row' },
            h('td', null, h('input', {
              type: 'checkbox',
              checked,
              onChange: (event) => setExcluded((current) => event.target.checked
                ? current.filter((title) => title !== workspace.title)
                : [...current, workspace.title]),
            })),
            h('td', null, workspace.title),
            h('td', { className: 'wrel-mono' }, workspace.targetPath),
            h('td', null, chosenCount + ' / ' + workspace.sessions.length),
            h('td', null, workspace.targetDirExists
              ? h('span', { className: 'wrel-badge', 'data-tone': 'warn' }, '将复用副本')
              : h('span', { className: 'wrel-badge', 'data-tone': 'ok' }, '复制目录')),
            h('td', null, h('button', {
              className: 'wrel-btn',
              type: 'button',
              'data-small': 'true',
              onClick: () => setOpenWorkspaces((current) => current.includes(workspace.title)
                ? current.filter((title) => title !== workspace.title)
                : [...current, workspace.title]),
            }, open ? '收起会话' : '选择会话'))));
          if (open) {
            planRows.push(h('tr', { key: workspace.title + '-sessions' },
              h('td', { colSpan: 6 }, h(SessionPicker, {
                workspace,
                chosen,
                onToggle: (id) => toggleSession(workspace.title, id),
                onAll: (value) => setAllSessions(workspace.title, value),
              }))));
          }
        }
      }

      const stepBar = h(Steps, { step });
      const banner = h(UpdateBanner, { info: updateInfo, onCheck: loadUpdate, checking: checkingUpdate });
      const errorBox = error ? h('div', { className: 'wrel-error' }, error) : null;

      const stepOne = h('div', { className: 'wrel-card' },
        h('h2', null, '选择源与目标'),
        h('p', { className: 'wrel-hint' }, '按「软件 + 数据目录」选择，避免两个长得很像的路径混淆。目标根目录用来放复制出来的工作区文件。'),
        h(HomePicker, {
          label: '源 home（要从这里迁出）',
          value: from,
          homes: status && status.homes ? status.homes : [],
          manual: fromManual,
          onChange: setFrom,
          onManual: () => setFromManual(true),
          onSelect: () => setFromManual(false),
        }),
        h(HomePicker, {
          label: '目标 home（迁移到这里）',
          value: to,
          homes: status && status.homes ? status.homes : [],
          manual: toManual,
          onChange: setTo,
          onManual: () => setToManual(true),
          onSelect: () => setToManual(false),
        }),
        h(RootField, {
          value: targetRoot,
          roots,
          manual: targetManual,
          onChange: setTargetRoot,
          onManual: () => setTargetManual(true),
          onSelect: () => setTargetManual(false),
          onBrowse: () => openPicker(targetRoot || ''),
        }),
        pickerOpen ? h('div', { className: 'wrel-picker' },
          h('div', { className: 'wrel-row' },
            h('b', null, '选择目录'),
            h('span', { className: 'wrel-mono' }, (pickerData && pickerData.path) || '此电脑'),
            pickerData && pickerData.parent
              ? h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => openPicker(pickerData.parent) }, '上一级')
              : null,
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-small': 'true', 'data-primary': 'true',
              disabled: !(pickerData && pickerData.path), onClick: chooseDir,
            }, '选此目录'),
            h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => setPickerOpen(false) }, '取消')),
          h('div', { className: 'wrel-picker-list' },
            (pickerData && pickerData.entries ? pickerData.entries : []).map((entry) => h('button', {
              key: entry.path,
              className: 'wrel-dir',
              type: 'button',
              onClick: () => openPicker(entry.path),
            }, entry.name))),
          pickerData && pickerData.truncated ? h('div', { className: 'wrel-muted' }, '仅显示前 300 项') : null) : null,
        h(HomeList, { homes: status && status.homes ? status.homes : [] }),
        h('div', { className: 'wrel-row', style: { marginTop: 12 } },
          h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy, onClick: () => refreshStatus().catch((e) => setError(e.message)) }, '重新检测'),
          h('button', {
            className: 'wrel-btn', type: 'button', 'data-primary': 'true', disabled: !!busy || !from || !to || !targetRoot,
            onClick: runPlan,
          }, busy === 'plan' ? '预演中…' : '预演下一步')),
        status ? h('div', { className: 'wrel-muted', style: { marginTop: 12 } },
          '当前运行：' + ((status.runtime && status.runtime.app) || '未知') + '；检测到 ' + status.homes.filter((home) => home.hasStore).length + ' 个数据目录') : null);

      const stepTwo = plan ? h('div', { className: 'wrel-card' },
        h('h2', null, '预演与选择'),
        h('p', { className: 'wrel-hint' }, '按工作区或单个会话勾选要迁移的内容；取消勾选的不会被复制、登记或改写。'),
        h('div', { className: 'wrel-summary' },
          h('span', null, '工作区 ', h('b', null, selectedWorkspaces.length), ' / ' + plan.workspaces.length),
          h('span', null, '会话 ', h('b', null, selectedSessionIds.length)),
          h('span', null, '目标根目录 ', h('span', { className: 'wrel-mono' }, plan.targetRoot))),
        h('div', { className: 'wrel-scroll' },
          h('table', { className: 'wrel-table' },
            h('thead', null, h('tr', null,
              h('th', null, ''),
              h('th', null, '工作区'),
              h('th', null, '目标路径'),
              h('th', null, '会话'),
              h('th', null, '状态'),
              h('th', null, ''))),
            h('tbody', null, planRows))),
        h('label', { className: 'wrel-check' },
          h('input', { type: 'checkbox', checked: closedClients, onChange: (e) => setClosedClients(e.target.checked) }),
          h('span', null, '我已关闭其它 DSH 客户端（避免它们覆盖目标 home 的注册表）')),
        h('label', { className: 'wrel-check' },
          h('input', { type: 'checkbox', checked: confirmed, onChange: (e) => setConfirmed(e.target.checked) }),
          h('span', null, '我理解：会在目标 home 写入工作区登记、会话目录与备份')),
        h('div', { className: 'wrel-row' },
          h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy, onClick: () => setStep(1) }, '上一步'),
          h('button', {
            className: 'wrel-btn', type: 'button', 'data-primary': 'true',
            disabled: !!busy || !confirmed || !closedClients || selectedWorkspaces.length === 0 || selectedSessionIds.length === 0,
            onClick: runApply,
          }, busy === 'apply' ? '迁移中…' : ('迁移 ' + selectedSessionIds.length + ' 个会话')))) : null;

      const stepThree = h('div', { className: 'wrel-card' },
        h('h2', null, '执行结果'),
        result ? h('div', null,
          verified ? h('div', { className: verified.problems === 0 ? 'wrel-ok' : 'wrel-error' },
            'DSH 归属校验：' + verified.totalSessions + ' 个会话，问题 ' + verified.problems + ' 个' + (verified.problems === 0 ? ' ✓' : ' ✗')) : null,
          h('div', { className: 'wrel-summary' },
            h('span', null, '工作区 ', h('b', null, result.workspaces.length)),
            h('span', null, '会话复制 ', h('b', null, result.sessions.copied)),
            h('span', null, '搬目录 ', h('b', null, result.sessions.moved)),
            h('span', null, '改 cwd ', h('b', null, result.sessions.rewritten)),
            h('span', null, '冲突 ', h('b', null, result.sessions.conflicts)),
            h('span', null, '失败 ', h('b', null, result.sessions.failed))),
          h('p', { className: 'wrel-muted' }, '备份：' + result.backupDir),
          h('p', { className: 'wrel-hint' }, '迁移已写入目标 home。请重启 DSH，让目标端重新加载工作区路径后再打开这些会话。'),
          h('div', { className: 'wrel-row' },
            h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy, onClick: () => runVerify(to) }, busy === 'verify' ? '校验中…' : '重新校验'),
            h('button', { className: 'wrel-btn', type: 'button', onClick: () => { setStep(1); setPlan(null); setResult(null); } }, '再做一次')))
          : h('p', { className: 'wrel-muted' }, '尚未执行迁移。'),
        backups.length ? h('div', { style: { marginTop: 18 } },
          h('h2', null, '可回退的备份'),
          h('ul', { className: 'wrel-list' }, backups.map((backup) => h('li', { key: backup.id },
            h('span', { className: 'wrel-mono' }, backup.id + (backup.from ? '  ←  ' + backup.from : '')),
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-danger': 'true', disabled: !!busy,
              onClick: () => runRollback(backup.id),
            }, busy === 'rollback' ? '回退中…' : '回退'))))) : null);

      const activeCap = tab === 'export'
        ? caps.find((cap) => cap.id === 'workspace-migrate')
        : (tab === 'sync' ? caps.find((cap) => cap.id === 'chatsync') : null);

      return h('div', { className: 'wrel-page' },
        h('style', null, CSS),
        h('div', { className: 'wrel-wrap' },
          h('div', { className: 'wrel-head' },
            h('h1', null, '工作区迁移'),
            h('p', null, '一个入口做三类迁移：本机换路径、跨机一次性搬家、跨机持续同步。')),
          banner,
          h(Tabs, { tab, onChange: setTab }),
          errorBox,
          tab === 'local' ? h('div', null,
            h('p', { className: 'wrel-hint' }, '若已启用 ChatSync 持续同步，请先在「持续同步」页暂停自动同步，避免迁移与同步同时改写注册表。'),
            stepBar,
            step === 1 ? stepOne : null,
            step === 2 ? stepTwo : null,
            step === 3 ? stepThree : null) : null,
          h('p', { className: 'wrel-muted', style: { marginTop: 18 } },
            '本插件合入了两个上游插件的代码（均为 MIT）：dsh-workspace-migrate（作者 lij0000-arch）与 dsh-chatsync（作者 dpskk2）。鸣谢与链接见 README。'),
          tab === 'sync' ? h('div', { className: 'wrel-card' },
            h('h2', null, '跨机持续同步'),
            h('p', { className: 'wrel-hint' }, '会话、附件、设置与项目文件通过你自己的私有 Git 仓库在两台电脑之间双向同步；配置保存在本机，不需要打开其它页面。'),
            h(SyncConfig)) : null,
          tab === 'export' ? h(CapabilityCard, {
            cap: activeCap,
            busy: Boolean(activeCap && capBusy === activeCap.id),
            message: capMsg,
            onInstall: doInstallCap,
            onOpen: openCap,
          }) : null));
    }

    function SettingsSection(props) {
      const [state, setState] = useState(null);
      const [updateInfo, setUpdateInfo] = useState(null);
      useEffect(() => {
        getStatus().then(setState).catch(() => setState(null));
        checkUpdate().then(setUpdateInfo).catch(() => setUpdateInfo(null));
      }, []);
      const needUpdate = updateInfo && updateInfo.hasUpdate;
      return h('div', { className: 'wrel-wrap', style: { padding: 0, maxWidth: 'none' } },
        h('style', null, CSS),
        h('div', { className: 'wrel-card', style: { marginBottom: 0 } },
          h('h2', null, '工作区迁移'),
          h('p', { className: 'wrel-hint' },
            state ? ('检测到 ' + state.homes.filter((home) => home.hasStore).length + ' 个数据目录，当前 home：' + (state.currentHome || '未知') + '。')
              : '正在读取 DSH 数据目录…'),
          needUpdate ? h('p', { className: 'wrel-hint' }, '发现新版本 v' + updateInfo.latest + '（当前 v' + updateInfo.installed + '），更新后需重启 DSH。') : null,
          h('div', { className: 'wrel-row' },
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-primary': 'true',
              onClick: () => { if (nav) nav.selectPanel('workspace-relocate'); else props?.close?.(); },
            }, '打开迁移页面'),
            needUpdate ? h('button', {
              className: 'wrel-btn', type: 'button',
              onClick: () => { try { navigator.clipboard.writeText(updateInfo.updateCommand); } catch { /* ignore */ } },
            }, '复制更新命令') : null,
            state && state.backups && state.backups.length
              ? h('span', { className: 'wrel-badge' }, '有 ' + state.backups.length + ' 个可回退备份') : null)));
    }

    function NavIcon(props) {
      return h('span', { className: 'wrel-nav-icon', onClick: () => { if (nav) nav.selectPanel('workspace-relocate'); } },
        h('svg', {
          viewBox: '0 0 24 24', width: props && props.size ? props.size : 16, height: props && props.size ? props.size : 16,
          fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
          'aria-hidden': true,
        },
          h('path', { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }),
          h('path', { d: 'M9 13h7m0 0-3-3m3 3-3 3' })));
    }

    function apply(ctx) {
      if (typeof ctx.inject === 'function') {
        ctx.inject(['layout'], (guarded) => {
          nav = guarded.layout;
          guarded.effect(() => () => { if (nav === guarded.layout) nav = null; });
        });
      }
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
        { name: 'sidebar.panellist', id: 'workspace-relocate', order: 470, label: '工作区迁移' },
        NavIcon,
      ));
      ctx.slots.inject('main', () => ctx.slots.register(
        { name: 'main', key: 'workspace-relocate', id: 'workspace-relocate-panel' },
        Page,
      ));
      ctx.slots.inject('settings.section', () => ctx.slots.register(
        { name: 'settings.section', id: 'workspace-relocate-settings', order: 240, title: '工作区迁移' },
        SettingsSection,
      ));
    }

    return {
      name: 'dsh-workspace-relocate',
      inject: ['slots'],
      apply,
    };
    })();

    // ---- vendor: dsh-workspace-migrate (MIT, lij0000-arch/dsh-workspace-migrate) ----
    function vendorMigrate(require) {

    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback } = React

    const NS = 'dsh-migrate'
    const API = '/api/dsh-migrate'

    const ZH = {
      title: '迁移到另一台电脑',
      subtitle: '把工作区、项目成果和对话内容打包带走，在新电脑上还原。导出在旧电脑做，导入在新电脑做。',
      tabExport: '导出（旧电脑）',
      tabPaths: '会话路径',
      pathsHint: '就地修改本机会话的工作目录：把会话头、日志目录与投影缓存一起改到新路径。这是本机功能，不涉及跨电脑迁移。',
      pathsSearch: '按标题或路径筛选',
      pathsRefresh: '刷新',
      pathsRepair: '修复归属',
      pathsFixToolHint: '若重启后侧栏仍看不到会话：完全退出 DSH，然后双击 {path}（把会话补登记到工作区），再打开 DSH。',
      pathsRepairOffline: '没有可在线补挂的会话。请完全退出 DSH 后双击 storages 下的 dsh-migrate-fix-workspace.bat，再打开 DSH。',
      pathsRepaired: '已把 {n} 个会话重新挂回工作区（重启 DSH 后侧栏才会刷新）',
      pathsLoading: '加载中…',
      pathsEmpty: '没有匹配的会话',
      pathsUntitled: '（无标题）',
      pathsLive: '当前会话',
      pathsNoCwd: '（未记录工作目录）',
      pathsGroupCount: '{n} 个会话',
      pathsCollapseHint: '点击展开 / 折叠该工作区',
      pathsMoveFiles: '同时把项目文件复制到新路径',
      pathsMoveFilesHint: '会把这个目录下的文件复制到新路径（不删除原目录）。',
      pathsFilesCopied: '（复制 {n} 个文件）',
      pathsMoveAll: '整体更换',
      pathsWorkspaceHint: '将把这个目录下的 {n} 个会话一起换到新路径',
      pathsNewPath: '新的工作目录',
      pathsBrowse: '浏览…',
      pathsRewrite: '同时改写对话里提到的旧路径',
      pathsRewriteHint: '会改写历史消息与工具调用里的旧路径字符串，续聊时模型才能找到新位置的文件。',
      pathsApply: '应用修改',
      pathsApplying: '处理中…',
      pathsDone: '已修改：{from} → {to}',
      pathsRewritten: '（改写 {n} 处路径）',
      pathsRestart: '请完全退出 DSH 后重新打开，侧栏与投影才会生效。',
      pathsRestartShort: '修改后需重启 DSH 生效',
      tabImport: '导入（新电脑）',
      projects: '工作区',
      projectsHint: '选中的工作区会连同归属的会话一起打包；子会话会自动带上。',
      selectAll: '全选',
      selectNone: '清空',
      sessionCount: '个会话',
      files: '同时打包项目文件',
      filesHint: '排除 node_modules、.git 等可重建目录。',
      attachments: '同时打包图片附件',
        targetOs: '迁移目标系统',
        targetOsHint: '决定导入时如何转换对话里的路径分隔符。同系统迁移选默认即可。',
        targetSame: '同系统（{os}）',
        targetMac: 'Windows → macOS',
        targetLinux: 'Windows → Linux',
        targetWindows: 'macOS → Windows',
        targetLinuxFromMac: 'macOS → Linux',
        targetWinFromLinux: 'Linux → Windows',
        targetMacFromLinux: 'Linux → macOS',
        perProjectHint: '每个项目导出成一个 .dshmig 文件；导入时可多选，一次导入。',
        scanTitle: '目录里找到的迁移包',
        scanEmpty: '这个目录里没有 .dshmig 迁移包',
        perProjectDone: '已导出 {n} 个项目文件',
        crossOsTitle: '跨系统迁移',
        crossOsLine: '本包来自 {from}，当前系统是 {to}。导入时会把对话里的路径分隔符转成本机风格。',
        crossOsIllegal: '包内有 {n} 个文件名在 Windows 上不合法（含星号、问号、冒号、竖线等），复制会失败，需要先改名。',
        crossOsOk: '同系统迁移，路径按原样重写。',
      outDir: '导出位置',
      outDirHint: '留空则用 {path}。',
        browse: '浏览…',
        changePath: '修改路径',
        resetPath: '恢复默认',
        newPath: '新路径',
        pluginsExport: '同时记录已装插件清单',
        pluginsExportHint: '只记录插件名、版本和来源，不含插件内容；新电脑上不会自动安装。',
        linkNotExported: '本地链接插件不随包导出；迁移会话后可在对话里安装。',
        installSection: '在新电脑上安装这些插件',
        installSectionHint: '不会自动安装。勾选后点下面的按钮，会新建一个对话并填好提示词，你确认后再发送。',
        installNone: '先勾选要安装的插件',
        createInstallSession: '一键创建安装会话',
        installPromptProfile: '请装到 profile',
        installPromptIntro: '请帮我在本机安装下面这些 DSH 插件，它们来自一个迁移包的插件清单：',
        installPromptRules: '要求：\n- 逐条执行，先确认包存在、版本一致（例如 npm view <包名> version）\n- 只装我列出的这些，不要额外安装别的东西\n- 任何一条失败就停下来告诉我原因，不要跳过、不要换版本\n- 全部装完后确认插件已启用，并告诉我需要重启 DSH 才能生效\n- 本地链接（link:）插件依赖旧电脑的路径，无法迁移，不在清单里',
        disabled: '不可选',
        pluginsTitle: '插件清单（来源电脑）',
        pluginsHint: '仅作参考，不会自动安装。复制命令到新电脑执行。',
        pluginsEmpty: '这个包没有记录插件清单',
        pluginsOnlyHint: '没有勾选工作区：将只导出插件清单。',
        attachmentsCount: '个附件',
        pluginsCount: '个插件',
        undoLastTitle: '上一次导入',
        undoLastHint: '记录的是最近一次导入新建的项目与会话。撤销会移除项目登记，并把会话移入回收目录（可恢复），不动已有数据。',
        undoLastDo: '撤销上一次导入',
        undoLastConfirm: '将移除 {w} 个项目登记，并把 {s} 个会话移入回收目录 ~/.dsh/trash（可手动恢复）。项目文件夹里的文件不动。继续？',
        undoLastDone: '已撤销',
        undoLastTrash: '已移入',
        undoLastNone: '没有可撤销的导入记录',
        undoLastRefused: '部分条目被拒绝',
        undoLastBlocked: '导入后有 {n} 个会话又聊过：撤销会把它们连新内容一起移进回收站（可手动恢复）',
        undoLastConfirmUnsafe: '注意：其中 {n} 个会话在导入后又聊过，撤销会把它们连新内容一起移进 ~/.dsh/trash（可恢复）。继续？',
        sessionsDiff: '同名会话比对',
        choiceAppend: '更新（只追加）',
        choiceFork: '作为分叉',
        choiceSkip: '跳过',
        sessionsDiffMore: '还有 {n} 个未显示',
        verdictNew: '本机没有，将导入',
        verdictIdentical: '与本机一致，将跳过',
        verdictPackAhead: '包内多 {n} 条，可更新',
        verdictLocalAhead: '本机多 {n} 条，包里更旧',
        verdictDiverged: '两边都有新增（本机 {local} / 包 {pack}）',
        verdictUnreadable: '本机会话读取失败',
        pluginsProfile: 'profile',
        copyCommand: '复制命令',
        copied: '已复制',
        typeOfficial: '官方',
        typeNpm: 'npm',
        typeLink: '本地链接',
        typeGit: 'Git',
        typeTarball: '压缩包',
      startExport: '开始导出',
      exportRunning: '正在导出…',
      exportDone: '导出完成',
      largeFilesTitle: '有 {n} 个文件超过单包上限（4 GiB），没有打进迁移包',
      largeFilesHint: '把下面这些文件按同样的相对路径放到 {dir} 里，导入时会自动还原；不补也不影响其它文件。',
      largeFilesMissing: '以下 {n} 个超限文件没有找到，导入后项目里会缺这些文件',
      largeFilesRestored: '已从包外补回 {n} 个超限文件',
      exportFailed: '导出失败',
      bundlePath: '迁移包路径',
        batchTitle: '批量导入（多选）',
        batchHint: '选中多个迁移包，按默认策略一次导入：包内更新则追加，两边都有新增则分叉，其余跳过。',
        batchImport: '导入选中的 {n} 个包',
        browseFolder: '浏览…',
        scanClose: '收起',
        scanExpand: '展开',
        scanHint: '勾选一个立即读取；勾选多个后点下方按钮，一次性对比全部会话。',
        scanImported: '已导入',
        scanPartial: '部分已存在 {n}',
        hostTooOld: '宿主插件还是旧版本（缺少文件浏览接口）。请完全退出 DSH（含托盘）后重新打开，仅刷新页面不会重载宿主代码。',
        hostUnreachable: '连不上 DSH 主机（网络请求失败）。请刷新页面后重试；刚重启过 DSH 的话，重新打开这个页面。',
        reconnecting: '连接中断，正在重连…（任务仍在运行）',
        reconnectingLong: '主机暂时无响应，任务可能仍在进行。可以稍后点「刷新列表」查看结果。',
        hostVersion: '宿主接口',
      loadPreview: '读取迁移包',
      recent: '最近导出',
      preview: '迁移包内容',
      source: '来源',
      createdAt: '创建时间',
      formatVersion: '日志格式',
      sessions: '会话',
      remap: '路径映射',
      remapHint: '新电脑没有同样的盘符或目录时，填新的目标路径；目录不存在会自动创建。',
      from: '原路径',
      to: '新路径',
      importFiles: '导入项目文件',
      overwrite: '目标目录非空时仍覆盖',
      startImport: '开始导入',
      importRunning: '正在导入…',
      importDone: '导入完成',
        restartTitle: '导入完成 → 请重启 DSH',
        restartBody: '会话与工作区已经写入磁盘，但侧栏、会话列表和缓存要等 DSH 重新加载后才完全刷新。',
        restartSteps: '做法：完全退出 DSH（含托盘图标），再重新打开；只刷新页面不会重载宿主。',
      reportAppended: '追加更新',
      reportForked: '作为分叉合并',
      reportCopied: '作为副本导入（分叉不可用）',
        subagentsSkipped: '个子代理会话未导出（内部记录）',
      eventsCount: '条事件',
      importFailed: '导入失败',
      report: '结果',
      imported: '已导入会话',
      skipped: '跳过',
      flattened: '展开的 fork 会话',
      contextTrimmedNote: '会话过长，已只保留最近 {turns} 个回合（丢弃 {events} 条事件，估算 {tokens} token）；更早的历史仍在迁移包里。',
      warnings: '提醒',
      undo: '撤销这次导入',
      undoConfirm: '将删除本次导入创建的项目登记和会话文件，确定吗？',
      undone: '已撤销本次导入',
      refused: '拒绝',
      update: '增量更新已有迁移包',
        updateHint: '只复制新增或修改过的文件，未变化的会话与文件直接复用。目标可以填 .dshmig 文件，也可以填旧版文件夹包。',
      updateNow: '开始增量更新',
      reused: '复用会话',
      copied: '复制文件',
      unchanged: '未变',
      removed: '已删除',
      importRoot: '导入到（新工作路径）',
      importRootHint: '每个项目会自动建一个以项目名命名的子文件夹；下面每一行仍可单独改。',
      rewritePaths: '重写对话里提到的旧路径',
      rewritePathsHint: '工具调用与结果中的旧绝对路径会换成新路径，续聊时模型才找得到文件。',
      compatAutoNote: '旧版会话或超长会话会自动启用兼容模式：丢弃压缩与请求记账，并按上下文预算保留最近若干回合（消息与工具调用保留，更早历史仍在迁移包里）。',
      rewrittenPaths: '重写路径',
        renamedFiles: '重命名的文件',
        filesNew: '新增文件',
        filesUnchanged: '未变文件',
        filesSkippedExisting: '已存在未覆盖',
        unreadableImported: '导入后无法读取的会话',
        unreadableHint: '这些会话已写入磁盘但读不回来，通常是格式版本不一致；可用「撤销这次导入」清理。',
        brokenRemoved: '已把 {n} 个无法读取的会话移入回收站，避免左侧栏报错。',
        unattachedSessions: '未挂到工作区的会话（左栏可能不显示）',
        orphanSessions: '父会话缺失的会话',
        orphanHint: '这些会话指向的父会话既不在包里也不在本机，打开会像从中间截断。',
      ungrouped: '未归属项目的会话',
      cleaned: '已清理失效项目',
      cleanup: '清理失效项目',
      checkup: '导入前体检',
      checkupRunning: '正在检查…',
      refs: '附件引用',
      missingRefs: '缺失',
      attachmentAdvice: '建议',
      missingAttachments: '缺失附件的会话',
      noBundles: '还没有迁移包。先在旧电脑上导出。',
      loading: '加载中…',
      empty: '没有数据',
      bytes: '大小',
      close: '关闭',
    }
    const EN = {
      title: 'Migrate to another computer',
      subtitle: 'Package workspaces, project files, and conversations, then restore them on the new machine. Export on the old computer, import on the new one.',
      tabExport: 'Export (old computer)',
      tabPaths: 'Session paths',
      pathsHint: 'Change a local Session working directory in place: the header, the log directory and the projection cache all move to the new path. Local-only feature, unrelated to machine-to-machine migration.',
      pathsSearch: 'Filter by title or path',
      pathsCollapseHint: 'Click to expand or collapse this workspace',
      pathsMoveFiles: 'Also copy project files to the new path',
      pathsFixToolHint: 'If the sidebar still misses Sessions after a restart: quit DSH completely, double-click {path} to register them, then reopen DSH.',
      pathsRepairOffline: 'Nothing could be reattached live. Quit DSH, run dsh-migrate-fix-workspace.bat from the storages folder, then reopen DSH.',
      pathsMoveFilesHint: 'Copies files under this directory to the new path (the original directory is kept).',
      pathsRepair: 'Repair',
      pathsRepaired: 'Reattached {n} Sessions to their workspaces (restart DSH for the sidebar to refresh)',
      pathsFilesCopied: ' ({n} files copied)',
      pathsRefresh: 'Refresh',
      pathsLoading: 'Loading…',
      pathsEmpty: 'No matching Session',
      pathsGroupCount: '{n} Sessions',
      pathsMoveAll: 'Move all',
      pathsWorkspaceHint: 'Move all {n} Sessions under this directory to the new path',
      pathsUntitled: '(untitled)',
      pathsLive: 'current Session',
      pathsNoCwd: '(no working directory recorded)',
      pathsNewPath: 'New working directory',
      pathsBrowse: 'Browse…',
      pathsRewrite: 'Also rewrite old paths mentioned in the conversation',
      pathsRewriteHint: 'Rewrites old path strings in message history and tool calls so a resumed conversation finds files at the new location.',
      pathsApply: 'Apply',
      pathsApplying: 'Working…',
      pathsDone: 'Updated: {from} → {to}',
      pathsRewritten: ' ({n} paths rewritten)',
      pathsRestart: 'Quit DSH completely and reopen it for the sidebar and projections to pick this up.',
      pathsRestartShort: 'restart DSH to apply',
      tabImport: 'Import (new computer)',
      projects: 'Workspaces',
      projectsHint: 'Selected workspaces carry their sessions; sub-sessions are included automatically.',
      selectAll: 'All',
      selectNone: 'None',
      sessionCount: 'sessions',
      files: 'Include project files',
      filesHint: 'Skips rebuildable directories such as node_modules and .git.',
      attachments: 'Include image attachments',
        targetOs: 'Target system',
        targetOsHint: 'Decides how path separators inside conversations are converted on import. Keep the default for same-system moves.',
        targetSame: 'Same system ({os})',
        targetMac: 'Windows → macOS',
        targetLinux: 'Windows → Linux',
        targetWindows: 'macOS → Windows',
        targetLinuxFromMac: 'macOS → Linux',
        targetWinFromLinux: 'Linux → Windows',
        targetMacFromLinux: 'Linux → macOS',
        perProjectHint: 'Each project becomes one .dshmig file; import several of them at once.',
        scanTitle: 'Bundles found in this folder',
        scanEmpty: 'No .dshmig bundle in this folder',
        perProjectDone: 'Exported {n} project files',
        crossOsTitle: 'Cross-system move',
        crossOsLine: 'This bundle came from {from} and this machine is {to}; path separators inside conversations are converted on import.',
        crossOsIllegal: '{n} file names in the bundle are illegal on Windows (asterisk, question mark, colon, pipe and similar), so copying them will fail until they are renamed.',
        crossOsOk: 'Same system; paths are rewritten as they are.',
      outDir: 'Export location',
      outDirHint: 'Empty uses {path}.',
        browse: 'Browse…',
        changePath: 'Change path',
        resetPath: 'Reset',
        newPath: 'New path',
        pluginsExport: 'Include the installed-plugin list',
        pluginsExportHint: 'Names, versions and sources only — no plugin content, and nothing is installed on the new machine.',
        linkNotExported: 'Local-link plugins are not exported; install them from a conversation after migrating.',
        installSection: 'Install these plugins on this machine',
        installSectionHint: 'Nothing is installed automatically. Pick what you need, press the button, and a new conversation opens with the prompt filled in — you still send it.',
        installNone: 'Select at least one plugin first',
        createInstallSession: 'Create install conversation',
        installPromptProfile: 'Install into profile',
        installPromptIntro: 'Please install these DSH plugins on this machine. They come from a migration bundle plugin list:',
        installPromptRules: 'Rules:\n- Work through them one at a time and verify each package exists at the exact version first (for example npm view <name> version)\n- Install only the packages listed here, nothing else\n- Stop and tell me the reason if any of them fails; do not skip and do not substitute versions\n- When everything is installed, confirm the plugins are enabled and tell me DSH has to restart\n- Local-link (link:) plugins point at paths on the old machine and cannot be migrated, so they are not listed',
        disabled: 'unavailable',
        pluginsTitle: 'Plugins on the source machine',
        pluginsHint: 'Reference only — nothing is installed. Copy the command on the new machine.',
        pluginsEmpty: 'This bundle has no plugin list',
        pluginsOnlyHint: 'No workspace selected: the bundle will contain only the plugin list.',
        attachmentsCount: 'attachments',
        pluginsCount: 'plugins',
        undoLastTitle: 'Last import',
        undoLastHint: 'Records the Workspaces and Sessions the most recent import created. Undo drops the Workspace registrations and moves the Sessions into a trash folder you can restore from.',
        undoLastDo: 'Undo last import',
        undoLastConfirm: 'This deletes {w} Workspace registrations and {s} Sessions created by that import. Files inside the project folders stay untouched. Continue?',
        undoLastDone: 'Undone',
        undoLastTrash: 'moved to',
        undoLastNone: 'Nothing to undo',
        undoLastRefused: 'some entries were refused',
        undoLastBlocked: '{n} imported Session(s) gained new messages: undo moves them, new content included, into the trash (recoverable)',
        undoLastConfirmUnsafe: 'Note: {n} Session(s) gained new messages after the import. Undo moves them, new content included, into ~/.dsh/trash (recoverable). Continue?',
        sessionsDiff: 'Same-name sessions',
        choiceAppend: 'update (append only)',
        choiceFork: 'merge as fork',
        choiceSkip: 'skip',
        sessionsDiffMore: '{n} more not shown',
        verdictNew: 'new here, will import',
        verdictIdentical: 'same as local, will skip',
        verdictPackAhead: 'bundle has {n} more, can update',
        verdictLocalAhead: 'local has {n} more, bundle is older',
        verdictDiverged: 'both changed (local {local} / bundle {pack})',
        verdictUnreadable: 'local session unreadable',
        pluginsProfile: 'profile',
        copyCommand: 'Copy command',
        copied: 'Copied',
        typeOfficial: 'official',
        typeNpm: 'npm',
        typeLink: 'local link',
        typeGit: 'git',
        typeTarball: 'tarball',
      startExport: 'Start export',
      exportRunning: 'Exporting…',
      exportDone: 'Export finished',
      largeFilesTitle: '{n} file(s) exceed the single-bundle limit (4 GiB) and were left out',
      largeFilesHint: 'Put them under {dir} with the same relative paths; import restores them automatically. Leaving them out only affects those files.',
      largeFilesMissing: '{n} oversized file(s) were not found - the project will be missing them',
      largeFilesRestored: 'Restored {n} oversized file(s) from outside the bundle',
      exportFailed: 'Export failed',
      bundlePath: 'Bundle path',
        batchTitle: 'Batch import (multi-select)',
        batchHint: 'Pick several bundles and import them in one go: bundle-ahead appends, both-grew forks, anything else is skipped.',
        batchImport: 'Import the {n} selected bundles',
        browseFolder: 'Browse…',
        scanClose: 'Hide',
        scanExpand: 'Show',
        scanHint: 'Tick one to load it at once; tick several and press the button to compare every Session together.',
        scanImported: 'imported',
        scanPartial: 'partly present {n}',
        hostTooOld: 'The running host plugin is outdated (no file-browser route). Quit DSH completely (including the tray) and reopen it; refreshing the page does not reload host code.',
      hostUnreachable: 'Cannot reach the DSH host (network request failed). Refresh the page and retry; if DSH was just restarted, reopen this page.',
      reconnecting: 'Connection lost, reconnecting… (the task is still running)',
      reconnectingLong: 'The host is not responding right now; the task may still be running. Check again with Refresh list later.',
        hostVersion: 'host interface',
      loadPreview: 'Read bundle',
      recent: 'Recent exports',
      preview: 'Bundle contents',
      source: 'Source',
      createdAt: 'Created',
      formatVersion: 'Log format',
      sessions: 'Sessions',
      remap: 'Path mapping',
      remapHint: 'When the new machine lacks the same drive or folder, enter the target path; missing folders are created.',
      from: 'From',
      to: 'To',
      importFiles: 'Import project files',
      overwrite: 'Overwrite when the target folder is not empty',
      startImport: 'Start import',
      importRunning: 'Importing…',
      importDone: 'Import finished',
        restartTitle: 'Import finished → restart DSH',
        restartBody: 'Sessions and workspaces are on disk, but the sidebar and caches only reload fully on the next start.',
        restartSteps: 'Quit DSH completely (including the tray icon) and open it again; refreshing the page does not reload the host.',
      reportAppended: 'Updated in place',
      reportForked: 'Merged as forks',
      reportCopied: 'Imported as copies (fork unavailable)',
        subagentsSkipped: 'subagent transcripts skipped',
      eventsCount: 'events',
      importFailed: 'Import failed',
      report: 'Result',
      imported: 'Sessions imported',
      skipped: 'Skipped',
      flattened: 'Flattened forks',
      contextTrimmedNote: 'Session too long: kept only the last {turns} turns ({events} events dropped, ~{tokens} tokens). Earlier history stays in the bundle.',
      warnings: 'Notes',
      undo: 'Undo this import',
      undoConfirm: 'This deletes the workspace registrations and session files created by this import. Continue?',
      undone: 'Import undone',
      refused: 'refused',
      update: 'Update an existing bundle',
      updateHint: 'Copies only added or changed files and reuses unchanged sessions, so repeated syncs stay cheap.',
      updateNow: 'Start incremental update',
      reused: 'sessions reused',
      copied: 'files copied',
      unchanged: 'unchanged',
      removed: 'removed',
      importRoot: 'Import into (new path)',
      importRootHint: 'Each project gets a subfolder named after it; every row below can still be edited.',
      rewritePaths: 'Rewrite old paths mentioned in conversations',
      rewritePathsHint: 'Absolute paths inside tool calls and results are replaced with the new ones, so a resumed conversation finds its files.',
      compatAutoNote: 'Older or oversized Sessions enable compatibility mode automatically: compaction and request bookkeeping are dropped, and only the most recent turns that fit the context budget are kept (messages and tool calls stay; earlier history remains in the bundle).',
      rewrittenPaths: 'paths rewritten',
        renamedFiles: 'files renamed',
        filesNew: 'files added',
        filesUnchanged: 'files unchanged',
        filesSkippedExisting: 'existing files skipped',
        unreadableImported: 'Sessions that cannot be read back',
        unreadableHint: 'Written to disk but unreadable, usually a format-version mismatch; use undo to clean up.',
        brokenRemoved: 'Moved {n} unreadable Session(s) to the trash so the sidebar stays usable.',
        unattachedSessions: 'Sessions not attached to a workspace',
        orphanSessions: 'Sessions with a missing parent',
        orphanHint: 'Their parent is neither in the bundle nor on this machine, so they open mid-conversation.',
      ungrouped: 'sessions not attached to a project',
      cleaned: 'stale projects removed',
      cleanup: 'Clean up stale projects',
      checkup: 'Pre-flight check',
      checkupRunning: 'Checking…',
      refs: 'attachment refs',
      missingRefs: 'missing',
      attachmentAdvice: 'Advice',
      missingAttachments: 'sessions with missing attachments',
      noBundles: 'No bundle yet. Export on the old computer first.',
      loading: 'Loading…',
      empty: 'Nothing here',
      bytes: 'Size',
      close: 'Close',
    }

    const C = {
      page: { padding: '26px 30px 48px', maxWidth: 860, display: 'flex', flexDirection: 'column', gap: 18 },
      h1: { margin: 0, fontSize: 19, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      sub: { margin: '6px 0 0', fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' },
      tabs: { display: 'flex', gap: 6, borderBottom: '1px solid var(--dsw-alias-border-l1)' },
      tab: {
        appearance: 'none', border: 'none', background: 'transparent', cursor: 'pointer',
        padding: '9px 12px', fontSize: 13, fontWeight: 500, color: 'var(--dsw-alias-label-secondary)',
        borderBottom: 'none', marginBottom: -1, boxShadow: 'inset 0 -2px 0 0 transparent',
      },
      tabActive: { color: 'var(--dsw-alias-label-primary)', boxShadow: 'inset 0 -2px 0 0 var(--dsw-alias-brand-primary)' },
      card: {
        border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-1)',
        borderRadius: 10, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 12,
      },
      cardHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
      cardTitle: { fontSize: 13, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      hint: { fontSize: 12, lineHeight: 1.55, color: 'var(--dsw-alias-label-secondary)' },
      row: {
        display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0',
        borderTop: '1px solid var(--dsw-alias-border-l1)',
      },
      rowText: { display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flex: 1 },
      rowTitle: { fontSize: 13, color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis' },
      mono: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: 11.5, color: 'var(--dsw-alias-label-secondary)',
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      },
      badge: {
        fontSize: 11, padding: '1px 7px', borderRadius: 999,
        border: '1px solid var(--dsw-alias-border-l1)', color: 'var(--dsw-alias-label-secondary)',
        whiteSpace: 'nowrap',
      },
      input: {
        width: '100%', boxSizing: 'border-box', padding: '7px 9px', fontSize: 12.5,
        color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-base)',
        border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 8, outline: 'none',
      },
      button: {
        appearance: 'none', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 8,
        background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)',
        padding: '7px 13px', fontSize: 12.5, cursor: 'pointer',
      },
      primary: {
        appearance: 'none',
        border: '1px solid var(--dsw-alias-brand-primary)',
        borderRadius: 8,
        background: 'color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, var(--dsw-alias-bg-base))',
        color: 'var(--dsw-alias-brand-primary)',
        padding: '8px 16px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
      },
      primaryOff: { opacity: 0.5, cursor: 'default' },
      linkButton: {
        appearance: 'none', border: 'none', background: 'none', padding: '2px 4px',
        color: 'var(--dsw-alias-label-secondary)', fontSize: 12, cursor: 'pointer', textDecoration: 'underline',
      },
      label: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--dsw-alias-label-primary)', cursor: 'pointer' },
      bar: { height: 4, borderRadius: 999, background: 'var(--dsw-alias-bg-layer-2)', overflow: 'hidden' },
      barFill: { height: '100%', background: 'var(--dsw-alias-brand-primary)', transition: 'width .25s ease' },
      warn: { fontSize: 12, lineHeight: 1.55, color: 'var(--dsw-alias-state-warn-primary)' },
      error: { fontSize: 12, lineHeight: 1.55, color: 'var(--dsw-alias-state-error-primary)' },
      ok: { fontSize: 12, lineHeight: 1.55, color: 'var(--dsw-alias-state-success-primary)' },
      kv: { display: 'flex', gap: 8, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' },
      kvKey: { minWidth: 72, color: 'var(--dsw-alias-label-secondary)' },
      kvVal: { color: 'var(--dsw-alias-label-primary)', wordBreak: 'break-all' },
    }

    function fmtBytes(n) {
      if (!n || n < 0) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB', 'TB']
      let value = n
      let unit = 0
      while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit += 1
      }
      return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
    }

    function fmtTime(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return String(value)
      const pad = (n) => String(n).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    /** Platform-flavoured default migrations directory, for hints only. */
    function migrationsLabel(inventory) {
      const dir = inventory && inventory.migrationsDir ? String(inventory.migrationsDir) : ''
      const posix = dir.length > 0 ? dir.includes('/') && !dir.includes('\\') : false
      return posix ? '~/.dsh/migrations' : '%USERPROFILE%\\.dsh\\migrations'
    }

    /** Mirror the host's per-project target rule for previews. */
    function joinTarget(root, title, sep) {
      const cleaned = String(title || 'workspace')
        .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[. ]+$/g, '')
        .slice(0, 80)
      const base = root.replace(/[\\/]+$/, '')
      return `${base}${sep}${cleaned.length > 0 ? cleaned : 'workspace'}`
    }

    async function request(path, options) {
      const response = await fetch(API + path, options)
      let payload = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
      if (!response.ok) throw new Error((payload && payload.error) || `HTTP ${response.status}`)
      return payload
    }

    const api = {
      get: (path) => request(path, { headers: { accept: 'application/json' } }),
      post: (path, body) =>
        request(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body || {}),
        }),
    }

    // 会话路径是独立功能：自己的接口前缀，和迁移的 api 互不依赖
    const API_PATHS = '/api/dsh-session-path'

    async function pathsRequest(path, options) {
      const response = await fetch(API_PATHS + path, options)
      let payload = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
      if (!response.ok) throw new Error((payload && payload.error) || `HTTP ${response.status}`)
      return payload
    }

    const pathsApi = {
      get: (path) => pathsRequest(path, { headers: { accept: 'application/json' } }),
      post: (path, body) =>
        pathsRequest(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body || {}),
        }),
    }

    function Checkbox(props) {
      return h('input', {
        type: 'checkbox',
        checked: Boolean(props.checked),
        disabled: Boolean(props.disabled),
        onChange: (event) => props.onChange(event.target.checked),
        style: { marginTop: 2, accentColor: 'var(--dsw-alias-brand-primary)' },
      })
    }

    function Kv(props) {
      return h(
        'div',
        { style: C.kv },
        h('span', { style: C.kvKey }, props.label),
        h('span', { style: C.kvVal }, props.value),
      )
    }

    function Progress(props) {
      const task = props.task
      if (!task) return null
      const total = Number(task.total) || 0
      const done = Number(task.done) || 0
      const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : task.phase === 'done' ? 100 : 8
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 7 } },
        h('div', { style: C.bar }, h('div', { style: { ...C.barFill, width: `${percent}%` } })),
        h(
          'div',
          { style: task.phase === 'failed' ? C.error : C.hint },
          task.phase === 'failed' ? task.error || task.message : task.message || '',
        ),
      )
    }

    function TaskResult(props) {
      const { t, task, kind } = props
      if (!task || task.phase !== 'done' || !task.result) return null
      const result = task.result
      if (kind === 'export') {
        return h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 5 } },
          h('div', { style: C.ok }, `${t('exportDone')} · ${result.sessions} ${t('sessions')} · ${fmtBytes(result.bytes)}${result.attachments > 0 ? ` · ${result.attachments} ${t('attachmentsCount')}` : ''}${result.plugins > 0 ? ` · ${result.plugins} ${t('pluginsCount')}` : ''}`),
          result.subagents > 0 ? h('div', { style: C.hint }, `${result.subagents} ${t('subagentsSkipped')}`) : null,
          result.files && result.files.length > 0
            ? h(
                'div',
                { style: C.hint },
                `${t('perProjectDone').replace('{n}', String(result.files.length))}`,
                ...result.files.slice(0, 5).map((file) => h('div', { key: file, title: file }, `· ${file}`)),
              )
            : null,
          result.mode === 'update'
            ? h(
                'div',
                { style: C.hint },
                `${t('reused')} ${result.sessionsReused} · ${t('copied')} ${result.filesCopied} (${fmtBytes(result.bytesCopied)}) · ${t('unchanged')} ${result.filesUnchanged} · ${t('removed')} ${result.filesRemoved}`,
              )
            : null,
          h('div', { style: C.mono, title: result.path }, result.path),
          (result.warnings || []).length > 0
            ? h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
                ...result.warnings.map((text, index) => h('div', { key: index, style: C.warn }, `• ${text}`)),
              )
            : null,
          (result.largeFiles || []).length > 0
            ? h(
                'div',
                { style: { ...C.card, display: 'flex', flexDirection: 'column', gap: 6 } },
                h('div', { style: C.warn }, t('largeFilesTitle').replace('{n}', String(result.largeFiles.length))),
                h(
                  'div',
                  { style: C.hint },
                  t('largeFilesHint').replace('{dir}', (result.largeFilesDirs && result.largeFilesDirs.length ? result.largeFilesDirs : [result.largeFilesDir]).filter(Boolean).join('、')),
                ),
                ...result.largeFiles.slice(0, 30).map((entry, index) =>
                  h(
                    'div',
                    { key: index, style: C.mono, title: entry.relative },
                    `· ${entry.kind === 'attachment' ? 'attachments/' : `files/${entry.folder}/`}${entry.relative}  (${fmtBytes(entry.size)})`,
                  ),
                ),
              )
            : null,
        )
      }
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
        h('div', { style: C.ok }, `${t('importDone')} · ${t('imported')} ${result.sessionsImported} · ${t('skipped')} ${result.sessionsSkipped.length}`),
        (result.sessionsImported + (result.sessionsAppended || []).length + (result.sessionsForked || []).length + (result.workspaces || []).length) > 0
          ? h(
              'div',
              {
                style: {
                  ...C.card,
                  borderColor: 'var(--dsw-alias-state-warn-primary)',
                  borderWidth: 2,
                  background: 'var(--dsw-alias-bg-layer-2)',
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                },
              },
              h(
                'div',
                { style: { fontWeight: 700, color: 'var(--dsw-alias-state-warn-primary)' } },
                t('restartTitle'),
              ),
              h('div', { style: C.hint }, t('restartBody')),
              h('div', { style: C.hint }, t('restartSteps')),
            )
          : null,
        (result.sessionsAppended || []).length > 0
          ? h(
              'div',
              { style: C.ok },
              `${t('reportAppended')}: ${result.sessionsAppended.length}（+${result.sessionsAppended.reduce((sum, item) => sum + (item.added || 0), 0)} ${t('eventsCount')}）`,
            )
          : null,
        (result.sessionsForked || []).length > 0
          ? h('div', { style: C.ok }, `${t('reportForked')}: ${result.sessionsForked.length}`)
          : null,
        (result.sessionsCopied || []).length > 0
          ? h('div', { style: C.warn }, `${t('reportCopied')}: ${result.sessionsCopied.length}`)
          : null,
        result.subagentSkipped > 0
          ? h('div', { style: C.hint }, `· ${result.subagentSkipped} ${t('subagentsSkipped')}`)
          : null,
        result.flattened > 0 ? h('div', { style: C.hint }, `${t('flattened')}: ${result.flattened}`) : null,
        result.contextTrimmed > 0
          ? h('div', { style: C.warn }, t('contextTrimmedNote').replace('{turns}', String(result.contextTrimmedTurns ?? '?')).replace('{events}', String(result.contextTrimmedEvents ?? 0)).replace('{tokens}', String(result.contextEstimatedTokens ?? 0)))
          : null,
        result.rewritten > 0 ? h('div', { style: C.hint }, `${t('rewrittenPaths')}: ${result.rewritten}`) : null,
        result.renamedFiles > 0 ? h('div', { style: C.hint }, `${t('renamedFiles')}: ${result.renamedFiles}`) : null,
        (result.filesNew || 0) + (result.filesUnchanged || 0) + (result.filesSkippedExisting || 0) > 0
          ? h('div', { style: C.hint }, `${t('filesNew')}: ${result.filesNew || 0} · ${t('filesUnchanged')}: ${result.filesUnchanged || 0} · ${t('filesSkippedExisting')}: ${result.filesSkippedExisting || 0}`)
          : null,
        (result.unattached || []).length > 0 ? h('div', { style: C.warn }, `${t('unattachedSessions')}: ${result.unattached.length}`) : null,
        result.missingAttachments > 0
          ? h('div', { style: C.warn }, `${t('missingAttachments')}: ${result.missingAttachments}`)
          : null,
        result.largeFilesRestored > 0
          ? h('div', { style: C.ok }, t('largeFilesRestored').replace('{n}', String(result.largeFilesRestored)))
          : null,
        (result.largeFilesMissing || []).length > 0
          ? h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
              h('div', { style: C.warn }, t('largeFilesMissing').replace('{n}', String(result.largeFilesMissing.length))),
              ...result.largeFilesMissing.slice(0, 20).map((entry, index) =>
                h(
                  'div',
                  { key: index, style: C.mono, title: entry.expected || '' },
                  `· ${entry.kind === 'attachment' ? 'attachments/' : `files/${entry.folder}/`}${entry.relative}  →  ${entry.expected || ''}`,
                ),
              ),
              result.largeFilesDir ? h('div', { style: C.hint }, `补文件目录：${result.largeFilesDir}`) : null,
            )
          : null,
        result.ungrouped > 0 ? h('div', { style: C.warn }, `${t('ungrouped')}: ${result.ungrouped}`) : null,
        result.warnings.length > 0
          ? h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
              ...result.warnings.map((text, index) => h('div', { key: index, style: C.warn }, `• ${text}`)),
            )
          : null,
        (result.unreadable || []).length > 0
          ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 3 } },
              h('div', { style: C.error }, `${t('unreadableImported')}: ${result.unreadable.length}`),
              h('div', { style: C.hint }, t('unreadableHint')),
              ...result.unreadable.slice(0, 4).map((item, index) =>
                h('div', { key: index, style: C.error }, `• ${item.id} — ${item.reason}`),
              ),
              result.brokenRemoved > 0 ? h('div', { style: C.warn }, t('brokenRemoved').replace('{n}', String(result.brokenRemoved))) : null,
            )
          : null,
        (result.orphans || []).length > 0
          ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 3 } },
              h('div', { style: C.warn }, `${t('orphanSessions')}: ${result.orphans.length}`),
              h('div', { style: C.hint }, t('orphanHint')),
              ...result.orphans.slice(0, 4).map((item, index) =>
                h('div', { key: index, style: C.hint }, `• ${item.id} → ${item.parent}`),
              ),
            )
          : null,
        result.sessionsSkipped.length > 0
          ? h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 180, overflowY: 'auto' } },
              ...result.sessionsSkipped.map((item, index) =>
                h('div', { key: index, style: C.hint }, `• ${item.id} — ${item.reason}`),
              ),
            )
          : null,
      )
    }

    function usePolling(t) {
      const [taskId, setTaskId] = useState(null)
      const [task, setTask] = useState(null)
      const [error, setError] = useState(null)

      useEffect(() => {
        if (!taskId) return undefined
        let stopped = false
        let timer = null
        // A long import can stall the host for seconds (big files, disk flush).
        // One dropped poll is not a failed import: retry quietly and only give up
        // after several consecutive network errors.
        let misses = 0
        const tick = async () => {
          try {
            const value = await api.get(`/task?id=${encodeURIComponent(taskId)}`)
            if (stopped) return
            misses = 0
            if (value && value.error) {
              setError(value.error)
              setTask({ phase: 'failed', error: value.error, message: value.error, done: 0, total: 0 })
              return
            }
            setTask(value)
            if (value.phase === 'running') timer = setTimeout(tick, 450)
          } catch (cause) {
            if (stopped) return
            const message = cause instanceof Error ? cause.message : String(cause)
            const offline = /Failed to fetch|NetworkError|Load failed|Network request failed/i.test(message)
            if (!offline) {
              setError(message)
              setTask({ phase: 'failed', error: message, message, done: 0, total: 0 })
              return
            }
            // A dropped poll is not a failed import: the task keeps running on the
            // host. Keep retrying and say so, instead of reporting failure for a
            // task that later turns out to be fine.
            misses += 1
            const waited = Math.min(5000, 600 * misses)
            setTask((previous) => ({
              ...(previous || {}),
              phase: 'running',
              transient: true,
              message: misses <= 12 ? t('reconnecting') : t('reconnectingLong'),
            }))
            timer = setTimeout(tick, waited)
          }
        }
        timer = setTimeout(tick, 250)
        return () => {
          stopped = true
          if (timer) clearTimeout(timer)
        }
      }, [taskId])

      const run = useCallback(async (kind, body) => {
        setError(null)
        setTask({ phase: 'running', message: t(kind === 'export' ? 'exportRunning' : 'importRunning'), done: 0, total: 0 })
        const isOffline = (cause) => {
          const raw = cause instanceof Error ? cause.message : String(cause)
          return /Failed to fetch|NetworkError|Load failed|Network request failed/i.test(raw)
        }
        try {
          let started = null
          try {
            started = await api.post(`/${kind}`, body)
          } catch (cause) {
            // A host that is busy (large bundle, GC pause) or just restarted can
            // drop the first connection; one quiet retry covers it without asking
            // the user to click again.
            if (!isOffline(cause)) throw cause
            await new Promise((resolve) => setTimeout(resolve, 1500))
            started = await api.post(`/${kind}`, body)
          }
          setTaskId(started.taskId)
        } catch (cause) {
          const raw = cause instanceof Error ? cause.message : String(cause)
          // Browser-level fetch failures carry no useful detail. Say what to do
          // instead of leaving a bare "Failed to fetch" under the button.
          const message = isOffline(cause)
            ? t('hostUnreachable')
            : raw.includes('未知接口') || raw.includes('404')
              ? t('hostTooOld')
              : raw
          setError(message)
          setTask({ phase: 'failed', error: message, message, done: 0, total: 0 })
        }
      }, [t])

      return { task, error, run }
    }

    function ExportPane(props) {
      const { t, inventory, reload, pick, canPick } = props
      const [selected, setSelected] = useState(null)
      const [includeFiles, setIncludeFiles] = useState(true)
      const [includeAttachments, setIncludeAttachments] = useState(true)
      const [includePlugins, setIncludePlugins] = useState(false)
      const [pluginSelected, setPluginSelected] = useState(null)
      const [targetOs, setTargetOs] = useState('same')

      const [outDir, setOutDir] = useState('')
      const [updateTarget, setUpdateTarget] = useState('')
      const [updateScan, setUpdateScan] = useState(null)
      const [updatePicked, setUpdatePicked] = useState(new Set())
      const [updateError, setUpdateError] = useState(null)
      const [cleanupNote, setCleanupNote] = useState(null)
      const { task, run } = usePolling(t)
      /** Folder browse for the update target: real paths only, never an upload. */
      const browseUpdateTarget = async () => {
        setUpdateError(null)
        try {
          const dir = await pick()
          if (!dir) return
          // A legacy folder bundle is used as-is; otherwise list the .dshmig files
          // inside the chosen folder so the update hits the real file on disk.
          const info = await api.get(`/bundle-info?path=${encodeURIComponent(dir)}`).catch(() => null)
          if (info && !info.error) {
            setUpdateTarget(dir)
            setUpdateScan(null)
            return
          }
          const result = await api.get(`/scan?dir=${encodeURIComponent(dir)}`)
          const found = (result && result.bundles) || []
          setUpdateScan({ dir, bundles: found })
          if (found.length === 1) setUpdateTarget(found[0].path)
        } catch (error) {
          setUpdateError(error instanceof Error ? error.message : String(error))
        }
      }


      const hostPlatform = inventory && inventory.hostPlatform ? inventory.hostPlatform : 'win32'
      const hostLabel = hostPlatform === 'win32' ? 'Windows' : hostPlatform === 'darwin' ? 'macOS' : 'Linux'
      const targetOptions = [
        { value: 'same', label: t('targetSame').replace('{os}', hostLabel) },
        ...(hostPlatform === 'win32' ? [['darwin', t('targetMac')], ['linux', t('targetLinux')]] : []),
        ...(hostPlatform === 'darwin' ? [['win32', t('targetWindows')], ['linux', t('targetLinuxFromMac')]] : []),
        ...(hostPlatform === 'linux' ? [['win32', t('targetWinFromLinux')], ['darwin', t('targetMacFromLinux')]] : []),
      ].map((entry) => (Array.isArray(entry) ? { value: entry[0], label: entry[1] } : entry))

      const workspaces = inventory ? inventory.workspaces : []
      const bundles = inventory && inventory.bundles ? inventory.bundles : []
      const active = selected === null ? new Set(workspaces.map((workspace) => workspace.id)) : selected
      const pluginList = inventory && inventory.plugins && Array.isArray(inventory.plugins.plugins) ? inventory.plugins.plugins : []
      // Sessions/files, or just the plugin list: both are a valid export.
      const exportablePlugins = pluginList.filter(
        (plugin) => plugin.type !== 'link' && (pluginSelected === null || pluginSelected.has(plugin.name)),
      ).length
      const noWorkspaces = active.size === 0
      const canExport = active.size > 0 || (includePlugins && exportablePlugins > 0)

      useEffect(() => {
        if (task && task.phase === 'done') reload()
      }, [task])

      const toggle = (id) => {
        const next = new Set(active)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        setSelected(next)
      }

      const cleanup = async () => {
        try {
          const result = await api.post('/cleanup', {})
          const removed = (result.removed || []).filter((entry) => entry.removed).length
          setCleanupNote(`${t('cleaned')} ${removed}`)
          reload()
        } catch (error) {
          setCleanupNote(error instanceof Error ? error.message : String(error))
        }
      }

      const running = task && task.phase === 'running'

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
        h(
          'div',
          { style: C.card },
          h(
            'div',
            { style: C.cardHead },
            h('div', { style: C.cardTitle }, t('projects')),
            h(
              'div',
              { style: { display: 'flex', gap: 6 } },
              h('button', { style: C.button, onClick: () => setSelected(new Set(workspaces.map((w) => w.id))) }, t('selectAll')),
              h('button', { style: C.button, onClick: () => setSelected(new Set()) }, t('selectNone')),
              h('button', { style: C.button, onClick: cleanup }, t('cleanup')),
            ),
          ),
          h('div', { style: C.hint }, t('projectsHint')),
          cleanupNote ? h('div', { style: C.hint }, cleanupNote) : null,
          workspaces.length === 0
            ? h('div', { style: C.hint }, t('empty'))
            : h(
                'div',
                { style: { display: 'flex', flexDirection: 'column' } },
                ...workspaces.map((workspace) =>
                  h(
                    'div',
                    { key: workspace.id, style: C.row },
                    h(Checkbox, { checked: active.has(workspace.id), onChange: () => toggle(workspace.id) }),
                    h(
                      'div',
                      { style: C.rowText },
                      h('div', { style: C.rowTitle }, workspace.title),
                      h('div', { style: C.mono, title: workspace.path }, workspace.path),
                    ),
                    h('span', { style: C.badge }, `${workspace.sessionIds.length} ${t('sessionCount')}`),
                  ),
                ),
              ),
        ),
        h(
          'div',
          { style: C.card },
          h(
            'label',
            {
              style: {
                ...C.label,
                opacity: noWorkspaces ? 0.45 : 1,
                cursor: noWorkspaces ? 'default' : 'pointer',
              },
            },
            h(Checkbox, { checked: includeFiles && !noWorkspaces, disabled: noWorkspaces, onChange: setIncludeFiles }),
            t('files'),
          ),
          h('div', { style: { ...C.hint, opacity: noWorkspaces ? 0.45 : 1 } }, t('filesHint')),
          h(
            'label',
            {
              style: {
                ...C.label,
                opacity: noWorkspaces ? 0.45 : 1,
                cursor: noWorkspaces ? 'default' : 'pointer',
              },
            },
            h(Checkbox, { checked: includeAttachments && !noWorkspaces, disabled: noWorkspaces, onChange: setIncludeAttachments }),
            t('attachments'),
          ),
          h('label', { style: C.label }, h(Checkbox, { checked: includePlugins, onChange: setIncludePlugins }), t('pluginsExport')),
          h('div', { style: C.hint }, t('pluginsExportHint')),
          includePlugins && pluginList.length > 0
            ? h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 2, padding: '2px 0 6px 22px' } },
                ...pluginList.map((plugin) => {
                  // Local links point at the old machine's paths, so they cannot
                  // travel; showing them greyed out explains what is missing.
                  const locked = plugin.type === 'link'
                  const active = !locked && (pluginSelected === null || pluginSelected.has(plugin.name))
                  return h(
                    'div',
                    { key: plugin.name, style: { display: 'flex', flexDirection: 'column', gap: 1 } },
                    h(
                      'label',
                      {
                        style: {
                          ...C.label,
                          fontWeight: 400,
                          cursor: locked ? 'default' : 'pointer',
                          opacity: locked ? 0.5 : 1,
                        },
                      },
                      h(Checkbox, {
                        checked: active,
                        disabled: locked,
                        onChange: () => {
                          const next = new Set(
                            pluginSelected === null
                              ? pluginList.filter((item) => item.type !== 'link').map((item) => item.name)
                              : pluginSelected,
                          )
                          if (next.has(plugin.name)) next.delete(plugin.name)
                          else next.add(plugin.name)
                          setPluginSelected(next)
                        },
                      }),
                      h('span', { style: C.mono }, plugin.name),
                      h('span', { style: { ...C.hint, marginLeft: 6, padding: 0 } }, pluginTypeLabel(t, plugin.type)),
                      locked ? h('span', { style: { ...C.hint, marginLeft: 6, padding: 0 } }, t('disabled')) : null,
                    ),
                  )
                }),
                pluginList.some((plugin) => plugin.type === 'link')
                  ? h('div', { style: { ...C.hint, paddingLeft: 22, fontSize: 11.5 } }, t('linkNotExported'))
                  : null,
              )
            : null,
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: 5 } },
            h('div', { style: C.hint }, t('targetOs')),
            h('select', {
              style: C.input,
              value: targetOs,
              onChange: (event) => setTargetOs(event.target.value),
            }, ...targetOptions.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
            h('div', { style: C.hint }, t('targetOsHint')),
          ),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: 5 } },
            h('div', { style: C.hint }, t('outDir')),
            h('div', { style: { display: 'flex', gap: 8 } },
              h('input', {
                style: { ...C.input, flex: 1 },
                title: outDir || (inventory ? inventory.migrationsDir : ''),
                value: outDir,
                placeholder: inventory ? inventory.migrationsDir : '',
                onChange: (event) => setOutDir(event.target.value),
                spellCheck: false,
              }),
              canPick
                ? h('button', {
                    style: C.button,
                    onClick: async () => {
                      const dir = await pick()
                      if (dir) setOutDir(dir)
                    },
                  }, t('browse'))
                : null,
            ),
            h('div', { style: C.hint }, t('outDirHint').replace('{path}', migrationsLabel(inventory))),
            h('div', { style: C.hint }, t('perProjectHint')),
          ),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10 } },
            h(
              'button',
              {
                style: running || !canExport ? { ...C.primary, ...C.primaryOff } : C.primary,
                disabled: running || !canExport,
                onClick: () =>
                  run('export', {
                    workspaceIds: [...active],
                    // An empty selection is a real choice here: export the plugin
                    // list alone instead of silently falling back to everything.
                    onlyPlugins: active.size === 0,
                    includeFiles: includeFiles && active.size > 0,
                    includeAttachments: includeAttachments && active.size > 0,
                    outDir: outDir.trim() || null,
                    includePlugins,
                    pluginNames: pluginSelected === null ? null : [...pluginSelected],
                    targetPlatform: targetOs === 'same' ? undefined : targetOs,
                    packageFormat: 'perProject',
                  }),
              },
              running ? t('exportRunning') : t('startExport'),
            ),
            active.size === 0 && includePlugins && exportablePlugins > 0
              ? h('span', { style: C.hint }, t('pluginsOnlyHint'))
              : null,
        ),
          h(Progress, { task }),
          h(TaskResult, { t, task, kind: 'export' }),
        ),
        task && task.phase === 'done' && task.result
          ? h('button', { style: C.button, onClick: reload }, '刷新列表')
          : null,
        h(
          'div',
          { style: C.card },
          h(
                'div',
                {
                  style: {
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,


                  },
                },
                h('div', { style: C.cardTitle }, t('update')),
                h('div', { style: C.hint }, t('updateHint')),
                h(
                  'div',
                  { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                  h('input', {
                    style: { ...C.input, flex: 1 },
                    title: updateTarget,
                    value: updateTarget,
                    placeholder: 'D:\\path\\to\\dsh-migration-…',
                    onChange: (event) => setUpdateTarget(event.target.value),
                    spellCheck: false,
                  }),
                  canPick
                    ? h(
                        'button',
                        {
                          style: C.button,
                          onClick: browseUpdateTarget,
                        },
                        t('browse'),
                      )
                    : null,
                  h(
                    'button',
                    {
                      style: running || !updateTarget ? { ...C.button, ...C.primaryOff } : C.button,
                      disabled: running || !updateTarget,
                      onClick: () =>
                        run('export',
                          updatePicked.size > 1
                            ? { mode: 'update', bundlePaths: [...updatePicked], includeFiles, includeAttachments }
                            : { mode: 'update', bundlePath: updateTarget, includeFiles, includeAttachments }),
                    },
                    updatePicked.size > 1 ? `${t('updateNow')} (${updatePicked.size})` : t('updateNow'),
          updateError ? h('div', { style: C.error }, updateError) : null,
                  ),
          updateScan && updateScan.bundles.length > 0
            ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2, paddingTop: 4, flexBasis: '100%' } },
                h('div', { style: C.hint }, t('scanTitle')),
                ...updateScan.bundles.map((bundle) =>
                  h('label', {
                    key: bundle.path,
                    style: { display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' },
                    title: bundle.path,
                  },
                    h('input', {
                      type: 'checkbox',
                      checked: updatePicked.has(bundle.path),
                      onChange: () => {
                        const next = new Set(updatePicked)
                        if (next.has(bundle.path)) next.delete(bundle.path)
                        else next.add(bundle.path)
                        setUpdatePicked(next)
                        setUpdateTarget(next.has(bundle.path) ? bundle.path : ([...next][0] || ''))
                      },
                    }),
                    h('span', { style: { ...C.mono, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' } },
                      `${bundle.name} · ${bundle.sessions} ${t('sessions')} · ${fmtBytes(bundle.bytes || 0)}`),
                  ),
                ),
              )
            : updateScan && updateScan.bundles.length === 0
              ? h('div', { style: C.hint }, t('scanEmpty'))
              : null,
                ),
              ),
        ),
      )
    }

    /** One line per same-name Session: what a re-import would do with it. */
    function verdictView(t, entry) {
      const local = entry.localEvents
      const pack = entry.packEvents
      switch (entry.verdict) {
        case 'identical':
          return { label: t('verdictIdentical'), style: C.hint }
        case 'packAhead':
          return { label: t('verdictPackAhead').replace('{n}', String(Math.max(0, (pack || 0) - (local || 0)))), style: C.ok }
        case 'localAhead':
          return { label: t('verdictLocalAhead').replace('{n}', String(Math.max(0, (local || 0) - (pack || 0)))), style: C.hint }
        case 'diverged':
          return { label: t('verdictDiverged').replace('{local}', String(local || 0)).replace('{pack}', String(pack || 0)), style: C.error }
        case 'unreadable':
          return { label: t('verdictUnreadable'), style: C.warn }
        default:
          return { label: t('verdictNew'), style: C.hint }
      }
    }
    /** One same-name Session row with its per-row choice buttons. */
    function comparisonRow(t, entry, sessionChoices, setSessionChoices) {
      const view = verdictView(t, entry)
      const choice =
        entry.verdict === 'packAhead'
          ? sessionChoices[entry.id] || 'append'
          : entry.verdict === 'diverged'
            ? sessionChoices[entry.id] || 'fork'
            : 'skip'
      const options =
        entry.verdict === 'packAhead'
          ? [
              ['append', t('choiceAppend')],
              ['skip', t('choiceSkip')],
            ]
          : entry.verdict === 'diverged'
            ? [
                ['fork', t('choiceFork')],
                ['skip', t('choiceSkip')],
              ]
            : []
      return h(
        'div',
        { key: entry.id, style: { display: 'flex', flexDirection: 'column', gap: 2, paddingBottom: 4 } },
        h(
          'div',
          { style: { ...view.style, display: 'flex', gap: 8, alignItems: 'baseline' } },
          h(
            'span',
            {
              style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
              title: entry.title || entry.id,
            },
            entry.title || entry.id,
          ),
          entry.packTitle && entry.packTitle !== entry.title
            ? h('span', { style: { ...C.hint, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: entry.packTitle }, `(包里: ${entry.packTitle})`)
            : null,
          h('span', { style: { opacity: 0.75, whiteSpace: 'nowrap' } }, view.label),
        ),
        options.length > 0
          ? h(
              'div',
              { style: { display: 'flex', gap: 6, paddingLeft: 2 } },
              ...options.map(([value, label]) =>
                h(
                  'button',
                  {
                    key: value,
                    style: {
                      ...C.linkButton,
                      fontWeight: choice === value ? 600 : 400,
                      textDecoration: choice === value ? 'underline' : 'none',
                      color: 'var(--dsw-alias-label-secondary)',
                    },
                    onClick: () => setSessionChoices({ ...sessionChoices, [entry.id]: value }),
                  },
                  label,
                ),
              ),
            )
          : null,
      )
    }

    /** Group rows by bundle so several packages stay readable in one table. */
    function comparisonGroups(t, comparisons, sessionChoices, setSessionChoices) {
      const groups = new Map()
      for (const entry of comparisons.slice(0, 40)) {
        const key = entry.bundle || ''
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(entry)
      }
      const nodes = []
      for (const [key, entries] of groups) {
        if (key) {
          nodes.push(
            h('div', { key: `group:${key}`, style: { ...C.cardTitle, fontSize: 12, paddingTop: 8 } }, key),
          )
        }
        for (const entry of entries) nodes.push(comparisonRow(t, entry, sessionChoices, setSessionChoices))
      }
      return nodes
    }

    function pluginTypeLabel(t, type) {
      const keys = { official: 'typeOfficial', npm: 'typeNpm', link: 'typeLink', git: 'typeGit', tarball: 'typeTarball' }
      return t(keys[type] || 'typeNpm')
    }

    /**
     * A DSH plugin can only be installed into a profile, so the command must say
     * which one: a bare `dsh plugin add` may land in another profile than the one
     * this bundle came from.
     */
    function installCommand(plugin, profile) {
      if (plugin.type === 'official') return ''
      const target = profile ? ` --profile ${profile}` : ''
      if (plugin.type === 'npm') {
        const version = String(plugin.spec || '').replace(/^[\^~]/, '')
        return `dsh plugin${target} add ${version ? `${plugin.name}@${version}` : plugin.name}`
      }
      return `dsh plugin${target} add ${plugin.spec}`
    }

    function installablePlugins(plugins) {
      return (plugins || []).filter((plugin) => plugin.type === 'npm' || plugin.type === 'git' || plugin.type === 'tarball')
    }

    /**
     * Build the prompt for a fresh Session. The plugin never installs anything:
     * it hands the list to the agent, which shows every command it runs.
     */
    function buildInstallPrompt(t, bundleLabel, profile, plugins) {
      const lines = plugins.map((plugin, index) => `${index + 1}. ${plugin.name} ${plugin.spec}\n   ${installCommand(plugin, profile)}`)
      return [
        `${t('installPromptIntro')}${bundleLabel ? `（${bundleLabel}）` : ''}`,
        '',
        ...lines,
        '',
        profile ? `${t('installPromptProfile')}：${profile}` : '',
        t('installPromptRules'),
      ].join('\n')
    }

    function CopyButton(props) {
      const { t, text } = props
      const [done, setDone] = useState(false)
      return h(
        'button',
        {
          style: C.linkButton,
          onClick: async () => {
            try {
              await navigator.clipboard.writeText(text)
              setDone(true)
              setTimeout(() => setDone(false), 1600)
            } catch {
              /* clipboard may be blocked; the command stays selectable on screen */
            }
          },
        },
        done ? t('copied') : t('copyCommand'),
      )
    }

    const IMPORT_STATE_KEY = 'dsh-migrate:import-state'

    function readImportState() {
      try {
        const raw = localStorage.getItem(IMPORT_STATE_KEY)
        return raw ? JSON.parse(raw) : null
      } catch {
        return null
      }
    }

    function writeImportState(state) {
      try {
        localStorage.setItem(IMPORT_STATE_KEY, JSON.stringify(state))
      } catch {
        /* storage is a convenience; losing it only means retyping the path */
      }
    }

    function ImportPane(props) {
      const { t, inventory, reload, pick, canPick, startSession, canInstallSession } = props
      const bundles = inventory ? inventory.bundles : []
      // Creating the install Session navigates away and unmounts this pane, so
      // the bundle path and the per-project mapping survive in localStorage.
      const restored = readImportState()
      const [bundlePath, setBundlePath] = useState(restored && restored.bundlePath ? restored.bundlePath : '')
      const [preview, setPreview] = useState(null)
      const [remap, setRemap] = useState(restored && restored.remap ? restored.remap : {})
      const [includeFiles, setIncludeFiles] = useState(true)
      const [includeAttachments, setIncludeAttachments] = useState(true)
      const [overwriteFiles, setOverwriteFiles] = useState(false)
      const [rootDir, setRootDir] = useState(restored && restored.rootDir ? restored.rootDir : '')
      const [rewritePaths, setRewritePaths] = useState(true)
      const [check, setCheck] = useState(null)
      const [checking, setChecking] = useState(false)
      const [loadError, setLoadError] = useState(null)
      const [installSelection, setInstallSelection] = useState(new Set())
      const [sessionChoices, setSessionChoices] = useState({})
      const [undoNote, setUndoNote] = useState(null)
      const { task, run } = usePolling(t)
      const running = task && task.phase === 'running'
      const installable = preview ? installablePlugins(preview.plugins && preview.plugins.list) : []

      const undo = async (result) => {
        if (!window.confirm(t('undoConfirm'))) return
        try {
          const report = await api.post('/rollback', {
            workspaceIds: (result.workspaces || []).map((workspace) => workspace.id),
            sessionIds: result.importedSessions || [],
          })
          const entries = [...(report.workspaces || []), ...(report.sessions || [])]
          const removed = entries.filter((entry) => entry.removed).length
          const refused = entries.filter((entry) => entry.refused).length
          setUndoNote(`${t('undone')} ${removed}${refused > 0 ? ` · ${t('refused')} ${refused}` : ''}`)
          reload()
        } catch (error) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      }

      useEffect(() => {
        if (!bundlePath && bundles.length > 0) setBundlePath(bundles[0].path)
      }, [bundles, bundlePath])

      const posixTarget = Boolean(
        preview && (preview.workspaces || []).some((workspace) => String(workspace.path || '').startsWith('/')),
      )
      const targetSeparator = posixTarget ? '/' : '\\'

      const applyRoot = (value) => {
        setRootDir(value)
        if (!preview) return
        const trimmed = value.trim()
        // Follow the separator style of what was typed, then of the bundle:
        // a POSIX bundle imported on Linux must never grow backslashes.
        const separator =
          trimmed.startsWith('/') || (trimmed.includes('/') && !trimmed.includes('\\')) ? '/' : targetSeparator
        const base = trimmed.replace(/[\\/]+$/, '')
        const next = { ...remap }
        for (const workspace of preview.workspaces || []) {
          const name = String(workspace.title || workspace.path)
            .replace(/[\\/:*?"<>|]/g, ' ')
            .trim()
          next[workspace.path] = base ? `${base}${separator}${name}` : workspace.path
        }
        setRemap(next)
      }

      const [undoLastNote, setUndoLastNote] = useState(null)
      const [lastImportProbe, setLastImportProbe] = useState(null)


      useEffect(() => {
        let alive = true
        if (!inventory || !inventory.lastImport) {
          setLastImportProbe(null)
          return () => { alive = false }
        }
        api
          .get('/last-import')
          .then((result) => { if (alive) setLastImportProbe(result && result.lastImport) })
          .catch(() => { if (alive) setLastImportProbe(null) })
        return () => { alive = false }
      }, [inventory && inventory.lastImport && inventory.lastImport.at])

      // 撤销不再因为「导入后又聊过」被禁用：那几条会话会整体移进回收站（含新内容），
      // 恢复目录即可找回。只在确认框和按钮旁边提醒一次。
      const undoWarn = Boolean(lastImportProbe && lastImportProbe.safe === false)
      const undoChanged = lastImportProbe && Array.isArray(lastImportProbe.changed) ? lastImportProbe.changed.length : 0
      const undoLast = async () => {
        const record = inventory && inventory.lastImport
        if (!record) return
        const base = t('undoLastConfirm')
          .replace('{w}', String((record.workspaces || []).length))
          .replace('{s}', String((record.sessions || []).length))
        const message = undoWarn
          ? base + '\n\n' + t('undoLastConfirmUnsafe').replace('{n}', String(undoChanged))
          : base
        if (!window.confirm(message)) return
        try {
          const result = await api.post('/rollback', { useLast: true })
          const removed = [...(result.workspaces || []), ...(result.sessions || [])].filter((item) => item.removed).length
          const refused = [...(result.workspaces || []), ...(result.sessions || [])].filter((item) => item.refused).length
          const trash = result.trashDir ? ` · ${t('undoLastTrash')} ${result.trashDir}` : ''
          const refusedNote = refused > 0 ? ` · ${t('undoLastRefused')} ${refused}` : ''
          setUndoLastNote(`${t('undoLastDone')} ${removed}${refusedNote}${trash}`)
          reload()
        } catch (error) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      }

      /** The mapping the import will use, so the check judges the same targets. */
      const checkQuery = (path) => {
        const params = new URLSearchParams({ path })
        const root = rootDir.trim()
        if (root) params.set('rootDir', root)
        if (remap && Object.keys(remap).length > 0) params.set('remap', JSON.stringify(remap))
        return params.toString()
      }
      const runCheck = async () => {
        // Selection comes from the folder list or from uploaded files; both fill
        // the same set, and bundlePath is only a fallback for a typed path.
        const picked = [...scanPicked].filter(Boolean)
        if (picked.length === 0 && !bundlePath) return
        setChecking(true)
        setCheck(null)
        setLoadError(null)
        try {
          // 体检 is now the only entry: it loads the preview as well, so there is
          // no separate "read bundle" step for the user to get wrong.
          const first = picked.length > 0 ? picked[0] : bundlePath
          setPreview(await api.get(`/preview?path=${encodeURIComponent(first)}`))
          setBundlePath(first)
          if (picked.length > 1) {
            const combined = []
            const totals = { sessions: 0, refs: 0, missing: 0 }
            const perBundle = []
            for (const path of picked) {
              const name = path.split(/[\\/]/).pop()
              const result = await api.get(`/check?${checkQuery(path)}`)
              perBundle.push({ path, name })
              totals.sessions += result.sessions || 0
              totals.refs += result.totalRefs || 0
              totals.missing += result.totalMissing || 0
              for (const entry of result.comparisons || []) {
                combined.push({ ...entry, bundle: name, bundlePath: path })
              }
            }
            setCheck({ comparisons: combined, problems: [], sessions: totals.sessions, totalRefs: totals.refs, totalMissing: totals.missing })
            setMulti(perBundle)
            return
          }
          setMulti(null)
          setCheck(await api.get(`/check?${checkQuery(first)}`))
        } catch (error) {
          setLoadError(error instanceof Error ? error.message : String(error))
        } finally {
          setChecking(false)
        }
      }

      // Once an import finishes the uploaded copies are consumed: clear the
      // selection so a second run cannot point at deleted inbox files.
      useEffect(() => {
        if (task && task.phase === 'done' && task.kind === 'import') {
          setScanPicked(new Set())
          setMulti(null)
        }
      }, [task])

      const load = async (path) => {
        setCheck(null)
        setLoadError(null)
        setPreview(null)
        try {
          const value = await api.get(`/preview?path=${encodeURIComponent(path)}`)
          setPreview(value)
          // Keep only real overrides: an entry equal to the original path would
          // read as "override" and pin the target back to the old location.
          setRemap((previous) => {
            const next = {}
            for (const workspace of value.workspaces || []) {
              const key = workspace.path
              const kept = previous ? previous[key] : undefined
              if (typeof kept === 'string' && kept.trim().length > 0 && kept.trim() !== key) next[key] = kept
            }
            return next
          })
        } catch (error) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      }

      /** Native file dialog: the only way to point straight at a .dshmig file. */
      /** In-app file browser state: no native dialog is involved. */

      /** Native file dialog through the browser input, the same entry DSH uses. */
      /** Selected files wait here until the user confirms, never import directly. */
      const [scanned, setScanned] = useState(null)
      const [scanPicked, setScanPicked] = useState(new Set())
      const [multi, setMulti] = useState(null)
      const [scanCollapsed, setScanCollapsed] = useState(false)



      /**
       * Folder browse: the directory picker returns a REAL path, so bundles found
       * this way are read in place with no temp copy. That is why 0.7.0 showed the
       * true path, and it is kept as the primary entry for that reason.
       */
      const browseFolder = async () => {
        setLoadError(null)
        try {
          const dir = await pick()
          if (!dir) return
          const result = await api.get(`/scan?dir=${encodeURIComponent(dir)}`)
          const found = (result && result.bundles) || []
          setScanned({ dir, bundles: found })
          setScanCollapsed(false)
          const firstFresh = found.find((entry) => !(entry.total > 0 && entry.existing >= entry.total))
          setScanPicked(new Set(firstFresh ? [firstFresh.path] : []))
          if (found.length === 1) {
            setBundlePath(found[0].path)
            load(found[0].path)
          }
        } catch (error) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      }







      // Coming back from the install Session: restore the bundle the user had open.
      useEffect(() => {
        if (bundlePath) void load(bundlePath)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])

      useEffect(() => {
        writeImportState({ bundlePath, remap, rootDir })
      }, [bundlePath, remap, rootDir])

      const pluginCard = preview && preview.plugins && (preview.plugins.list || []).length > 0
        ? h(
            'div',
            { style: C.card },
            h(
              'div',
              { style: C.cardTitle },
              preview.plugins.profile
                ? `${t('pluginsTitle')} · ${preview.plugins.profile}`
                : t('pluginsTitle'),
            ),
            h('div', { style: C.hint }, t('pluginsHint')),
            ...(preview.plugins.list || []).map((plugin) => {
              const command = installCommand(plugin, preview.plugins.profile)
              return h(
                'div',
                { key: plugin.name, style: { display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0' } },
                h('span', { style: { ...C.mono, flex: 1, wordBreak: 'break-all' } }, `${plugin.name} ${plugin.spec}`),
                h('span', { style: C.badge }, pluginTypeLabel(t, plugin.type)),
                command ? h(CopyButton, { t, text: command }) : null,
              )
            }),
            canInstallSession && installable.length > 0
              ? h(
                  'div',
                  { style: { borderTop: '1px solid var(--dsw-alias-border-l1)', marginTop: 8, paddingTop: 8 } },
                  h('div', { style: C.cardTitle }, t('installSection')),
                  h('div', { style: C.hint }, t('installSectionHint')),
                  ...installable.map((plugin) =>
                    h(
                      'label',
                      { key: `install-${plugin.name}`, style: { ...C.label, fontWeight: 400 } },
                      h(Checkbox, {
                        checked: installSelection.has(plugin.name),
                        onChange: () => {
                          const next = new Set(installSelection)
                          if (next.has(plugin.name)) next.delete(plugin.name)
                          else next.add(plugin.name)
                          setInstallSelection(next)
                        },
                      }),
                      h('span', { style: C.mono }, plugin.name),
                      h('span', { style: { ...C.hint, marginLeft: 6, padding: 0 } }, plugin.spec),
                    ),
                  ),
                  h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: 10, paddingTop: 6 } },
                    h(
                      'button',
                      {
                        style: installSelection.size === 0 ? { ...C.primary, ...C.primaryOff } : C.primary,
                        disabled: installSelection.size === 0,
                        onClick: async () => {
                          const chosen = installable.filter((plugin) => installSelection.has(plugin.name))
                          if (chosen.length === 0) return
                          const label = `${preview.plugins.profile || ''} · ${bundlePath}`
                          const prompt = buildInstallPrompt(t, label, preview.plugins.profile, chosen)
                          // Machine setup belongs in its own Workspace, not in a project.
                          let workspaceId
                          try {
                            const target = await api.post('/setup-workspace', {})
                            workspaceId = target && target.id
                          } catch {
                            workspaceId = undefined
                          }
                          startSession(workspaceId, { prompt, whenDraftExists: 'append' })
                        },
                      },
                      t('createInstallSession'),
                    ),
                    installSelection.size === 0 ? h('span', { style: C.hint }, t('installNone')) : null,
                  ),
                )
              : null,
          )
        : null

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
        h(
          'div',
          { style: C.card },
          h('div', { style: C.cardTitle }, t('bundlePath')),
          bundles.length > 0
            ? h(
                'div',
                { style: { display: 'flex', gap: 8, alignItems: 'center' } },
                h(
                  'select',
                  {
                    style: { ...C.input, flex: 1 },
                    value: bundlePath,
                    onChange: (event) => setBundlePath(event.target.value),
                  },
                  ...bundles.map((bundle) =>
                    h('option', { key: bundle.path, value: bundle.path },
                      `${bundle.name} · ${bundle.sessions} ${t('sessions')} · ${fmtBytes(bundle.bytes || 0)}`),
                  ),
                ),
              )
            : h('div', { style: C.hint }, t('noBundles')),
          h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
            h('input', {
              style: { ...C.input, flex: 1 },
              title: bundlePath,
              value: bundlePath,
              placeholder: 'D:\\path\\to\\dsh-migration-…',
              onChange: (event) => setBundlePath(event.target.value),
              spellCheck: false,
            }),
            h('button', { style: C.button, onClick: browseFolder }, t('browseFolder')),
          scanned && scanned.bundles.length > 0
            ? h('div', { style: { ...C.card, flexBasis: '100%', marginTop: 8 } },
                h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 } },
                  h('div', { style: C.cardTitle }, t('scanTitle')),
                  h('button', {
                    style: C.linkButton,
                    onClick: () => setScanCollapsed((value) => !value),
                  }, scanCollapsed ? t('scanExpand') : t('scanClose')),
                ),
                scanCollapsed
                  ? null
                  : h(
                      'div',
                      { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
                      h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 170, overflowY: 'auto' } },
                        ...scanned.bundles.map((bundle) => {
                          const fullyImported = bundle.total > 0 && bundle.existing >= bundle.total
                          return h('label', {
                            key: bundle.path,
                            style: { display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' },
                            title: bundle.path,
                          },
                            h('input', {
                              type: 'checkbox',
                              checked: scanPicked.has(bundle.path),
                              onChange: () => {
                                const next = new Set(scanPicked)
                                if (next.has(bundle.path)) next.delete(bundle.path)
                                else next.add(bundle.path)
                                setScanPicked(next)
                                setMulti(null)
                                if (next.size === 1 && next.has(bundle.path)) setBundlePath(bundle.path)
                              },
                            }),
                            h('span', { style: { ...C.mono, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' },
                              fontWeight: bundle.path === bundlePath ? 600 : 400 },
                              bundle.name),
                            h('span', { style: C.hint }, `${bundle.sessions} ${t('sessions')} · ${fmtBytes(bundle.bytes || 0)}`),
                            fullyImported
                              ? h('span', { style: C.ok }, t('scanImported'))
                              : bundle.existing > 0
                                ? h('span', { style: C.warn }, t('scanPartial').replace('{n}', `${bundle.existing}/${bundle.total}`))
                                : null,
                          )
                        }),
                      ),
                      h('span', { style: C.hint }, t('scanHint')),
                    ),
              )
            : null,
          ),
          h(
            'div',
            { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
            h(
              'button',
              {
                style: checking ? { ...C.button, ...C.primaryOff } : C.button,
                disabled: checking || !bundlePath,
                onClick: runCheck,
              },
              checking ? t('checkupRunning') : t('checkup'),
            ),
            check
              ? h(
                  'span',
                  { style: check.totalMissing === 0 ? C.ok : C.warn },
                  `${check.sessions} ${t('sessions')} · ${check.totalRefs} ${t('refs')} · ${check.totalMissing} ${t('missingRefs')}${check.plugins > 0 ? ` · ${check.plugins} ${t('pluginsCount')}` : ''}`,
                )
              : null,
          ),
          check && check.advice ? h('div', { style: C.warn }, `${t('attachmentAdvice')}: ${check.advice}`) : null,
          check && (check.comparisons || []).length > 0
            ? h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 4, paddingTop: 6 } },
                h('div', { style: C.cardTitle }, t('sessionsDiff')),
                ...comparisonGroups(t, check.comparisons || [], sessionChoices, setSessionChoices),
                (check.comparisons || []).length > 8
                  ? h('div', { style: C.hint }, t('sessionsDiffMore').replace('{n}', String(check.comparisons.length - 8)))
                  : null,
              )
            : null,
          check && check.problems.length > 0
            ? h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 150, overflowY: 'auto' } },
                ...check.problems.map((problem) =>
                  h('div', { key: problem.id, style: C.hint }, `• ${problem.title || problem.id} — ${problem.missing}/${problem.refs}`),
                ),
              )
            : null,
          loadError ? h('div', { style: C.error }, loadError) : null,
        ),
        preview
          ? h(
              'div',
              { style: C.card },
              h('div', { style: C.cardTitle }, t('preview')),
              h(Kv, { label: t('createdAt'), value: fmtTime(preview.createdAt) }),
              h(Kv, { label: t('source'), value: `${preview.source.host || '—'} · ${preview.source.platform || '—'}` }),
              h(Kv, { label: t('formatVersion'), value: preview.formatVersion ? `v${preview.formatVersion}` : '—' }),
              h(Kv, { label: t('sessions'), value: String(preview.sessions) }),
              h(Kv, { label: t('bytes'), value: fmtBytes(preview.bytes || 0) }),
            )
          : null,
        preview
          ? h(
              'div',
              { style: C.card },
              h('div', { style: C.cardTitle }, t('crossOsTitle')),
              h(
                'div',
                { style: preview.crossOs ? C.warn : C.hint },
                preview.crossOs
                  ? t('crossOsLine')
                      .replace('{from}', preview.bundleStyle === 'win' ? 'Windows' : 'macOS/Linux')
                      .replace('{to}', preview.localStyle === 'win' ? 'Windows' : 'macOS/Linux')
                  : t('crossOsOk'),
              ),
              preview.crossOs && preview.illegalNames > 0
                ? h('div', { style: C.warn }, t('crossOsIllegal').replace('{n}', String(preview.illegalNames)))
                : null,
            )
          : null,
        preview && (preview.workspaces || []).length > 0
          ? h(
              'div',
              { style: C.card },
              h('div', { style: C.cardTitle }, t('remap')),
              h('div', { style: C.hint }, t('remapHint')),
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 5, padding: '4px 0 10px' } },
                h('div', { style: C.cardTitle }, t('importRoot')),
                h('div', { style: { display: 'flex', gap: 8 } },
                  h('input', {
                    style: { ...C.input, flex: 1 },
                    title: rootDir,
                    value: rootDir,
                    placeholder: posixTarget ? '/home/<user>/dsh' : 'E:\\DSH',
                    onChange: (event) => applyRoot(event.target.value),
                    spellCheck: false,
                  }),
                  canPick
                    ? h('button', {
                        style: C.button,
                        onClick: async () => {
                          const dir = await pick()
                          if (dir) applyRoot(dir)
                        },
                      }, t('browse'))
                    : null,
                ),
                h('div', { style: C.hint }, t('importRootHint')),
              ),
              ...(preview.workspaces || []).map((workspace) => {
                const override = remap[workspace.path]
                const target = override && override.trim()
                  ? override
                  : rootDir.trim()
                    ? joinTarget(rootDir.trim(), workspace.title, posixTarget ? '/' : '\\')
                    : workspace.path
                return h(
                  'div',
                  { key: workspace.id, style: { display: 'flex', flexDirection: 'column', gap: 5 } },
                  h(
                    'div',
                    { style: { display: 'flex', justifyContent: 'space-between', gap: 8 } },
                    h('span', { style: C.rowTitle }, workspace.title),
                    h('span', { style: C.badge }, `${workspace.sessions} ${t('sessionCount')} · ${fmtBytes(workspace.bytes || 0)}`),
                  ),
                  h('div', { style: C.mono, title: workspace.path }, `${t('from')}: ${workspace.path}`),
                  h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                    h('div', { style: { ...C.mono, flex: 1, wordBreak: 'break-all' }, title: target }, `${t('newPath')}: ${target}`),
                    canPick
                      ? h('button', {
                          style: C.button,
                          onClick: async () => {
                            const dir = await pick()
                            if (!dir) return
                            setRemap({ ...remap, [workspace.path]: dir })
                          },
                        }, t('changePath'))
                      : null,
                    override && override.trim()
                      ? h('button', {
                          style: C.linkButton,
                          onClick: () => {
                            const next = { ...remap }
                            delete next[workspace.path]
                            setRemap(next)
                          },
                        }, t('resetPath'))
                      : null,
                  ),
                )
              }),
            )
          : null,
        preview
          ? h(
              'div',
              { style: C.card },
              h('label', { style: C.label }, h(Checkbox, { checked: includeFiles, onChange: setIncludeFiles }), t('importFiles')),
              preview.attachments
                ? h('label', { style: C.label }, h(Checkbox, { checked: includeAttachments, onChange: setIncludeAttachments }), t('attachments'))
                : null,
              h('label', { style: C.label }, h(Checkbox, { checked: overwriteFiles, onChange: setOverwriteFiles }), t('overwrite')),
              h('label', { style: C.label }, h(Checkbox, { checked: rewritePaths, onChange: setRewritePaths }), t('rewritePaths')),
              h('div', { style: C.hint }, t('rewritePathsHint')),
              h('div', { style: C.hint }, t('compatAutoNote')),
              h(
                'button',
                {
                  style: running ? { ...C.primary, ...C.primaryOff } : C.primary,
                  disabled: running,
                  onClick: () => {
                    const decisions = {}
                    for (const entry of check?.comparisons || []) {
                      if (entry.verdict === 'packAhead') decisions[entry.id] = sessionChoices[entry.id] || 'append'
                      else if (entry.verdict === 'diverged') decisions[entry.id] = sessionChoices[entry.id] || 'fork'
                    }
                    run('import', multi && multi.length > 1
                      ? {
                          bundlePaths: multi.map((entry) => entry.path),
                          remap,
                          rootDir: rootDir.trim() || null,
                          rewritePaths,
                          includeFiles,
                          includeAttachments,
                          overwriteFiles,
                          sessionDecisions: decisions,
                        }
                      : {
                          bundlePath,
                          remap,
                          rootDir: rootDir.trim() || null,
                          rewritePaths,
                          includeFiles,
                          includeAttachments,
                          overwriteFiles,
                          sessionDecisions: decisions,
                        })
                  },
                },
                running ? t('importRunning') : t('startImport'),
              ),
              h(Progress, { task }),
              h(TaskResult, { t, task, kind: 'import' }),
              task && task.phase === 'done'
                ? h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                    h('button', { style: C.button, onClick: reload }, '刷新列表'),
                    (task.result.workspaces || []).length > 0
                      ? h('button', { style: C.button, onClick: () => undo(task.result) }, t('undo'))
                      : null,
                    undoNote ? h('span', { style: C.ok }, undoNote) : null,
                  )
                : null,
            )
          : null,
        pluginCard,
        inventory && inventory.lastImport
          ? h(
              'div',
              { style: C.card },
              h('div', { style: C.cardTitle }, t('undoLastTitle')),
              h('div', { style: C.hint }, t('undoLastHint')),
              h(
                'div',
                { style: C.hint },
                `${fmtTime(inventory.lastImport.at)} · ${(inventory.lastImport.workspaces || []).length} ${t('projects')} · ${(inventory.lastImport.sessions || []).length} ${t('sessions')}`,
              ),
              h(
                'div',
                { style: { display: 'flex', gap: 8, alignItems: 'center' } },
                h(
                  'button',
                  { style: C.button, onClick: undoLast },
                  t('undoLastDo'),
                ),
                undoLastNote ? h('span', { style: C.ok }, undoLastNote) : null,
                undoWarn ? h('span', { style: C.warn }, t('undoLastBlocked').replace('{n}', String(undoChanged))) : null,
              ),
            )
          : null,
      )
    }

    function PathsPane(props) {
      const { t, pick, canPick } = props
      const [data, setData] = useState(null)
      const [error, setError] = useState(null)
      const [notice, setNotice] = useState(null)
      const [loading, setLoading] = useState(false)
      const [query, setQuery] = useState('')
      const [selection, setSelection] = useState(null)
      const [target, setTarget] = useState('')
      const [rewrite, setRewrite] = useState(true)
      const [busy, setBusy] = useState(false)
      const [collapsed, setCollapsed] = useState({})
      const [moveFiles, setMoveFiles] = useState(true)

      const load = useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
          setData(await pathsApi.get('/list'))
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : String(cause))
        } finally {
          setLoading(false)
        }
      }, [])

      useEffect(() => {
        load()
      }, [load])

      const groups = (data && Array.isArray(data.groups) ? data.groups : [])
        .map((group) => {
          const keyword = query.trim().toLowerCase()
          if (!keyword) return group
          const matched = group.sessions.filter((row) =>
            [row.title, row.cwd].some((value) => String(value || '').toLowerCase().includes(keyword)),
          )
          return matched.length > 0 ? { ...group, sessions: matched } : null
        })
        .filter(Boolean)

      const currentGroup = selection && selection.mode === 'workspace'
        ? groups.find((group) => group.cwd === selection.cwd) || null
        : null
      const currentSession = selection && selection.mode === 'session'
        ? groups.flatMap((group) => group.sessions).find((row) => row.id === selection.id) || null
        : null
      const active = currentGroup || currentSession

      const browse = async () => {
        if (!canPick) return
        const dir = await pick()
        if (dir) setTarget(dir)
      }

      const apply = async () => {
        if (!active || !target.trim() || busy) return
        setBusy(true)
        setError(null)
        setNotice(null)
        try {
          const body = { newCwd: target.trim(), rewritePaths: rewrite }
          const result = currentGroup
            ? await pathsApi.post('/workspace-apply', { ...body, cwd: currentGroup.cwd, moveFiles })
            : await pathsApi.post('/apply', { ...body, sessionId: currentSession.id })
          const rewritten = result.rewritten > 0 ? t('pathsRewritten').replace('{n}', String(result.rewritten)) : ''
          const files = result.filesCopied > 0 ? t('pathsFilesCopied').replace('{n}', String(result.filesCopied)) : ''
          setNotice(`${t('pathsDone').replace('{from}', result.oldCwd || result.fromCwd).replace('{to}', result.newCwd)}${rewritten} ${t('pathsRestart')}`)
          setSelection(null)
          setTarget('')
          await load()
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : String(cause))
        } finally {
          setBusy(false)
        }
      }

      const repair = async () => {
        if (busy) return
        setBusy(true)
        setError(null)
        setNotice(null)
        try {
          const result = await pathsApi.post('/reconcile', {})
          const attachedCount = result.attached || 0
          setNotice(attachedCount > 0 ? t('pathsRepaired').replace('{n}', String(attachedCount)) : t('pathsRepairOffline'))
          await load()
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : String(cause))
        } finally {
          setBusy(false)
        }
      }

      const selectSession = (row) => {
        setSelection({ mode: 'session', id: row.id })
        setTarget(row.cwd || '')
        setNotice(null)
      }
      const selectGroup = (group) => {
        setSelection({ mode: 'workspace', cwd: group.cwd })
        setTarget(group.cwd || '')
        setNotice(null)
      }

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
        h('div', { style: C.hint }, t('pathsHint')),
        h(
          'div',
          { style: { display: 'flex', gap: 8 } },
          h('input', {
            style: { ...C.input, flex: 1 },
            value: query,
            placeholder: t('pathsSearch'),
            onChange: (event) => setQuery(event.target.value),
          }),
          h('button', { style: C.button, onClick: load, disabled: loading }, loading ? t('pathsLoading') : t('pathsRefresh')),
          h('button', { style: C.button, onClick: repair, disabled: loading }, t('pathsRepair')),
        ),
        error ? h('div', { style: C.error }, error) : null,
        notice ? h('div', { style: C.ok }, notice) : null,
        data && data.fixTool && data.fixTool.bat
          ? h('div', { style: C.hint }, t('pathsFixToolHint').replace('{path}', String(data.fixTool.bat)))
          : null,
        data
          ? h(
              'div',
              { style: C.card },
              h(
                'div',
                { style: { maxHeight: 300, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 10 } },
                groups.length === 0 ? h('div', { style: C.hint }, t('pathsEmpty')) : null,
                ...groups.map((group) =>
                  h(
                    'div',
                    { key: group.cwd || group.title, style: { display: 'flex', flexDirection: 'column', gap: 4 } },
                    h(
                      'div',
                      { style: { display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', minWidth: 0 } },
                      h(
                        'button',
                        {
                          style: { ...C.row, display: 'flex', flexDirection: 'column', gap: 2, cursor: 'pointer', textAlign: 'left', border: 'none', background: 'transparent', padding: 0, flex: '1 1 auto', minWidth: 0, overflow: 'hidden' },
                          onClick: () => setCollapsed((previous) => ({ ...previous, [group.cwd]: !previous[group.cwd] })),
                          title: t('pathsCollapseHint'),
                        },
                        h('span', { style: { fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' } }, `${collapsed[group.cwd] ? '▸' : '▾'} ${group.title || t('pathsUntitled')}`),
                        h('span', { style: { ...C.mono, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%', minWidth: 0 }, title: group.cwd || '' }, group.cwd || t('pathsNoCwd')),
                      ),
                      h(
                        'div',
                        { style: { display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0, whiteSpace: 'nowrap' } },
                        h('span', { style: { ...C.hint, whiteSpace: 'nowrap' } }, t('pathsGroupCount').replace('{n}', String(group.sessions.length))),
                        h('button', { style: { ...C.button, flexShrink: 0, whiteSpace: 'nowrap' }, onClick: () => selectGroup(group) }, t('pathsMoveAll')),
                      ),
                    ),
                    ...(collapsed[group.cwd] ? [] : group.sessions).map((row) =>
                      h(
                        'button',
                        {
                          key: row.id,
                          style: {
                            ...C.row,
                            cursor: 'pointer',
                            textAlign: 'left',
                            background: selection && selection.mode === 'session' && selection.id === row.id ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
                            border: `1px solid ${selection && selection.mode === 'session' && selection.id === row.id ? 'var(--dsw-alias-brand-primary)' : 'transparent'}`,
                          },
                          onClick: () => selectSession(row),
                        },
                        h(
                          'div',
                          { style: { display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', minWidth: 0 } },
                          h('span', { style: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, row.title || t('pathsUntitled')),
                          h('span', { style: { ...C.hint, flexShrink: 0, whiteSpace: 'nowrap' } }, row.live ? t('pathsLive') : row.events != null ? `${row.events} ${t('eventsCount')}` : ''),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            )
          : null,
        active
          ? h(
              'div',
              { style: C.card },
              h('div', { style: C.hint }, currentGroup ? t('pathsWorkspaceHint').replace('{n}', String(currentGroup.sessions.length)) : ''),
              h('div', { style: C.label }, t('pathsNewPath')),
              h(
                'div',
                { style: { display: 'flex', gap: 8 } },
                h('input', {
                  style: { ...C.input, flex: 1 },
                  value: target,
                  onChange: (event) => setTarget(event.target.value),
                  placeholder: 'D:\\path\\to\\project',
                }),
                h('button', { style: C.button, onClick: browse, disabled: !canPick }, t('pathsBrowse')),
              ),
              currentGroup ? h('label', { style: C.label }, h(Checkbox, { checked: moveFiles, onChange: setMoveFiles }), t('pathsMoveFiles')) : null,
              currentGroup ? h('div', { style: C.hint }, t('pathsMoveFilesHint')) : null,
              h('label', { style: C.label }, h(Checkbox, { checked: rewrite, onChange: setRewrite }), t('pathsRewrite')),
              h('div', { style: C.hint }, t('pathsRewriteHint')),
              h(
                'div',
                { style: { display: 'flex', gap: 8, alignItems: 'center' } },
                h(
                  'button',
                  { style: busy ? { ...C.primary, ...C.primaryOff } : C.primary, disabled: busy || !target.trim(), onClick: apply },
                  busy ? t('pathsApplying') : t('pathsApply'),
                ),
                h('span', { style: C.hint }, t('pathsRestartShort')),
              ),
            )
          : null,
      )
    }

    function MigrateSection(props) {
      const t = props.t
      const { pick, canPick, startSession, canInstallSession } = props
      const [tab, setTab] = useState('export')
      const [inventory, setInventory] = useState(null)
      const [loadError, setLoadError] = useState(null)

      const load = useCallback(async () => {
        try {
          const value = await api.get('/inventory')
          setInventory(value)
          setLoadError(null)
        } catch (error) {
          setLoadError(error instanceof Error ? error.message : String(error))
        }
      }, [])

      useEffect(() => {
        load()
      }, [load])

      return h(
        'div',
        { style: C.page },
        h('div', null, h('h1', { style: C.h1 }, t('title')), h('p', { style: C.sub }, t('subtitle'))),
        loadError ? h('div', { style: C.error }, loadError) : null,
        !inventory && !loadError ? h('div', { style: C.hint }, t('loading')) : null,
        h(
          'div',
          { style: C.tabs },
          h('button', { style: { ...C.tab, ...(tab === 'export' ? C.tabActive : {}) }, onClick: () => setTab('export') }, t('tabExport')),
          h('button', { style: { ...C.tab, ...(tab === 'import' ? C.tabActive : {}) }, onClick: () => setTab('import') }, t('tabImport')),
          h('button', { style: { ...C.tab, ...(tab === 'paths' ? C.tabActive : {}) }, onClick: () => setTab('paths') }, t('tabPaths')),
        ),
        inventory && Number(inventory.codeVersion) < 13
          ? h('div', { style: C.warn }, t('hostTooOld'))
          : null,
        tab === 'export'
          ? h(ExportPane, { t, inventory, reload: load, pick, canPick })
          : tab === 'paths'
            ? h(PathsPane, { t, pick, canPick })
            : h(ImportPane, { t, inventory, reload: load, pick, canPick, startSession, canInstallSession }),
      )
    }


    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const dicts = { zh: ZH, en: EN }
        const locale = ctx.get('locale')
        ctx.effect(() => ctx.locale.register(NS, 'zh', dicts.zh))
        ctx.effect(() => ctx.locale.register(NS, 'en', dicts.en))
        const translate = ctx.locale.bind(NS)
        const t = (key) => {
          try {
            return translate(key) || key
          } catch {
            return key
          }
        }

        // uiWorkspace is an optional client service. Read it only through the
        // optional API: touching ctx.uiWorkspace directly throws "cannot get
        // property ... without inject" on cordis contexts that do not declare
        // it, which used to fail the whole web boot (issue #2).
        let dirService = null
        try {
          dirService = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') ?? null : null
        } catch {
          dirService = null
        }
        const desktopPicker = globalThis.__DSH_DIRECTORY_PICKER__
        const canPick =
          Boolean(desktopPicker && typeof desktopPicker.pick === 'function') ||
          Boolean(dirService && typeof dirService.pickDirectory === 'function')

        // The Host composes its picker as "native" on desktop, so there is no
        // browse capability to drive and no way to pass a start directory; the
        // OS chooser decides where it opens.
        const pick = async () => {
          try {
            if (desktopPicker && typeof desktopPicker.pick === 'function') return (await desktopPicker.pick()) ?? null
            if (dirService && typeof dirService.pickDirectory === 'function') {
              return (await dirService.pickDirectory()) ?? null
            }
          } catch {
            /* the caller keeps its previous value when the chooser fails */
          }
          return null
        }

        const canInstallSession = Boolean(dirService && typeof dirService.startSession === 'function')
        const startSession = (workspaceId, options) => {
          try {
            dirService.startSession(workspaceId, options)
          } catch {
            /* the new-Session action lives in the shell; nothing to recover here */
          }
        }

        function Section() {
          if (locale && locale.subscribe) {
            React.useSyncExternalStore(
              (callback) => ctx.locale.subscribe(callback),
              () => ctx.locale.getSnapshot(),
              () => ctx.locale.getSnapshot(),
            )
          }
          return h(MigrateSection, { t, pick, canPick, startSession, canInstallSession })
        }

        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            {
              name: 'settings.section',
              id: 'migration',
              order: 30,
              label: () => t('title'),
            },
            Section,
          ),
        )
      },
    }
    }

    // ---- vendor: dsh-chatsync (MIT, dpskk2/dsh-chatsync) ----
    function vendorChatsync(require) {

    var module = { exports: {} };
    var exports = module.exports;
    const react = require('react');
    const e = react.createElement;
    const { useState, useEffect, useRef, useMemo, useCallback } = react;
    /* ---------- API ---------- */
    const API = {
      run: approval =>
        fetch('/dsh-sync/api/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approval }),
        }).then(r => r.json()),
      startup: (action, approval) =>
        fetch('/dsh-sync/api/startup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, approval }),
        }).then(r => r.json()),
      maySend: sessionId =>
        fetch('/dsh-sync/api/send-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId }),
          signal: AbortSignal.timeout(10000),
        }).then(r => {
          if (!r.ok) throw new Error('发送前检查暂时不可用');
          return r.json();
        }),
      startupState: signal =>
        fetch('/dsh-sync/api/startup', { signal: signal || AbortSignal.timeout(10000) }).then(r => {
          if (!r.ok) throw new Error('状态连接暂时中断');
          return r.json();
        }),
      status: () => fetch('/dsh-sync/api/status').then(r => r.json()),
      grouping: () => fetch('/dsh-sync/api/grouping', { signal: AbortSignal.timeout(10000) }).then(r => r.json()),
      preview: () => fetch('/dsh-sync/api/preview').then(r => r.json()),
      recovery: () => fetch('/dsh-sync/api/recovery').then(r => r.json()),
      recoveryPreview: (id, offsets) =>
        fetch('/dsh-sync/api/recovery/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, offsets }),
        }).then(r => r.json()),
      recoveryRestore: (id, side, expectedHash) =>
        fetch('/dsh-sync/api/recovery/restore', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, side, expectedHash }),
        }).then(r => r.json()),
      recoveryArchive: (record, archived) =>
        fetch('/dsh-sync/api/recovery/archive', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: record.id,
            archived,
            expectedVersions: Object.fromEntries(
              ['local', 'remote'].map(side => [side, record.versions[side].missing ? null : record.versions[side].sha256]),
            ),
          }),
        }).then(r => r.json()),
      recoveryImport: (id, side, expectedHash, workspaceId) =>
        fetch('/dsh-sync/api/recovery/import-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, side, expectedHash, workspaceId }),
        }).then(r => r.json()),
      preserveBranches: body =>
        fetch('/dsh-sync/api/recovery/preserve-branches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }).then(r => r.json()),
      dataHealth: () => fetch('/dsh-sync/api/data-health/scan').then(r => r.json()),
      localStorage: (action = 'scan', body) =>
        fetch('/dsh-sync/api/local-storage/' + action, {
          method: action === 'scan' ? 'GET' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: action === 'scan' ? undefined : JSON.stringify(body || {}),
          signal: AbortSignal.timeout(120000),
        }).then(r => r.json()),
      dataRepair: (action, body = {}) =>
        fetch('/dsh-sync/api/data-health/' + action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }).then(r => r.json()),
      update: () => fetch('/dsh-sync/api/update').then(r => r.json()),
      progress: () => fetch('/dsh-sync/api/progress').then(r => r.json()),
      config: () => fetch('/dsh-sync/api/config').then(r => r.json()),
      saveConnection: patch =>
        fetch('/dsh-sync/api/connection', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        }).then(r => r.json()),
      checkConnection: () => fetch('/dsh-sync/api/connection/check').then(r => r.json()),
      network: () => fetch('/dsh-sync/api/network', { signal: AbortSignal.timeout(40000) }).then(r => r.json()),
      remoteCleanup: () => fetch('/dsh-sync/api/remote-cleanup').then(r => r.json()),
      repoUsage: () => fetch('/dsh-sync/api/repo-usage', { signal: AbortSignal.timeout(300000) }).then(r => r.json()),
      sessions: () => fetch('/dsh-sync/api/sessions').then(r => r.json()),
      sessionPreview: id =>
        fetch('/dsh-sync/api/sessions/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        }).then(r => r.json()),
      historyRebuild: () =>
        fetch('/dsh-sync/api/history-rebuild', { signal: AbortSignal.timeout(125000) }).then(r => r.json()),
      applyHistoryRebuild: body =>
        fetch('/dsh-sync/api/history-rebuild', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }).then(r => r.json()),
      localHistory: () => fetch('/dsh-sync/api/local-history', { signal: AbortSignal.timeout(300000) }).then(r => r.json()),
      reclaimLocalHistory: body =>
        fetch('/dsh-sync/api/local-history', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }).then(r => r.json()),
      removeSessions: ids =>
        fetch('/dsh-sync/api/sessions/remove', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids }),
        }).then(r => r.json()),
      applyRemoteCleanup: body =>
        fetch('/dsh-sync/api/remote-cleanup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }).then(r => r.json()),
      saveConfig: patch =>
        fetch('/dsh-sync/api/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        }).then(r => r.json()),
      workspacePath: (workspaceId, path) =>
        fetch('/dsh-sync/api/workspace/path', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspaceId, path }),
        }).then(r => r.json()),
    };

    function isCurrentSyncMessage(message) {
      return /^(?:当前)?已是最新\s*[,，]?\s*无需(?:变更|同步)[。.!！]?$/.test(String(message || '').trim());
    }
    function syncMessagePresentation(message, ok, detail) {
      const problem =
        detail &&
        (detail.error ||
          detail.deferred ||
          detail.needsReview ||
          detail.downloadPending ||
          detail.dataVerificationPending ||
          detail.dataRepairQueued ||
          detail.workspaces?.errors?.length);
      const current = isCurrentSyncMessage(message) && !problem;
      return { current, ok: Boolean(!problem && (ok || current)) };
    }

    /* 气泡提示:挂在触发元素附近,结果反馈保留较长时间便于排障(8s 后淡出) */
    function bubble(anchor, text, ok) {
      try {
        const b = document.createElement('div');
        b.className = 'dss-bubble';
        b.classList.add(ok ? 'dss-bubble-ok' : 'dss-bubble-err');
        if (ok) b.style.color = '#4d6bfe';
        b.textContent = (ok ? '✓ ' : '✗ ') + String(text || '');
        b.setAttribute('role', ok ? 'status' : 'alert');
        // Feedback stays in the current panel's flow, including native dialogs.
        // It cannot cover the account menu, navigation or another settings page.
        const scope = (anchor || document.activeElement)?.closest?.('.dss-wrap,dialog');
        const target = scope?.querySelector('.dss-feedback') || scope;
        if (target) {
          target.querySelectorAll('.dss-bubble').forEach(node => node.remove());
          target.appendChild(b);
        } else return; // Persisted sync results remain available in the sync page.
        setTimeout(() => {
          b.style.opacity = '0';
        }, 8000);
        setTimeout(() => {
          b.remove();
        }, 8600);
      } catch {
        /* ignore */
      }
    }

    const STYLE = [
      '.dss-update{box-sizing:border-box;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25));border-radius:12px;background:var(--dsw-alias-bg-layer-2,#fff);color:var(--dsw-alias-label-secondary,#666);font-size:12px;line-height:1.65}',
      '.dss-update-popup{position:fixed;z-index:40;width:min(360px,calc(100vw - 32px));max-height:calc(100dvh - 72px);overflow:auto;font-size:14px;color:var(--dsw-alias-label-primary,#202124);box-shadow:0 2px 10px rgba(0,0,0,.08);animation:dss-update-in .6s ease-out}',
      '@keyframes dss-update-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}',
      '@media(prefers-reduced-motion:reduce){.dss-update-popup{animation:none}}',
      '.dss-update-heading{display:flex;align-items:center;gap:8px;justify-content:space-between}.dss-update-heading h2{font:inherit;font-weight:600;margin:0}',
      'button.dss-update-close{display:inline-flex;align-items:center;justify-content:center;flex:none;box-sizing:border-box;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#6b7078);cursor:pointer}button.dss-update-close:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,#202124)}button.dss-update-close:focus-visible{outline:2px solid #4d6bfe;outline-offset:2px}.dss-close-mark{position:relative;width:12px;height:12px;pointer-events:none}.dss-close-mark:before,.dss-close-mark:after{content:"";position:absolute;left:0;top:5.25px;width:12px;height:1.5px;background:currentColor;border-radius:1px;transform:rotate(45deg)}.dss-close-mark:after{transform:rotate(-45deg)}@media(pointer:coarse){button.dss-update-close{width:44px;height:44px}}',
      '.dss-update-notes{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0;max-height:150px;overflow:auto}.dss-update-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.dss-update a{color:inherit}.dss-update summary{cursor:pointer}.dss-update-feedback{margin-top:8px;overflow-wrap:anywhere}.dss-update pre{white-space:pre-wrap;user-select:text}',
      '@keyframes dss-spin{to{transform:rotate(360deg)}}',
      /* 结果/进度气泡 */
      '.dss-bubble{box-sizing:border-box;position:fixed;z-index:2147483000;max-width:min(340px,calc(100vw - 24px));padding:8px 12px;border-radius:10px;overflow-wrap:anywhere;',
      'background:var(--dsw-alias-bg-layer-2,rgba(26,26,30,.95));color:var(--dsw-alias-label-primary,#e9e9ee);',
      'border:.5px solid var(--dsw-alias-border-l4,rgba(127,127,127,.3));font-size:12px;line-height:1.55;white-space:pre-wrap;',
      'box-shadow:var(--dsw-elevation-prominent,0 2px 8px rgba(0,0,0,.3));transition:opacity .3s}',
      '.dss-bubble-err{color:var(--dsw-alias-state-error-primary,#f2b8b8)}',
      '.dss-bubble-ok{color:#4d6bfe}',
      '.dss-auto-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px}.dss-auto-options>.dss-check{margin:0;gap:12px;padding:14px 16px}',
      /* 实时传输行 + 百分比进度条(上传/下载字节与速度) */
      '.dss-tx{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.78));margin-top:4px;white-space:nowrap}',
      '.dss-bar{height:3px;border-radius:2px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.22));overflow:hidden;margin-top:4px;min-width:150px}',
      '.dss-bar-in{height:100%;background:var(--dsw-alias-accent-color,rgba(110,168,254,.85));transition:width .25s}',
      /* 设置分节:对齐原生设置——无框无底色,组间 hairline 分隔 */
      '.dss-wrap{display:flex;flex-direction:column;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary,inherit)}',
      '.dss-sec{display:flex;flex-direction:column;gap:12px;padding:20px 0;border-bottom:.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.22))}',
      '.dss-sec:last-child{border-bottom:none}',
      '.dss-rowline{display:flex;align-items:center;gap:12px}',
      '.dss-rowtext{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}',
      '.dss-h{color:var(--dsw-alias-label-primary,inherit);font-size:14px;font-weight:400;line-height:22px}',
      '.dss-desc{color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.8));font-size:12px;line-height:18px;white-space:pre-wrap;word-break:break-all}',
      '.dss-prog{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary,var(--dsw-alias-label-tertiary,rgba(127,127,127,.8)));font-size:12px;line-height:18px}',
      /* pill 控件:原生设置同款 hairline 圆角胶囊 */
      '.dss-pill{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:none;align-self:flex-start;box-sizing:border-box;width:max-content;max-width:100%;min-height:36px;height:auto;padding:7px 16px;border:1px solid var(--dsw-alias-border-l4,rgba(127,127,127,.4));border-radius:10px;background:var(--dsw-alias-bg-layer-2,Canvas);color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:13px;line-height:20px;white-space:normal;text-align:center;cursor:pointer}',
      '.dss-pill:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14))}',
      '.dss-pill:disabled{opacity:.5;cursor:default}',
      '.dss-recovery-list{display:flex;flex-direction:column;gap:0;padding-top:12px}.dss-recovery-item{display:flex;align-items:center;gap:16px;padding:16px 0;border-bottom:1px solid var(--dsw-alias-border-l2,#ddd)}.dss-recovery-item:last-child{border-bottom:0}.dss-recovery-file{flex:1;min-width:0}.dss-recovery-file .dss-h{overflow-wrap:anywhere}.dss-recovery-path{margin:3px 0}.dss-recovery-item>.dss-pill{align-self:center}@media(max-width:480px){.dss-recovery-item{align-items:flex-start;flex-direction:column;gap:10px}.dss-recovery-item>.dss-pill{align-self:flex-start}}',
      '.dss-recovery-dialog{box-sizing:border-box;position:fixed;--dss-dialog-top:var(--dsh-frame-overlay-top,20px);inset:var(--dss-dialog-top) 16px 16px;width:calc(100vw - 32px);max-width:none;height:calc(100dvh - var(--dss-dialog-top) - 16px);max-height:calc(100dvh - var(--dss-dialog-top) - 16px);margin:0 auto;border:1px solid var(--dsw-alias-border-l2,#888);border-radius:14px;padding:20px;background:var(--dsw-alias-bg-layer-1,Canvas);color:var(--dsw-alias-label-primary,CanvasText);font:14px/1.6 system-ui;overflow:hidden}',
      '.dss-recovery-dialog[open]{display:flex;flex-direction:column;gap:12px}.dss-recovery-dialog::backdrop{background:#0009}.dss-recovery-dialog .dss-desc{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.dss-recovery-dialog .dss-pill{color:inherit}.dss-diff-header{display:flex;align-items:flex-start;gap:16px;justify-content:space-between;flex:none}.dss-diff-header>div{min-width:0}.dss-diff-header h2{font-size:19px;margin:0 0 4px}.dss-diff-header .dss-desc{max-height:64px;overflow:auto}',
      '.dss-comparison{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px}.dss-diff-tools,.dss-diff-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.dss-diff-tools{justify-content:space-between}.dss-diff-grid{flex:1;min-height:100px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);border:1px solid var(--dsw-alias-border-l2,#888);border-radius:8px;overflow:hidden}.dss-diff-side{display:flex;flex-direction:column;min-width:0;min-height:0}.dss-diff-side+section{border-left:1px solid var(--dsw-alias-border-l2,#888)}.dss-diff-title{flex:none;padding:8px 12px;background:var(--dsw-alias-bg-layer-2,ButtonFace);font-size:13px;overflow-wrap:anywhere;min-height:40px}',
      '.dss-diff-pane{flex:1;min-height:0;overflow:scroll;overscroll-behavior:contain;scrollbar-gutter:stable}.dss-diff-lines{width:max-content;min-width:100%;font:13px/24px Consolas,monospace;padding-bottom:12px}.dss-diff-line{height:24px;white-space:pre;padding-right:20px;box-sizing:border-box}.dss-diff-number{display:inline-block;user-select:none;width:48px;text-align:right;padding-right:8px;opacity:.6}.dss-diff-sign{display:inline-block;width:22px;font-weight:bold}.dss-diff-remove{background:light-dark(#ffe1df,#512b31)}.dss-diff-add{background:light-dark(#d9f4e4,#193e30)}.dss-diff-active{box-shadow:inset 0 0 0 2px var(--dsw-alias-accent-color,#4988ea)}.dss-recovery-dialog .dss-tip{padding:8px 12px;margin:0;font-size:13px}.dss-diff-footer{max-height:25vh;overflow:auto;flex:none;font-size:13px}.dss-diff-footer:empty{display:none}.dss-diff-footer .dss-field{margin-top:8px}',
      '@media(max-width:600px){.dss-recovery-dialog{padding:12px}.dss-diff-header h2{font-size:16px}.dss-diff-title{min-height:62px;padding:6px}.dss-diff-number{width:36px}.dss-recovery-badge{white-space:normal}.dss-diff-tools{font-size:13px}}',
      '.dss-select{max-width:100%;padding:6px 10px;border:1px solid var(--dsw-alias-border-l4,rgba(127,127,127,.4));border-radius:8px;background:var(--dsw-alias-bg-layer-2,#fff);color:var(--dsw-alias-label-primary,#222);font:inherit}',
      '.dss-wrap fieldset:disabled{opacity:.65}',
      '.dss-readable-comparison{flex:1;min-height:100px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;overflow:hidden}.dss-readable-side{display:flex;flex-direction:column;min-height:0;min-width:0}.dss-readable-heading{padding:8px 0;font-size:13px;color:var(--dsw-alias-label-secondary,#666)}.dss-readable-scroll{flex:1;min-height:0;overflow:auto;padding:12px 16px;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:12px}.dss-transcript{width:min(100%,748px);margin:auto;display:flex;flex-direction:column;gap:28px;padding:12px 0}.dss-message{display:flex;min-width:0}.dss-message-user{justify-content:flex-end}.dss-message-user>.dss-message-body{max-width:82%;padding:10px 16px;border-radius:var(--dsw-radius-xl,18px);background:var(--dsw-specific-bubble,#edf2fa)}.dss-message-assistant>.dss-message-body{width:100%;min-width:0;line-height:1.75}.dss-readable-text{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;line-height:1.75}.dss-readable-fields dl{margin:0}.dss-readable-field{display:grid;grid-template-columns:minmax(100px,1fr) minmax(0,2fr);gap:16px;padding:12px 0;border-bottom:1px solid var(--dsw-alias-border-l2,#ddd)}.dss-readable-field dt{color:var(--dsw-alias-label-secondary,#666);overflow-wrap:anywhere}.dss-readable-field dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}.dss-readable-projects article{padding:12px 0;border-bottom:1px solid var(--dsw-alias-border-l2,#ddd);overflow-wrap:anywhere}.dss-readable-image{margin:0}.dss-readable-image img{display:block;max-width:100%;max-height:65vh;object-fit:contain}.dss-readable-image figcaption{font-size:12px;color:var(--dsw-alias-label-secondary,#666);margin-top:8px}.dss-file-preview{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:14px;border:1px solid var(--dsw-alias-border-l2,#ddd);border-radius:12px;overflow-wrap:anywhere}.dss-message-body>p:first-child{margin-top:0}.dss-message-body>p:last-child{margin-bottom:0}@media(max-width:650px){.dss-readable-comparison{grid-template-columns:1fr;overflow:auto}.dss-readable-side{min-height:250px}.dss-readable-field{grid-template-columns:1fr;gap:4px}}',
      '.dss-wrap a{color:var(--dsw-alias-accent-color,#3979df)}',
      '.dss-wrap a{text-decoration:underline;text-underline-offset:3px}',
      '.dss-wrap .dss-h{font-size:15px;font-weight:600}',
      '.dss-wrap .dss-desc{font-size:14px;line-height:1.7;color:var(--dsw-alias-label-secondary,inherit);word-break:normal;overflow-wrap:anywhere}',
      '.dss-wrap .dss-err,.dss-wrap .dss-confmeta{font-size:13px;line-height:1.65;overflow-wrap:anywhere}',
      '.dss-field{display:flex;flex-direction:column;gap:6px;margin-top:14px}',
      '.dss-input{box-sizing:border-box;width:100%;padding:9px 12px;border:1px solid var(--dsw-alias-border-l4,#888);border-radius:8px;background:var(--dsw-alias-bg-layer-2,transparent);color:inherit;font:inherit;min-width:0}',
      /* 数字输入(自动同步间隔)只需要窄条,不占满整行 */
      '.dss-input-num{width:88px;flex:none;padding:6px 10px}',
      '.dss-links{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:12px;font-size:14px}',
      '.dss-connection-actions{margin-top:12px}.dss-daily-heading{display:flex;align-items:center;flex-wrap:wrap;gap:12px 20px}.dss-daily-heading .dss-onboarding-title{margin:0}.dss-sidebar-pref{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:14px}.dss-sidebar-pref .dss-err{font-size:12px}',
      '.dss-guide{margin:12px 0;padding:14px 18px;border:1px solid var(--dsw-alias-border-l2,#888);border-radius:12px;line-height:1.7}',
      '.dss-guide ol{margin:8px 0;padding-left:22px}.dss-guide li+li{margin-top:6px}',
      '.dss-onboarding{padding:20px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25));border-radius:16px;background:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.04));margin:8px 0 20px}',
      '.dss-onboarding-title{font-size:20px;line-height:1.4;font-weight:650;margin-bottom:8px}',
      '.dss-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:18px 0}',
      '.dss-step-link{display:flex;align-items:center;gap:8px;padding:10px 8px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25));border-radius:10px;background:transparent;color:inherit;font:inherit;font-size:13px;text-align:left;cursor:pointer}',
      '.dss-step-link[aria-current]{border-color:var(--dsw-alias-accent-color,#3979df);background:var(--dsw-alias-interactive-bg-active,rgba(57,121,223,.1))}',
      '.dss-check{display:flex;align-items:center;gap:8px;margin:10px 0;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:9px;line-height:20px}',
      '.dss-check input{flex:none;width:16px;height:16px;margin:0;accent-color:var(--dsw-alias-accent-color,#3979df)}',
      '.dss-choice{display:flex;flex-direction:column;gap:2px}.dss-choice small{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,inherit)}',
      '.dss-save-state{font-size:12px;min-height:18px;color:var(--dsw-alias-label-secondary,inherit)}',
      '.dss-step-number{display:inline-flex;align-items:center;justify-content:center;flex:none;width:26px;height:26px;border-radius:50%;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));font-size:13px;font-weight:650}',
      '.dss-step-heading{display:flex;align-items:center;gap:10px;margin-bottom:10px}',
      '.dss-primary{background:var(--dsw-alias-accent-color,#3979df);border-color:transparent;color:#fff;font-weight:600}',
      '.dss-wrap .dss-primary:hover{background:var(--dsw-alias-accent-color,#3979df);filter:brightness(.95)}',
      '.dss-tip{margin-top:12px;padding:12px 14px;border-radius:10px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.06))}',
      '.dss-help-group{margin-top:12px;font-weight:600}.dss-help-group+ol{margin-top:4px}',
      '.dss-command{display:block;margin:8px 0;padding:10px 12px;border-radius:8px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.08));font-family:monospace;user-select:text}',
      '.dss-sec[id]{scroll-margin-top:16px}.dss-complete{display:flex;flex-direction:column;gap:10px}',
      '@media(max-width:600px){.dss-steps{grid-template-columns:repeat(2,minmax(0,1fr))}.dss-onboarding{padding:16px}.dss-step-link{min-height:44px}}',
      '.dss-wrap :is(button,input,select,a,summary):focus-visible{outline:2px solid var(--dsw-alias-accent-color,#3979df);outline-offset:3px}',
      '.dss-wrap summary{cursor:pointer;margin:8px 0;font-size:14px}',
      '@media(max-width:480px){.dss-wrap .dss-rowline{flex-wrap:wrap}.dss-wrap .dss-pill{min-height:36px}.dss-wrap .dss-rowtext{flex-basis:100%}}',
      '.dss-restartrow{padding-top:10px;margin-top:2px}',
      /* Shared spacing and intrinsic sizing also apply inside shell dialogs. */
      '.dss-wrap p,.dss-startup-dialog p{margin:0}.dss-stack{display:flex;flex-direction:column;gap:12px;min-width:0}.dss-actions{display:flex;align-items:center;flex-wrap:wrap;gap:12px}.dss-actions>.dss-pill{align-self:center}.dss-backup-row{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 0}.dss-backup-row>span{min-width:0;flex:1 1 240px;overflow-wrap:anywhere}.dss-backup-row>.dss-pill{align-self:center}',
      '.dss-wrap .dss-rowline>.dss-pill{align-self:center}.dss-wrap .dss-rowtext>.dss-pill{margin-top:4px}.dss-wrap details.dss-sec{display:block}.dss-wrap details.dss-sec>summary{margin:0}.dss-wrap details.dss-sec>summary~*{margin-top:12px}.dss-recovery-list{max-height:420px;overflow:auto;overscroll-behavior:contain;padding-right:8px}.dss-field,.dss-tip,.dss-guide{min-width:0}.dss-input{min-height:40px}.dss-command{overflow-wrap:anywhere}.dss-save-state:empty,.dss-feedback:empty{display:none}',
      '.dss-feedback .dss-bubble,.dss-startup-dialog .dss-bubble{position:static;max-width:100%;margin-top:12px;box-shadow:none}.dss-panel{box-sizing:border-box;height:100%;overflow:auto;padding:32px clamp(20px,5vw,64px);background:var(--dsw-alias-bg-layer-1,Canvas)}.dss-panel>.dss-wrap{max-width:1000px;margin:auto}.dss-nav-progress{display:inline-flex;align-items:center;gap:3px}.dss-nav-progress small{font-size:10px;max-width:46px;overflow:hidden;white-space:nowrap}',
      '.dss-recovery-dialog .dss-diff-footer{display:flex;flex-direction:column;gap:10px;max-height:22dvh}.dss-recovery-dialog .dss-diff-grid{min-height:0}.dss-diff-actions{gap:12px}@media(max-width:600px){.dss-recovery-dialog{inset:var(--dss-dialog-top) 8px 8px;width:calc(100vw - 16px);height:calc(100dvh - var(--dss-dialog-top) - 8px);max-height:calc(100dvh - var(--dss-dialog-top) - 8px);border-radius:12px;padding:12px}}',
      '.dss-input{border-color:var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:9px}.dss-wrap :is(button,input,select,a,summary):focus-visible,.dss-recovery-dialog :is(button,input,select,a,summary):focus-visible{outline:2px solid #4d6bfe;outline-offset:3px}',
      /* switch 开关:对齐原生设置(胶囊轨道 + 滑动圆钮) */
      '.dss-switch{position:relative;flex:none;box-sizing:border-box;width:36px;height:20px;border:.5px solid var(--dsw-alias-border-l4,rgba(127,127,127,.45));border-radius:11px;background:rgba(127,127,127,.12);cursor:pointer;transition:background .15s,border-color .15s;padding:0}',
      '.dss-switch-on{background:var(--dsw-alias-interactive-bg-active,rgba(90,160,255,.35));border-color:rgba(90,160,255,.55)}',
      '.dss-switch-knob{position:absolute;top:2.5px;left:2.5px;width:13px;height:13px;border-radius:50%;background:var(--dsw-alias-label-secondary,rgba(127,127,127,.85));transition:left .15s,background .15s}',
      '.dss-switch-on .dss-switch-knob{left:18.5px;background:var(--dsw-alias-label-primary,#fff)}',
      '.dss-err{color:var(--dsw-alias-state-error-primary,#d33);font-size:12px;margin:6px 0;white-space:pre-wrap;word-break:break-all}',
      '.dss-ok{color:var(--dsw-alias-state-success-primary,#9cd29c);font-size:12px;margin:6px 0;white-space:pre-wrap;word-break:break-all}',
      /* 冲突(「双边保留」)行 */
      '.dss-confrow{display:flex;flex-direction:column;gap:4px;padding:8px 0}',
      '.dss-confpath{color:var(--dsw-alias-label-primary,inherit);font-size:12px;word-break:break-all}',
      '.dss-confmeta{color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.7));font-size:11px;word-break:break-all}',
      '.dss-cachehint{color:var(--dsw-alias-state-warn-label,#e6b455)}',
      '.dss-confbtns{display:flex;gap:6px;flex-wrap:wrap}',
      '.dss-confbtn{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 10px;border:.5px solid var(--dsw-alias-border-l4,rgba(127,127,127,.4));border-radius:12px;background:transparent;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '.dss-confbtn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14))}',
      '.dss-confbtn:disabled{opacity:.5;cursor:default}',
      '.dss-confprev{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px;border-top:.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));padding-top:8px}',
      '.dss-confprev .dss-pv{max-height:60dvh;overflow:auto;border:.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:10px;padding:10px;background:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.05))}',
      '.dss-prevhead{font-size:11px;font-weight:500;line-height:16px;color:var(--dsw-alias-label-secondary,rgba(127,127,127,.85));margin-bottom:6px}',
      '.dss-wsbanner{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-top:.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2))}',
      '.dss-wsbanner:first-of-type{border-top:none}',
      '.dss-wsbanner-text{flex:1;min-width:0}',
      '.dss-wsbanner-title{font-size:12px;font-weight:500;line-height:18px;color:var(--dsw-alias-label-primary,inherit)}',
      '.dss-empty{color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.6));font-size:12px;margin:8px 0}',
      /* —— 操作按钮 —— */
      '.dss-btn{display:inline-flex;align-items:center;gap:5px;flex:none;box-sizing:border-box;height:28px;padding:0 12px;border:.5px solid var(--dsw-alias-border-l4,rgba(127,127,127,.4));border-radius:14px;background:transparent;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap;transition:background .12s,border-color .12s,color .12s}',
      '.dss-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14))}',
      '.dss-btn:disabled{opacity:.45;cursor:default;background:transparent}',
      '.dss-btn-del{color:var(--dsw-alias-state-error-primary,#f2b8b8);border-color:rgba(244,120,120,.35)}',
      '.dss-btn-del:hover{background:var(--dsw-alias-interactive-bg-hover-danger,rgba(240,90,90,.16));border-color:rgba(244,120,120,.55)}',
      /* —— 预览面板:消息气泡 —— */
      '.dss-pv{display:flex;flex-direction:column;gap:12px}',
      '.dss-pv-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}',
      '.dss-pv-title{font-size:12px;font-weight:500;line-height:18px;color:var(--dsw-alias-label-primary,inherit);max-width:60%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dss-pv-count{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.75))}',
      '.dss-pv-hint{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.8));padding:2px 0}',
      '.dss-pv-list{display:flex;flex-direction:column;gap:12px}',
      '.dss-msg{display:flex;flex-direction:column;gap:3px}',
      '.dss-msg-role{font-size:10px;line-height:14px;color:var(--dsw-alias-label-tertiary,rgba(127,127,127,.7))}',
      '.dss-msg-text{font-size:12px;line-height:20px;white-space:pre-wrap;word-break:break-word;border-radius:10px;padding:8px 10px;background:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.06));border:.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2))}',
      '.dss-msg-user .dss-msg-text{border-color:rgba(110,168,254,.32)}',
      '.dss-startup-dialog{box-sizing:border-box;width:min(480px,calc(100vw - 32px));max-height:calc(100dvh - 48px);margin:auto;padding:28px;border:1px solid var(--dsw-alias-border-l2,#d9dde3);border-radius:16px;background:var(--dsw-alias-bg-layer-2,Canvas);color:var(--dsw-alias-label-primary,CanvasText);box-shadow:0 16px 64px rgba(0,0,0,.22);font:inherit;line-height:1.65;overflow:auto;overflow-wrap:anywhere;pointer-events:auto}',
      '.dss-startup-dialog::backdrop{background:rgba(15,23,42,.38)}',
      '.dss-startup-dialog h2{margin:0 0 12px;font-size:22px;line-height:1.4}.dss-startup-dialog p{margin:0 0 20px;white-space:pre-wrap}',
      '.dss-startup-actions{display:flex;flex-wrap:wrap;gap:12px}.dss-startup-actions .dss-pill{height:auto;min-height:40px;padding:9px 16px;font-size:14px}',
      '.dss-startup-dialog :is(button,a):focus-visible{outline:2px solid var(--dsw-alias-accent-color,#3979df);outline-offset:3px}',
      '.dss-startup-dialog:focus{outline:none}.dss-startup-dialog .dss-startup-primary{background:#2563eb;border-color:#2563eb;color:#fff}.dss-startup-dialog .dss-startup-primary:hover{background:#1d4ed8;border-color:#1d4ed8;color:#fff}',
      '.dss-startup-kicker{font-size:12px;color:var(--dsw-alias-label-secondary,var(--dsw-alias-text-secondary,#687386));margin-bottom:8px}.dss-startup-dialog h2{margin-bottom:8px}.dss-startup-dialog .dss-startup-desc{margin-bottom:20px;color:var(--dsw-alias-label-secondary,var(--dsw-alias-text-secondary,#687386))}',
      '.dss-startup-panel{box-sizing:border-box;min-width:0;max-width:100%;padding:18px;border:1px solid var(--dsw-alias-border-l2,#d9dde3);border-radius:12px;margin-bottom:18px}.dss-startup-panel strong{display:block;margin-bottom:8px}.dss-startup-panel .dss-tx{font-size:14px;line-height:1.65;color:inherit;white-space:normal;overflow-wrap:anywhere;min-width:0;max-width:100%}.dss-startup-panel .dss-bar{height:8px;margin-top:12px;min-width:0;max-width:100%}.dss-startup-meta{margin-top:12px;font-size:12px;color:var(--dsw-alias-label-secondary,var(--dsw-alias-text-secondary,#687386))}',
      '.dss-startup-dialog details{margin:12px 0;font-size:12px}.dss-startup-dialog summary{cursor:pointer}.dss-startup-dialog details p{margin:10px 0 0}.dss-startup-actions{flex-direction:column}.dss-startup-actions button{width:100%;justify-content:center}',
      '.dss-net{margin:0 0 16px;font-size:13px;line-height:1.65}.dss-net summary{cursor:pointer;display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px}.dss-net summary .dss-link{margin-left:auto}.dss-net-dot{width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-border-l2,#c4c9d4)}.dss-net-dot[data-route=proxy]{background:#16a34a}.dss-net-dot[data-route=direct]{background:#d97706}.dss-net-command{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;margin:8px 0 0}.dss-net-label{font-size:12px;color:var(--dsw-alias-label-secondary,#687386)}.dss-net-command code{min-width:0;font-size:12px;padding:6px 8px;border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--dsw-alias-bg-l2,rgba(127,127,127,.12))}',
      '.dss-issue{padding:12px 0;border-top:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-issue code{display:block;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:6px}.dss-issue .dss-pill{margin-top:8px}',
      '.dss-bar[aria-valuenow]{overflow:hidden}.dss-bar-pending{overflow:hidden;height:8px;background:var(--dsw-alias-border-l2,#d9dde3);border-radius:8px;margin:12px 0}.dss-bar-pending:after{content:"";display:block;width:35%;height:100%;background:#3979df;border-radius:8px;animation:dss-progress-pulse 1.5s ease-in-out infinite alternate}@keyframes dss-progress-pulse{from{transform:translateX(0)}to{transform:translateX(185%)}}@media(prefers-reduced-motion:reduce){.dss-bar-pending:after{animation:none}.dss-bar-in{transition:none}}',
      '.dss-startup-dialog .dss-pill:focus-visible{outline:2px solid #2563eb;outline-offset:3px}.dss-startup-dialog .dss-pill:disabled{background:#e5e7eb;border-color:#d1d5db;color:#4b5563;opacity:1;cursor:wait}',
      /* One hierarchy and separator rule for all full-page settings groups. */
      '.dss-wrap .dss-sec{border-bottom:0}.dss-wrap>.dss-sec+.dss-sec,.dss-wrap>#dss-data-health{border-top:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-wrap .dss-issue-list>*+*{border-top:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-wrap .dss-issue-list>.dss-sec{padding:16px 0}.dss-wrap .dss-issue-list code{white-space:pre-wrap;overflow-wrap:anywhere}',
      /* Action buttons share DeepSeek blue, including buttons in portal dialogs. */
      'button:is(.dss-pill,.dss-btn,.dss-confbtn,.dss-step-link),.dss-startup-dialog button.dss-pill,.dss-recovery-dialog button.dss-pill{background:#4d6bfe;border-color:#4d6bfe;color:#fff;font-weight:600}button:is(.dss-pill,.dss-btn,.dss-confbtn,.dss-step-link):hover,.dss-wrap .dss-primary:hover,.dss-startup-dialog button.dss-pill:hover{background:#4059df;border-color:#4059df;color:#fff;filter:none}button:is(.dss-pill,.dss-btn,.dss-confbtn,.dss-step-link):disabled,.dss-startup-dialog button.dss-pill:disabled{background:#4d6bfe;border-color:#4d6bfe;color:#fff;opacity:.5;cursor:default}.dss-wrap .dss-switch-on{background:#4d6bfe;border-color:#4d6bfe}.dss-wrap .dss-switch-on .dss-switch-knob{background:#fff}.dss-wrap .dss-check input{accent-color:#4d6bfe}',
      '.dss-diff-legend{display:flex;gap:20px;flex-wrap:wrap;font-size:14px;line-height:1.6}.dss-diff-legend strong{font-weight:750;padding:3px 10px;border-radius:6px}.dss-diff-local{color:light-dark(#a52029,#ffb3b8);background:light-dark(#ffe1df,#512b31)}.dss-diff-remote{color:light-dark(#136c39,#8ce0ae);background:light-dark(#d9f4e4,#193e30)}.dss-recovery-dialog .dss-diff-header h2{font-size:20px}.dss-recovery-dialog :is(button,select,[tabindex]):focus-visible{outline:2px solid #4d6bfe;outline-offset:2px}',
      '.dss-recovery-list{max-height:65dvh}.dss-repair-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px;padding-bottom:20px}.dss-repair-heading h1{margin:0;font-size:22px;line-height:1.4;font-weight:650}.dss-grouping-notice h2{margin-bottom:24px}.dss-issue-list details{font-size:13px}.dss-issue-list .dss-sec{min-width:0}.dss-guide:focus{outline:none}@media(max-width:600px){.dss-confprev{grid-template-columns:minmax(0,1fr)}.dss-startup-dialog{padding:20px;max-height:calc(100dvh - 24px)}}',
      '.dss-wrap>.dss-sec{border-top:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-wrap>.dss-sec:first-child{border-top:0}button.dss-step-link[aria-current]{background:#4d6bfe;border-color:#4d6bfe;color:#fff}',
      /* Explicit heading levels keep status text subordinate to setting titles. */
      '.dss-wrap .dss-onboarding-title{font-size:24px;line-height:1.4;font-weight:700}.dss-wrap .dss-section-title{font-size:20px;font-weight:650;line-height:1.5;margin:0}.dss-wrap .dss-card-title{font-size:18px;font-weight:650;line-height:1.5;margin:0}.dss-wrap .dss-subtitle{font-size:16px;font-weight:600;line-height:1.5;margin:0}.dss-wrap>.dss-sec{padding-block:28px;gap:18px}.dss-daily{padding-bottom:24px}.dss-settings-body{display:flex;flex-direction:column;gap:20px}.dss-wrap .dss-setting-card{box-sizing:border-box;min-width:0;padding:22px 24px;border:1px solid var(--dsw-alias-border-l2,#d9dde3);border-radius:12px;margin:0;gap:18px}.dss-setting-card .dss-rowtext{gap:16px}.dss-setting-card>.dss-switch{align-self:flex-start;margin-top:4px}.dss-connection-status{font-size:14px;line-height:1.7;font-weight:500;color:var(--dsw-alias-label-secondary,inherit)}.dss-connection-status:before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#4d6bfe;margin-right:8px;vertical-align:1px}.dss-wrap .dss-subsection-heading{margin-top:24px;padding-top:24px;border-top:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-wrap details.dss-sec>summary>.dss-section-title{display:inline}.dss-utility-card{padding:18px 20px;border:1px solid var(--dsw-alias-border-l2,#d9dde3);border-radius:12px}.dss-wrap .dss-utility-card>summary{font-size:16px;font-weight:600;margin:0}.dss-utility-card[open]>summary{margin-bottom:14px}.dss-utility-card>.dss-desc{margin-top:12px}@media(max-width:600px){.dss-wrap .dss-setting-card{padding:18px 16px}.dss-settings-body{gap:16px}.dss-wrap .dss-utility-card{padding:16px}.dss-wrap .dss-section-title{font-size:20px}}',
      /* Grouped lists: one summary row per group, details folded, a sticky action bar. */
      '.dss-group{border-top:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-group:last-of-type{border-bottom:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-group-row{display:grid;grid-template-columns:20px minmax(0,1fr) auto auto;gap:12px;align-items:center;padding:12px 0}.dss-group-row input{accent-color:#4d6bfe}.dss-group-text{display:flex;flex-direction:column;min-width:0}.dss-group-size{font-size:13px;white-space:nowrap}.dss-group-items{display:flex;flex-direction:column;gap:6px;padding:4px 0 12px 32px}.dss-filter{display:flex;gap:8px;flex-wrap:wrap}.dss-filter button[aria-pressed=true]{border-color:#4d6bfe;color:#4d6bfe}button.dss-link{border:0;background:none;padding:4px;color:#4d6bfe;font:inherit;font-size:13px;cursor:pointer}',
      '.dss-action-bar{position:sticky;bottom:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;margin-top:4px;border:1px solid var(--dsw-alias-border-l2,#d9dde3);border-radius:10px;background:var(--dsw-alias-bg-layer-1,Canvas)}',
      /* Storage overview: one line per kind; dialogs hold the lists. */
      '.dss-storage-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.dss-storage-rows{display:flex;flex-direction:column;margin-top:8px}.dss-storage-row{display:grid;grid-template-columns:7em minmax(0,1fr) auto;gap:12px;align-items:baseline;padding:10px 0;border-top:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-storage-row .dss-err{margin:0}.dss-storage-title{font-weight:600}.dss-confirm-dialog.dss-dialog-wide{width:min(720px,calc(100vw - 32px))}.dss-confirm-dialog .dss-confirm-head{flex:none;max-height:40vh;overflow:auto}.dss-confirm-dialog .dss-confirm-actions{flex:none}.dss-confirm-status{margin-right:auto;align-self:center;font-size:13px;color:var(--dsw-alias-label-secondary,inherit)}.dss-pick{display:flex;align-items:center;gap:8px;padding:6px 0;line-height:20px}.dss-pick input{flex:none;width:16px;height:16px;margin:0;accent-color:#4d6bfe}.dss-pick select{margin-left:auto}.dss-confirm-body .dss-subtitle{margin:12px 0 4px}.dss-confirm-body code{overflow-wrap:anywhere}@media (max-width:480px){.dss-storage-row{grid-template-columns:minmax(0,1fr) auto}.dss-storage-row>.dss-desc,.dss-storage-row>.dss-err{grid-column:1/-1;grid-row:2}}',
      /* Repository usage: a compact table that collapses to two columns on narrow panes. */
      '.dss-usage-table{display:flex;flex-direction:column;font-size:13px}.dss-usage-row{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1.3fr) minmax(0,1fr) 5em;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-usage-row>:not(:first-child){text-align:right;white-space:nowrap}.dss-usage-head{font-weight:600}.dss-history-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:12px 0;padding:12px;border-radius:9px;background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.08))}.dss-history-bar .dss-group-text{flex:1 1 240px}.dss-session-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0 8px}.dss-session-row>.dss-pick{flex:1 1 0;min-width:0}.dss-session-preview{flex:1 0 100%;margin:0 0 8px 24px;padding:8px 12px;border-left:2px solid var(--dsw-alias-border-l2,#d9dde3);font-size:13px}.dss-session-preview p{margin:4px 0;overflow-wrap:anywhere}.dss-steps{margin:0;padding-left:20px}.dss-steps li{margin:6px 0}@media (max-width:480px){.dss-usage-row{grid-template-columns:minmax(0,1fr) auto auto auto;font-size:12px}}',
      '.dss-confirm-dialog{box-sizing:border-box;width:min(520px,calc(100vw - 32px));max-height:min(80dvh,640px);padding:0;border:1px solid var(--dsw-alias-border-l2,#888);border-radius:14px;background:var(--dsw-alias-bg-layer-1,Canvas);color:var(--dsw-alias-label-primary,CanvasText);font:14px/1.6 system-ui;overflow:hidden}.dss-confirm-dialog[open]{display:flex;flex-direction:column}.dss-confirm-dialog::backdrop{background:#0009}.dss-confirm-head{padding:16px 20px 12px;border-bottom:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-confirm-head h2{font-size:17px;margin:0 0 4px}.dss-confirm-body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:8px 20px}.dss-confirm-row{display:flex;justify-content:space-between;gap:12px;padding:6px 0;overflow-wrap:anywhere}.dss-confirm-actions{display:flex;justify-content:flex-end;gap:8px;padding:12px 20px;border-top:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-confirm-dialog button.dss-pill{background:transparent;border-color:var(--dsw-alias-border-l4,rgba(127,127,127,.4));color:inherit;font-weight:500}.dss-confirm-dialog button.dss-primary{background:#4d6bfe;border-color:#4d6bfe;color:#fff}.dss-confirm-dialog button.dss-danger{background:#d93838;border-color:#d93838;color:#fff}',
      '.dss-wrap>.dss-settings-group{padding-top:0}.dss-wrap .dss-setting-card{border:0;border-radius:0;padding:28px 0;gap:20px}.dss-settings-body{gap:0}.dss-settings-body>.dss-setting-card+.dss-setting-card{border-top:1px solid var(--dsw-alias-border-l2,#d9dde3)}.dss-settings-body>.dss-setting-card:last-child{padding-bottom:0}.dss-scope-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px;text-align:left}.dss-scope-fields>.dss-span-all,.dss-scope-fields>.dss-workspace-locations{grid-column:1/-1}.dss-scope-fields>.dss-check{margin:0;gap:12px;padding:14px 16px}.dss-scope-help{margin-top:4px}.dss-scope-fields>.dss-workspace-locations{margin-top:12px;padding:18px 16px}.dss-scope-fields>.dss-subsection-heading{margin-top:12px;padding-top:24px}.dss-wrap .dss-setting-card>.dss-section-title{text-align:left}.dss-scope-fields .dss-choice{gap:4px}.dss-scope-fields .dss-choice small{font-size:13px;line-height:1.6}',
    ].join('\n');
    /* ---------- 同步图标 ---------- */
    function SyncIcon(props) {
      const size = props.size || 16;
      const style = {
        display: 'block',
        width: size,
        height: size,
        flex: 'none',
        aspectRatio: '1 / 1',
        transformBox: 'view-box',
        transformOrigin: '50% 50%',
        ...(props.spin ? { animation: 'dss-spin .9s linear infinite' } : {}),
      };
      return e(
        'svg',
        { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', style, 'aria-hidden': true },
        e('path', {
          d: 'M13.196152423 5A6 6 0 1 0 14 8',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
        }),
        e('path', {
          d: 'M13.196152423 1.8V5h-3.2',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      );
    }
    /* ---------- 同步状态共享(含实时进度轮询) ---------- */
    function fmtElapsed(ms) {
      const s = Math.max(0, Math.round(ms / 100) / 10);
      if (s < 60) return (s % 1 === 0 ? String(s) : s.toFixed(1)) + 's';
      return Math.floor(s / 60) + ' 分 ' + Math.round(s % 60) + ' 秒';
    }
    function fmtSpeed(bps) {
      if (!bps && bps !== 0) return '';
      const m = bps / 1048576;
      if (m >= 1) return m.toFixed(2) + ' MiB/s';
      return (bps / 1024).toFixed(1) + ' KiB/s';
    }
    /* 已用时:独立 1s 走秒(整秒),避免 500ms 轮询重渲染时数字逐帧变化 → 视觉闪动 */
    function ElapsedText(props) {
      const startedAt = props.startedAt;
      const [now, setNow] = useState(Date.now());
      useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
      }, []);
      if (!startedAt) return null;
      return e(
        'span',
        { className: props.className || null },
        (props.prefix || '') + fmtElapsed(Math.floor((now - startedAt) / 1000) * 1000),
      );
    }

    /* 实时传输行:仓库 + 方向 + 字节 + 速度 + 百分比进度条(数据来自 /api/progress 的 transfer,
       由宿主端解析 git --progress 的 stderr 得到) */
    function TransferLine(props) {
      const t = props.t;
      if (!t) return null;
      const dir = t.op === 'push' ? '上传' : '下载';
      const parts = [];
      if (t.label) parts.push(t.label + ':');
      if (t.size != null) parts.push(dir + ' ' + fmtBytes(t.size));
      if (t.speed != null) parts.push(fmtSpeed(t.speed));
      if (t.pct != null) parts.push(t.pct + '%');
      if (t.done != null && t.total != null) parts.push(t.done + ' / ' + t.total + ' 个数据对象');
      const bar =
        t.pct != null
          ? e(
              'div',
              {
                className: 'dss-bar',
                role: 'progressbar',
                'aria-label': dir + '进度（当前步骤）',
                'aria-valuemin': 0,
                'aria-valuemax': 100,
                'aria-valuenow': Math.max(0, Math.min(100, t.pct)),
              },
              e('div', { className: 'dss-bar-in', style: { width: Math.max(0, Math.min(100, t.pct)) + '%' } }),
            )
          : null;
      return e('div', { className: 'dss-tx' }, parts.join(' · '), bar);
    }
    function useSync() {
      const [busy, setBusy] = useState(false);
      const [status, setStatus] = useState(null);
      const [progress, setProgress] = useState(null);
      const [statusError, setStatusError] = useState('');
      const [review, setReview] = useState(null);
      const pollRef = useRef(null);
      const runStartedAt = useRef(0);
      const stopPoll = useCallback(() => {
        if (pollRef.current) {
          clearInterval(pollRef.current);
          pollRef.current = null;
        }
      }, []);
      const startPoll = useCallback(() => {
        stopPoll();
        const tick = () =>
          API.progress()
            .then(setProgress)
            .catch(() => {});
        tick();
        // 1s 轮询:阶段标签/传输条本身有 CSS 过渡,1s 足够跟手;
        // 侧栏按钮与设置分节各有一份 useSync,500ms 时两边合计每秒 4 次请求
        pollRef.current = setInterval(tick, 1000);
      }, [stopPoll]);
      const refresh = useCallback(() => {
        return API.status()
          .then(d => {
            if (!d || !d.ok) throw new Error((d && d.error) || '无法读取同步状态');
            const notice = syncMessagePresentation(d.lastMessage, d.lastOk, d.lastDetail);
            setStatus(notice.current ? { ...d, lastOk: true } : d);
            setStatusError('');
            setReview(d.lastDetail?.needsReview && !d.lastDetail.privacy ? d.lastDetail.review : null);
          })
          .catch(err => setStatusError('无法读取同步状态：' + (err.message || String(err))));
      }, []);
      const run = useCallback(
        async (anchor, approval) => {
          if (busy) return;
          runStartedAt.current = Date.now();
          setBusy(true);
          setProgress(null);
          startPoll();
          try {
            const d = await API.run(approval);
            setReview(d?.detail?.needsReview && !d.detail.privacy ? d.detail.review : null);
            if (d?.detail?.needsReview) {
              bubble(anchor, '等待确认同步预览，请打开“同步”查看并继续。', false);
              return;
            }
            const message = (d && d.error) || (d && d.summary) || '同步完成';
            const notice = syncMessagePresentation(message, d?.ok || d?.detail?.cancelled, {
              ...d?.detail,
              ...(d?.error ? { error: d.error } : {}),
            });
            bubble(anchor, message, notice.ok);
          } catch (err) {
            bubble(anchor, err.message || String(err), false);
          } finally {
            stopPoll();
            setBusy(false);
            refresh();
            API.progress()
              .then(setProgress)
              .catch(() => {});
          }
        },
        [busy, refresh, startPoll, stopPoll],
      );
      useEffect(() => {
        refresh();
        // Also observe automatic syncs and runs started from the other slot.
        const timer = setInterval(() => {
          refresh();
          API.progress()
            .then(setProgress)
            .catch(() => {});
        }, 3000);
        return () => {
          clearInterval(timer);
          stopPoll();
        };
      }, [refresh, stopPoll]);
      // The previous run's finished record can answer before the server starts this one;
      // while this slot is starting a run, time it from the click instead of that old start.
      const current =
        busy && !(progress && progress.running)
          ? { running: true, stage: 'prepare', label: '准备同步…', startedAt: runStartedAt.current }
          : progress;
      return {
        busy: busy || Boolean(progress && progress.running),
        status,
        statusError,
        progress: current,
        refresh,
        run,
        review: review || (status?.lastDetail?.needsReview && !status.lastDetail.privacy ? status.lastDetail.review : null),
      };
    }

    // Shared request for the sidebar and settings; never poll alongside sync progress.
    let updateRequest = null,
      updateRequestExpires = 0;
    const updateShown = new Set();
    function loadUpdate() {
      if (!updateRequest || Date.now() >= updateRequestExpires) {
        updateRequestExpires = Date.now() + 6 * 60 * 60 * 1000;
        updateRequest = API.update()
          .then(data => {
            if (!data || !data.ok) updateRequestExpires = Date.now() + 10 * 60 * 1000;
            return data;
          })
          .catch(() => {
            updateRequestExpires = Date.now() + 10 * 60 * 1000;
            return null;
          });
      }
      return updateRequest;
    }
    function TransferReview({ review, busy, onConfirm }) {
      if (!review) return null;
      return e(
        'div',
        { className: 'dss-review', role: 'region', 'aria-label': '同步预览' },
        e('p', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, review.summary),
        e(
          'div',
          { className: 'dss-actions' },
          e(
            'button',
            {
              type: 'button',
              className: 'dss-pill dss-primary dss-startup-primary',
              disabled: Boolean(busy),
              onClick: () => onConfirm(review.id),
            },
            busy ? '正在继续…' : review.confirmLabel || '确认并继续',
          ),
          // Some previews offer a safe alternative answer, such as restoring instead of deleting.
          ...(review.alternatives || []).map(choice =>
            e(
              'button',
              {
                key: choice.id,
                type: 'button',
                className: 'dss-pill',
                disabled: Boolean(busy),
                onClick: () => onConfirm(choice.id),
              },
              choice.label,
            ),
          ),
        ),
      );
    }
    // Startup has a small snapshot route: do not rescan all sessions to draw a bar.
    function useStartupState() {
      const [snapshot, setSnapshot] = useState(null);
      const [connectionError, setConnectionError] = useState('');
      const pending = useRef(null);
      const refresh = useCallback(() => {
        if (pending.current) return pending.current;
        pending.current = API.startupState()
          .then(d => {
            if (!d?.ok) throw new Error(d?.error || '无法读取同步状态');
            setSnapshot(d);
            setConnectionError('');
          })
          .catch(err => setConnectionError(err.message || '状态连接暂时中断'))
          .finally(() => {
            pending.current = null;
          });
        return pending.current;
      }, []);
      useEffect(() => {
        refresh();
        const timer = setInterval(refresh, 1000);
        return () => clearInterval(timer);
      }, [refresh]);
      return { snapshot, refresh, connectionError };
    }
    function StartupProgress({ progress, phase }) {
      const p = progress || {};
      const [now, setNow] = useState(Date.now());
      useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
      }, []);
      const waiting = p.stage === 'wait-lock';
      const transferring = ['fetch', 'pull', 'push'].includes(p.stage);
      const t = transferring ? p.transfer : null;
      const title =
        phase === 'cancelling'
          ? '正在停止'
          : phase === 'restarting'
            ? '正在重新打开 DSH'
            : waiting
              ? '另一端正在同步'
              : t?.op === 'push'
                ? '正在上传本机变化'
                : t
                  ? '正在下载其他电脑的数据'
                  : p.stage === 'verify'
                    ? '正在连接同步仓库'
                    : transferring
                      ? '正在获取同步数据'
                      : '正在核对本机与远端变化';
      const quiet = now - (t?.at || p.at || p.startedAt || now) > 20000;
      return e(
        'div',
        { className: 'dss-startup-panel' },
        e('strong', { role: 'status' }, title),
        t ? e(TransferLine, { t }) : null,
        t?.pct == null
          ? e('div', {
              className: 'dss-bar-pending',
              role: 'progressbar',
              'aria-label': title,
              'aria-valuetext': '进行中，当前步骤无法计算百分比',
            })
          : null,
        !t || t.pct === 100
          ? e(
              'div',
              { className: 'dss-startup-meta' },
              waiting ? '正在等待另一端完成同步。' : t?.pct === 100 ? '正在校验收到的数据。' : p.label || '正在检查…',
            )
          : null,
        quiet ? e('div', { className: 'dss-startup-meta', role: 'status' }, '20 秒未收到新进度。') : null,
        p.startedAt
          ? e('div', { className: 'dss-startup-meta' }, e(ElapsedText, { startedAt: p.startedAt, prefix: '本轮已用时 ' }))
          : null,
      );
    }
    function SyncIssues({ issues, detail }) {
      const [copied, setCopied] = useState('');
      if (!issues?.length) return null;
      const copy = async issue => {
        try {
          await navigator.clipboard.writeText(issue.location || issue.file);
          setCopied(issue.location || issue.file);
        } catch {
          setCopied('复制失败，请选中文件位置复制。');
        }
      };
      return e(
        'div',
        { className: 'dss-startup-panel dss-issues', role: 'region', 'aria-label': '同步问题详情' },
        e('strong', null, '问题详情 · ' + issues.length + ' 项'),
        ...issues.map((issue, index) =>
          e(
            'div',
            { className: 'dss-issue', key: index },
            e('b', null, (issue.scope || '同步') + (issue.category ? ' · ' + issue.category : '')),
            e('div', null, issue.reason),
            issue.file
              ? e('code', null, issue.file + (issue.lines?.length ? ' · 第 ' + issue.lines.join('、') + ' 行' : ''))
              : null,
            e('div', { className: 'dss-startup-meta' }, issue.action),
            issue.detail?.length
              ? e(
                  'details',
                  null,
                  e('summary', null, 'Git 原文' + (issue.code ? ' · ' + issue.code : '')),
                  e(
                    'code',
                    { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } },
                    issue.detail.join(String.fromCharCode(10)),
                  ),
                )
              : null,
            issue.location
              ? e(
                  'details',
                  null,
                  e('summary', null, '文件位置'),
                  e('code', null, issue.location),
                  e(
                    'button',
                    { type: 'button', className: 'dss-pill', onClick: () => copy(issue) },
                    copied === (issue.location || issue.file) ? '已复制位置' : '复制位置',
                  ),
                )
              : null,
          ),
        ),
        copied.startsWith('复制失败') ? e('div', { role: 'status' }, copied) : null,
        detail
          ? e(
              'details',
              { 'data-sync-technical': true },
              e('summary', null, '查看技术记录'),
              e(
                'pre',
                { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '12px' } },
                lastDetailText(detail),
              ),
            )
          : null,
      );
    }
    const sendBlockListeners = new Set();
    function showSendBlock(state) {
      for (const update of sendBlockListeners) update({ ...state, ready: false });
    }
    function installSendProtection(conversation) {
      if (typeof conversation?.sendSession !== 'function') return () => {};
      const original = conversation.sendSession;
      async function guardedSend(session, ...args) {
        let state;
        try {
          state = await API.maySend(session.sessionId);
        } catch (error) {
          state = { allowed: false, message: error.message + '，消息未发送。输入内容和附件已保留。' };
        }
        if (state.ok !== true || !state.allowed) {
          showSendBlock({ sessionId: session.sessionId, message: state.message || '这条会话尚未完成同步，消息未发送。' });
          return { kind: 'error', text: state.message || '同步完成后请再次发送。' };
        }
        const outcome = await original.call(this, session, ...args);
        // The host repeats the check at admission, so a concurrent import cannot
        // slip between preflight and prompt. A rejection restores the same draft.
        if (outcome?.kind === 'error') {
          try {
            const latest = await API.maySend(session.sessionId);
            if (!latest.allowed) showSendBlock({ ...latest, sessionId: session.sessionId });
          } catch {}
        }
        return outcome;
      }
      conversation.sendSession = guardedSend;
      return () => {
        if (conversation.sendSession === guardedSend) conversation.sendSession = original;
      };
    }
    function StartupSyncOverlay() {
      const { snapshot, refresh, connectionError } = useStartupState();
      const [attempt, setAttempt] = useState(null);
      const [feedback, setFeedback] = useState('');
      const [actionPending, setActionPending] = useState(false);
      const dialog = useRef(null);
      const s = snapshot?.startup;
      useEffect(() => {
        sendBlockListeners.add(setAttempt);
        return () => sendBlockListeners.delete(setAttempt);
      }, []);
      useEffect(() => {
        if (!attempt?.sessionId) return;
        let alive = true;
        const check = () =>
          API.maySend(attempt.sessionId)
            .then(state => {
              if (alive)
                setAttempt(previous =>
                  previous && previous.sessionId === attempt.sessionId
                    ? { ...previous, ready: state.ok === true && state.allowed === true }
                    : previous,
                );
            })
            .catch(() => {});
        check();
        const timer = setInterval(check, 1000);
        return () => {
          alive = false;
          clearInterval(timer);
        };
      }, [attempt?.sessionId]);
      useEffect(() => {
        if (!attempt || typeof document === 'undefined' || !dialog.current) return;
        const panel = dialog.current,
          previous = document.activeElement;
        if (!panel.open) panel.showModal();
        return () => {
          if (panel.open) panel.close();
          previous?.focus?.();
        };
      }, [Boolean(attempt)]);
      if (!attempt)
        return e(UpdateNotice, {
          startup: true,
          busy: !snapshot || Boolean(connectionError) || snapshot.progress?.running === true || s?.phase === 'running',
        });
      const retry = async () => {
        setActionPending(true);
        try {
          const result = await API.startup('retry');
          setFeedback(result.error || '');
          await refresh();
        } catch (error) {
          setFeedback(error.message);
        } finally {
          setActionPending(false);
        }
      };
      return e(
        'dialog',
        {
          className: 'dss-startup-dialog',
          ref: dialog,
          tabIndex: -1,
          role: 'dialog',
          'aria-modal': true,
          'aria-label': '发送前同步检查',
          onCancel: () => setAttempt(null),
          onKeyDown: event => event.stopPropagation(),
        },
        e('div', { className: 'dss-startup-kicker' }, 'ChatSync · 发送前检查'),
        e('h2', null, attempt.ready ? '这条会话已完成同步' : '这条会话还不能发送'),
        e('p', { role: 'status' }, attempt.ready ? '请先查看最新对话，再次发送。输入内容和附件已保留。' : attempt.message),
        !attempt.ready && s?.phase === 'running'
          ? e(StartupProgress, { progress: snapshot.progress, phase: s.phase })
          : null,
        !attempt.ready && s?.issues?.length ? e(SyncIssues, { issues: s.issues, detail: s.detail }) : null,
        !attempt.ready && s?.phase === 'pending'
          ? e('p', null, '这条会话正在使用中。可先使用新会话，重新打开 DSH 后继续同步旧会话。')
          : null,
        connectionError || feedback ? e('p', { role: 'alert' }, feedback || '状态连接暂时中断，正在重连。') : null,
        e(
          'div',
          { className: 'dss-startup-actions' },
          e(
            'button',
            { type: 'button', className: 'dss-pill dss-startup-primary', onClick: () => setAttempt(null) },
            attempt.ready ? '返回会话，查看更新' : '返回编辑',
          ),
          !attempt.ready && s?.phase !== 'running'
            ? e(
                'button',
                { type: 'button', className: 'dss-pill', disabled: actionPending, onClick: retry },
                actionPending ? '正在重试…' : '重试同步',
              )
            : null,
        ),
      );
    }

    /* Global startup reminder; settings retain a separate, expandable update entry. */
    function UpdateNotice(props) {
      const [data, setData] = useState(null);
      const [visible, setVisible] = useState(false);
      const [pos, setPos] = useState(null);
      const [feedback, setFeedback] = useState('');
      const [copyFailed, setCopyFailed] = useState(false);
      useEffect(() => {
        let live = true;
        loadUpdate().then(result => {
          if (!live || !result || !result.ok || !result.available) return;
          setData(result);
          const key = 'dss-update-seen-' + result.hostKind + '-' + result.latestVersion;
          let seen = updateShown.has(key);
          try {
            seen = seen || window.localStorage.getItem(key) === '1';
          } catch {
            /* in-memory fallback */
          }
          setVisible(!props.startup || !seen);
        });
        return () => {
          live = false;
        };
      }, []);
      useEffect(() => {
        if (!props.startup || !visible || !data || props.busy) return;
        const position = () => {
          const anchor = props.anchorRef && props.anchorRef.current;
          if (anchor?.getBoundingClientRect) {
            const r = anchor.getBoundingClientRect();
            const bottom = Math.min(window.innerHeight - 80, Math.max(12, window.innerHeight - r.top + 10));
            setPos({
              left: Math.max(12, Math.min(r.left, window.innerWidth - 376)),
              bottom,
              maxHeight: Math.max(60, window.innerHeight - bottom - 12),
            });
          } else {
            // The native sidebar no longer has the old footer button to anchor to.
            setPos({ right: 16, top: 56, maxHeight: Math.max(60, window.innerHeight - 72) });
          }
          const key = 'dss-update-seen-' + data.hostKind + '-' + data.latestVersion;
          updateShown.add(key);
          try {
            window.localStorage.setItem(key, '1');
          } catch {
            /* in-memory fallback */
          }
        };
        position();
        window.addEventListener('resize', position);
        return () => window.removeEventListener('resize', position);
      }, [visible, data, props.busy]);
      if (!visible || !data || (props.startup && (props.busy || !pos))) return null;
      const notes = data.notes || '此版本的更新说明暂时无法读取，请查看完整更新内容。';
      // Plain text only: remote Markdown is never injected as HTML.
      const excerpt = notes
        .replace(/^#+\s+.*$/gm, '')
        .replace(/\*\*/g, '')
        .trim();
      const onWindows = data.platform === undefined || data.platform === 'win32';
      const shellName = onWindows ? ' PowerShell ' : '“终端”';
      const updateStep =
        data.hostKind === 'desktop'
          ? '执行前先完全退出桌面应用（' + (onWindows ? '含托盘' : '按 Command+Q') + '），更新后重新打开。'
          : '更新后重新启动 DSH。';
      const copy = async () => {
        try {
          await window.navigator.clipboard.writeText(data.command);
          setCopyFailed(false);
          setFeedback('已复制更新代码，请打开' + shellName + '粘贴并按回车。' + updateStep);
        } catch {
          setCopyFailed(true);
          setFeedback('复制失败，请手动复制下方代码，到' + shellName + '粘贴执行。' + updateStep);
        }
      };
      const content = e(
        'div',
        null,
        e('div', { className: 'dss-update-notes' }, props.startup ? excerpt.slice(0, 420) : excerpt),
        e(
          'div',
          { className: 'dss-update-actions' },
          e('button', { type: 'button', className: 'dss-btn', onClick: copy }, '复制更新代码'),
          e('a', { href: data.releaseUrl, target: '_blank', rel: 'noopener noreferrer' }, '完整更新内容'),
        ),
        feedback
          ? e(
              'div',
              { className: 'dss-update-feedback', role: 'status' },
              feedback,
              copyFailed ? e('pre', null, data.command) : null,
            )
          : null,
      );
      return e(
        'aside',
        {
          className: 'dss-update' + (props.startup ? ' dss-update-popup' : ''),
          style: props.startup ? pos : { marginBottom: '16px' },
          'aria-label': 'ChatSync 更新提醒',
          onKeyDown: event => {
            if (props.startup && event.key === 'Escape') setVisible(false);
          },
        },
        props.startup
          ? e(
              'div',
              null,
              e(
                'div',
                { className: 'dss-update-heading' },
                e('h2', null, 'ChatSync 有新版本 · ' + data.latestVersion),
                e(
                  'button',
                  {
                    type: 'button',
                    className: 'dss-update-close',
                    'aria-label': '关闭更新提醒',
                    onClick: () => setVisible(false),
                  },
                  e('span', { className: 'dss-close-mark', 'aria-hidden': true }),
                ),
              ),
              content,
            )
          : e('details', null, e('summary', null, 'ChatSync 有新版本 · ' + data.latestVersion + ' · 查看更新'), content),
      );
    }
    /* ---------- 侧栏入口与页面 ---------- */
    let sidebarBinding = null,
      sidebarLoad = null;
    let sidebarState = { value: null, loading: false, saving: false, error: '' };
    const sidebarListeners = new Set();
    function publishSidebarState(patch) {
      sidebarState = { ...sidebarState, ...patch };
      for (const listener of sidebarListeners) listener(sidebarState);
    }
    function acceptSidebarConfig(data) {
      if (!data?.ok || !data.config) throw new Error(data?.error || '无法读取侧边栏设置');
      const value = data.config.showSidebarSync !== false;
      sidebarBinding?.(value);
      publishSidebarState({ value });
      return value;
    }
    function loadSidebarPreference() {
      if (sidebarLoad) return sidebarLoad;
      publishSidebarState({ loading: true, error: '' });
      sidebarLoad = API.config()
        .then(acceptSidebarConfig)
        .catch(error => {
          if (sidebarState.value === null) sidebarBinding?.(true);
          publishSidebarState({ error: error.message || '无法读取侧边栏设置' });
        })
        .finally(() => {
          sidebarLoad = null;
          publishSidebarState({ loading: false });
        });
      return sidebarLoad;
    }
    function useSidebarPreference() {
      const [state, setState] = useState(sidebarState);
      useEffect(() => {
        sidebarListeners.add(setState);
        setState(sidebarState);
        if (sidebarState.value === null) loadSidebarPreference();
        return () => sidebarListeners.delete(setState);
      }, []);
      return state;
    }
    async function toggleSidebarPreference() {
      if (sidebarState.value === null || sidebarState.saving) return;
      const next = !sidebarState.value;
      publishSidebarState({ saving: true, error: '' });
      try {
        const actual = acceptSidebarConfig(await API.saveConfig({ showSidebarSync: next }));
        if (actual !== next) publishSidebarState({ error: '受宿主设置限制，已显示实际选择。' });
      } catch (error) {
        try {
          acceptSidebarConfig(await API.config());
          publishSidebarState({ error: error.message || '保存失败，请重试' });
        } catch {
          publishSidebarState({ value: null, error: '保存状态未知，请重新读取。' });
        }
      } finally {
        publishSidebarState({ saving: false });
      }
    }
    function SidebarVisibilityProvider() {
      useSidebarPreference();
      return null;
    }
    function SidebarVisibilityToggle() {
      const state = useSidebarPreference();
      return e(
        'div',
        { className: 'dss-sidebar-pref' },
        e('span', null, '侧边栏显示同步'),
        e(
          'button',
          {
            type: 'button',
            role: 'switch',
            'aria-label': '在侧边栏显示同步',
            'aria-checked': state.value === true,
            'aria-busy': state.loading || state.saving,
            disabled: state.value === null || state.saving,
            className: 'dss-switch' + (state.value === true ? ' dss-switch-on' : ''),
            onClick: toggleSidebarPreference,
          },
          e('span', { className: 'dss-switch-knob' }),
        ),
        state.error ? e('span', { role: 'alert', className: 'dss-err' }, state.error) : null,
        state.value === null && state.error
          ? e(
              'button',
              { type: 'button', className: 'dss-pill', disabled: state.loading, onClick: loadSidebarPreference },
              '重新读取',
            )
          : null,
      );
    }

    function SidebarSyncIcon(props = {}) {
      const { busy, progress, status } = useSync();
      const title = busy ? progress?.label || '同步中…' : status?.lastOk === false ? '同步需要处理，点击查看' : '打开同步';
      return e(
        'span',
        { className: 'dss-nav-progress', title, 'aria-label': title },
        e(SyncIcon, { spin: busy, size: props.size || 16 }),
      );
    }
    function SyncPanel() {
      return e('div', { className: 'dss-panel' }, e(Section));
    }
    let repairNavigation = null,
      repairRequest = { mode: 'all', sequence: 0 };
    const repairListeners = new Set();
    function openRepairPage(request = {}) {
      if (!repairNavigation) throw new Error('处理页面尚未就绪，请稍后重试');
      repairRequest = { ...request, sequence: repairRequest.sequence + 1 };
      repairNavigation.selectPanel('dsh-sync-repair');
      for (const listener of repairListeners) listener(repairRequest);
    }
    function RepairPage() {
      const [request, setRequest] = useState(repairRequest);
      const { busy, refresh } = useSync();
      useEffect(() => {
        repairListeners.add(setRequest);
        return () => repairListeners.delete(setRequest);
      }, []);
      const grouping = request.mode === 'grouping';
      return e(
        'main',
        {
          id: 'dss-repair-page',
          className: 'dss-panel',
          'aria-label': grouping ? '处理未分组会话' : '修复会话问题（实验性）',
        },
        e(
          'div',
          { className: 'dss-wrap' },
          e('style', null, STYLE),
          e(
            'header',
            { className: 'dss-repair-heading' },
            e('h1', null, grouping ? '处理未分组会话' : '修复会话问题（实验性）'),
            e(
              'button',
              { type: 'button', className: 'dss-pill', onClick: () => repairNavigation.selectPanel('dsh-sync') },
              '返回同步',
            ),
          ),
          e(DataHealth, {
            key: request.sequence,
            expanded: true,
            grouping,
            initialIssueKey: request.initialIssueKey,
            busy,
            onVerified: refresh,
          }),
        ),
      );
    }

    function recoveryFileInfo(record) {
      const file = record.path.replace(/\\/g, '/');
      if (typeof record.sessionTitle === 'string')
        return {
          name:
            '会话「' +
            (record.sessionTitle || '未命名') +
            '」' +
            (/^storages\/session_projcache\//.test(file) ? '的列表信息' : ''),
          location: '',
        };
      const project = record.kind === 'ws' || record.kind === 'restore-backup';
      const title =
        record.guide?.title ||
        (/^storages\/sync-meta\/.+\.vmap\.json$/.test(file) ? '同步内部账本' : project ? '项目文件' : '用途待确认');
      return {
        name: file.split('/').pop() + '（' + title + '）',
        location: '文件地址：' + (project ? file : '.dsh/' + file),
      };
    }
    /* ---------- 设置分节:同步状态卡(只读状态 + 立即同步) ---------- */
    /* 字节数 → 可读文本(与宿主端 humanSize 同规则) */
    function fmtBytes(b) {
      if (!b && b !== 0) return '';
      const abs = Math.abs(b);
      if (abs >= 1024 ** 3) return (b / 1024 ** 3).toFixed(2) + ' GiB';
      if (abs >= 1024 ** 2) return (b / 1024 ** 2).toFixed(2) + ' MiB';
      if (abs >= 1024) return (b / 1024).toFixed(1) + ' KiB';
      return b + ' B';
    }
    /* 把上次结果(含错误明细)渲染成一段可排障的文本 */
    function lastDetailText(lastDetail) {
      if (!lastDetail) return '';
      const lines = [];
      for (const report of lastDetail.privacyReports?.length
        ? lastDetail.privacyReports
        : lastDetail.privacy
          ? [lastDetail.privacy]
          : [])
        for (const finding of report.findings || [])
          lines.push('可能含密钥（已上传）: ' + finding.file + ' · ' + finding.reasons.join('、'));
      for (const item of lastDetail.skippedLarge || [])
        lines.push('未同步（' + (item.reason || '超过 ' + item.limit) + '）: ' + item.file + ' · ' + fmtBytes(item.size));
      const act = [];
      if (lastDetail.committed) act.push('提交');
      if (lastDetail.pushed) act.push('推送');
      if (lastDetail.pulled && lastDetail.pulled !== 'reset') act.push('拉取(' + lastDetail.pulled + ')');
      if (lastDetail.pulled === 'reset') act.push('整体取回');
      if (act.length) lines.push('本次动作: ' + act.join(' / '));
      if (lastDetail.durationMs != null) lines.push('耗时: ' + (lastDetail.durationMs / 1000).toFixed(1) + 's');
      const transfers = lastDetail.transfers || [];
      for (const [op, label] of [
        ['push', '上传'],
        ['fetch', '下载'],
      ]) {
        const bytes = transfers
          .filter(t => (op === 'push' ? t.op === 'push' : t.op !== 'push'))
          .reduce((sum, t) => sum + (t.size || 0), 0);
        if (bytes) lines.push(label + ': ' + fmtBytes(bytes));
      }
      if (lastDetail.repoSize != null) lines.push('本机同步副本（含历史）: ' + fmtBytes(lastDetail.repoSize));
      if (lastDetail.skipped) lines.push('跳过: ' + lastDetail.skipped);
      for (const w of lastDetail.sessionWarnings || [])
        lines.push(
          '会话未混合合并: ' +
            w.path +
            '；当前保留' +
            (w.kept === 'remote' ? '远端' : '本机') +
            '；本机原件 ' +
            w.localHead +
            '；远端原件 ' +
            w.remoteHead,
        );
      for (const w of lastDetail.sessionDeferred || []) lines.push('会话等待应用: ' + w.hint + '；' + w.file);
      for (const warning of lastDetail.scopeWarnings || []) lines.push(warning);
      if (lastDetail.settingsPause) lines.push(lastDetail.settingsPause);
      if (lastDetail.backupBranch)
        lines.push(
          '备份分支: ' +
            lastDetail.backupBranch +
            (lastDetail.backupPushed === true ? '（已上传）' : '（仅在本机，上传失败）'),
        );
      if (lastDetail.failure) {
        lines.push('会话与设置同步失败（' + lastDetail.failure.title + '）: ' + lastDetail.failure.reason);
        for (const line of lastDetail.failure.detail || []) lines.push('  Git: ' + line);
      } else if (lastDetail.error)
        lines.push(
          (lastDetail.dataVerificationPending || lastDetail.dataRepairQueued ? '待处理: ' : '会话与设置同步失败: ') +
            lastDetail.error,
        );
      if (lastDetail.workspaces) {
        const w = lastDetail.workspaces;
        for (const b of w.backups || [])
          lines.push('工作区 ' + b.id + ' 备份分支: ' + b.branch + (b.pushed ? '（已上传）' : '（仅在本机，上传失败）'));
        if (w.total)
          lines.push(
            '工作区: 共 ' +
              w.total +
              ',已同步 ' +
              (w.synced || 0) +
              ',推送 ' +
              (w.pushed || 0) +
              ',拉取 ' +
              (w.pulled || 0) +
              (w.skipped ? ',跳过 ' + w.skipped : ''),
          );
        if (w.errors && w.errors.length) {
          lines.push('工作区失败(' + w.errors.length + '):');
          for (const err of w.errors) lines.push('  - ' + (err.title || err.id || '?') + ': ' + (err.error || '未知错误'));
        }
      }
      if (lastDetail.conflictCopies && lastDetail.conflictCopies.length) {
        lines.push('遗留冲突副本(' + lastDetail.conflictCopies.length + ') 待清理:');
        for (const c of lastDetail.conflictCopies) {
          lines.push(
            '  - ' +
              (c.kind === 'ws' ? '[工作区' + (c.id || '?') + '] ' : '') +
              c.path +
              (c.copy ? '\n      远端版本: ' + c.copy : ''),
          );
        }
      }
      return lines.join('\n');
    }

    /* 常用偏好复用已有配置 API；保存后由宿主重建自动调度，无需重启。 */
    const DOCS = 'https://github.com/dpskk2/dsh-chatsync/blob/main/docs/';
    function helpLink(label, href) {
      return e('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label);
    }
    function stepHeading(number, title) {
      return e(
        'div',
        { className: 'dss-step-heading' },
        e('span', { className: 'dss-step-number', 'aria-hidden': true }, number),
        e('div', { className: 'dss-h' }, title),
      );
    }
    // The host's modal scroll lock can cancel native-dialog wheel defaults. Handle
    // scrolling inside our dialog, including text descendants and nested lists.
    function scrollDialogWheel(event, root) {
      if (event.ctrlKey) return; // Keep browser zoom available.
      const unit = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? root.clientHeight : 1;
      const dx = event.deltaX * unit,
        dy = event.deltaY * unit;
      for (
        let node = event.target?.nodeType === 3 ? event.target.parentElement : event.target;
        node;
        node = node.parentElement
      ) {
        const style = getComputedStyle(node);
        const x = /(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth;
        const y = /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight;
        const canX = x && dx && (dx < 0 ? node.scrollLeft > 0 : node.scrollLeft < node.scrollWidth - node.clientWidth);
        const canY = y && dy && (dy < 0 ? node.scrollTop > 0 : node.scrollTop < node.scrollHeight - node.clientHeight);
        if (canX || canY) {
          if (canX) node.scrollLeft += dx;
          if (canY) node.scrollTop += dy;
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (node === root) break;
      }
    }
    function useDialogWheel(ref) {
      useEffect(() => {
        const root = ref.current;
        const wheel = event => scrollDialogWheel(event, root);
        root?.addEventListener?.('wheel', wheel, { passive: false });
        return () => root?.removeEventListener?.('wheel', wheel);
      }, []);
    }
    function ConnectionSettings({ busy, onSaved, remote, branch, setup = false }) {
      const [config, setConfig] = useState(null);
      const [draft, setDraft] = useState('');
      const [editing, setEditing] = useState(false);
      const [error, setError] = useState('');
      const [message, setMessage] = useState('');
      const [saving, setSaving] = useState(false);
      const [attempt, setAttempt] = useState(0);
      const dirty = useRef(false);
      const savingRef = useRef(false);
      useEffect(() => {
        if (dirty.current) return;
        let alive = true;
        setError('');
        API.config()
          .then(d => {
            if (!d || !d.ok || !d.config) throw new Error((d && d.error) || '无法读取仓库配置');
            if (alive && !dirty.current) {
              setConfig(d.config);
              setDraft(d.config.remote || '');
            }
          })
          .catch(err => {
            if (alive) setError(err.message || String(err));
          });
        return () => {
          alive = false;
        };
      }, [attempt, remote, branch]);
      const startEditing = () => {
        if (busy || savingRef.current) return;
        dirty.current = true;
        setDraft(config.remote || '');
        setEditing(true);
        setError('');
        setMessage('');
      };
      const cancel = () => {
        if (savingRef.current) return;
        dirty.current = false;
        setEditing(false);
        setError('');
        setDraft(config.remote || '');
        setAttempt(attempt + 1);
      };
      const save = async event => {
        event.preventDefault();
        if (!config || savingRef.current || busy || (config.remote && !editing)) return;
        savingRef.current = true;
        setSaving(true);
        setMessage('');
        setError('');
        try {
          const d = await API.saveConnection({ remote: draft.trim(), expectedRemote: config.remote || '' });
          if (!d || !d.ok || !d.config) throw new Error((d && d.error) || '保存失败，请重试');
          setConfig(d.config);
          setDraft(d.config.remote || '');
          setEditing(false);
          dirty.current = false;
          setMessage(
            d.hint ||
              (d.config.remote ? '已验证并保存同步仓库。' : '已使用默认仓库；首次同步时自动创建或复用 dsh-sync 私有仓库。'),
          );
          let ready = true;
          if (!d.config.remote) {
            // The default backup connects on the first sync; check gh now so problems show immediately.
            setMessage('已使用默认仓库，正在检查 GitHub 登录…');
            const check = await API.checkConnection().catch(err => ({ ok: false, message: err.message || String(err) }));
            ready = Boolean(check && check.ok);
            if (ready) setMessage(check.message);
            else {
              setMessage('已使用默认仓库。');
              setError((check && check.message) || '无法检查 GitHub 登录，请稍后重试。');
            }
          }
          // In setup, stay on this step when the check failed, so the reason stays visible.
          if (onSaved && (ready || !setup)) onSaved();
        } catch (err) {
          setError(err.message || String(err));
        } finally {
          savingRef.current = false;
          setSaving(false);
        }
      };
      const showForm = config && editing;
      const parsedLink = config?.remoteWeb || null;
      return e(
        'form',
        { className: 'dss-sec dss-setting-card', id: 'dss-connect', tabIndex: -1, onSubmit: save },
        setup ? stepHeading(1, '设置同步仓库') : e('h2', { className: 'dss-section-title' }, '同步仓库'),
        !config && !error ? e('div', { className: 'dss-desc' }, '正在读取连接设置…') : null,
        error ? e('div', { className: 'dss-err', role: 'alert' }, error) : null,
        !config && error
          ? e('button', { type: 'button', className: 'dss-pill', onClick: () => setAttempt(attempt + 1) }, '重新读取')
          : null,
        config && !showForm
          ? e(
              'div',
              null,
              e(
                'div',
                { className: 'dss-connection-status' },
                config.remote ? (parsedLink ? '已连接同步仓库' : '请更换同步仓库') : '使用默认仓库',
              ),
              !config.remote
                ? e(
                    'div',
                    { className: 'dss-desc' },
                    '首次同步时，自动创建或复用当前 GitHub 账号下的 dsh-sync 私有仓库。想放在 Gitee、GitLab 等其他托管站，点「使用其他仓库」。',
                  )
                : parsedLink
                  ? null
                  : e(
                      'div',
                      { className: 'dss-err', role: 'alert' },
                      '现有地址不受支持，请更换为私有 Git 仓库的 HTTPS 或 SSH 地址。',
                    ),
              e(
                'div',
                { className: 'dss-actions dss-connection-actions' },
                !config.remote
                  ? e(
                      'button',
                      { type: 'submit', className: 'dss-pill', disabled: busy || saving },
                      saving ? '正在保存…' : setup ? '使用默认仓库并继续' : '使用默认仓库',
                    )
                  : null,
                e(
                  'button',
                  { type: 'button', className: 'dss-pill', disabled: busy || saving, onClick: startEditing },
                  config.remote ? '更换同步仓库' : '使用其他仓库',
                ),
                setup && config.remote
                  ? e(
                      'button',
                      { type: 'button', className: 'dss-pill', disabled: busy || saving, onClick: () => onSaved?.() },
                      '继续选择内容',
                    )
                  : null,
              ),
              parsedLink
                ? e(
                    'nav',
                    { className: 'dss-links', 'aria-label': '同步仓库' },
                    helpLink('在 ' + parsedLink.label + ' 查看仓库', parsedLink.url),
                  )
                : null,
            )
          : null,
        showForm
          ? e(
              'fieldset',
              { disabled: saving || busy, style: { border: 0, margin: 0, padding: 0, minWidth: 0 } },
              e(
                'div',
                { className: 'dss-desc' },
                '默认使用当前 GitHub 账号下的 dsh-sync 私有仓库，首次同步时自动创建或复用。',
              ),
              e(
                'label',
                { className: 'dss-field' },
                '自定义仓库地址（可选）',
                e('input', {
                  className: 'dss-input',
                  type: 'text',
                  value: draft,
                  placeholder: '例如 https://gitee.com/用户名/dsh-sync.git 或 git@gitee.com:用户名/dsh-sync.git',
                  autoComplete: 'off',
                  spellCheck: false,
                  onChange: ev => {
                    dirty.current = true;
                    setDraft(ev.target.value);
                    setMessage('');
                    setError('');
                  },
                }),
              ),
              e(
                'div',
                { className: 'dss-desc' },
                '先在托管站网页创建空的私有仓库（不要勾选用 README 初始化），再填写地址。支持 GitHub、Gitee、GitLab 等的 HTTPS 或 SSH 地址；保存时检查仓库是否私有，以及这台电脑能否读取。',
              ),
              editing ? e('div', { className: 'dss-desc' }, '留空并保存可改用默认仓库。原仓库中的内容会保留。') : null,
              e(
                'div',
                { className: 'dss-actions dss-connection-actions' },
                e(
                  'button',
                  { type: 'submit', className: 'dss-pill dss-primary' },
                  saving ? '正在检查并保存…' : setup ? '保存并选择内容' : '保存仓库设置',
                ),
                editing ? e('button', { type: 'button', className: 'dss-pill', onClick: cancel }, '取消') : null,
              ),
            )
          : null,
        message ? e('div', { className: 'dss-save-state', role: 'status' }, message) : null,
        e(
          'details',
          { className: 'dss-tip', open: config ? !config.remote : false },
          e('summary', null, '登录帮助'),
          e(
            'div',
            { className: 'dss-help-group' },
            '所有托管站都要：安装 ',
            helpLink('Git', 'https://git-scm.com/downloads'),
            '。',
          ),
          e('div', { className: 'dss-help-group' }, '默认仓库，或其他 GitHub 仓库'),
          e(
            'ol',
            null,
            e('li', null, '再安装 ', helpLink('GitHub CLI', 'https://cli.github.com/'), '。'),
            e(
              'li',
              null,
              '打开终端（Windows 终端或 macOS 的“终端”）运行下面的命令，按提示在浏览器授权：',
              e('code', { className: 'dss-command' }, 'gh auth login --hostname github.com --git-protocol https --web'),
            ),
            e('li', null, '两台电脑登录同一 GitHub 账号，即可使用同一个默认仓库。'),
          ),
          e('div', { className: 'dss-help-group' }, 'Gitee、GitLab 等其他托管站（不需要 GitHub CLI）'),
          e(
            'ol',
            null,
            e(
              'li',
              null,
              'HTTPS 地址：在终端运行一次下面的命令（换成你的仓库地址），按 Git 的提示（Windows 弹出登录窗口，macOS 可能在终端里询问）输入该站的账号和密码或访问令牌，登录会保存在本机。',
              e('code', { className: 'dss-command' }, 'git ls-remote https://gitee.com/用户名/dsh-sync.git'),
            ),
            e(
              'li',
              null,
              'SSH 地址：为这台电脑生成 SSH 密钥，把公钥添加到托管站的「SSH 公钥」设置，再运行 git ls-remote 加仓库地址，确认能读取。',
            ),
            e('li', null, '每台要同步的电脑都做一次。'),
          ),
          e(
            'nav',
            { className: 'dss-links', 'aria-label': '仓库连接帮助' },
            helpLink('GitHub 登录说明', 'https://cli.github.com/manual/gh_auth_login'),
            helpLink('其他托管站说明', DOCS + 'configuration.md#其他-git-托管站'),
            helpLink('代理与高级配置', DOCS + 'configuration.md'),
          ),
        ),
      );
    }
    function WorkspaceLocations({ busy }) {
      const [open, setOpen] = useState(false),
        [workspaces, setWorkspaces] = useState(null);
      const [paths, setPaths] = useState({}),
        [pending, setPending] = useState(false),
        [message, setMessage] = useState('');
      const savingRef = useRef(false);
      const load = async () => {
        setPending(true);
        setMessage('');
        try {
          const data = await API.dataHealth();
          if (!data.ok) throw new Error(data.error);
          setWorkspaces(data.workspaces || []);
        } catch (error) {
          setMessage(error.message || String(error));
        } finally {
          setPending(false);
        }
      };
      return e(
        'details',
        {
          className: 'dss-utility-card dss-workspace-locations',
          open,
          onToggle: event => {
            const next = event.currentTarget.open;
            setOpen(next);
            if (next && workspaces === null && !pending) load();
          },
        },
        e('summary', null, '项目文件保存位置（实验性）'),
        open
          ? e(
              'div',
              { className: 'dss-stack' },
              e(
                'p',
                { className: 'dss-desc' },
                '选择项目文件同步到这台电脑时的保存位置。换电脑后盘符或目录不同时，可在这里调整。每个项目使用单独的文件夹。',
              ),
              pending ? e('p', { className: 'dss-desc', role: 'status' }, '正在读取…') : null,
              workspaces?.length === 0 ? e('p', { className: 'dss-desc' }, '暂无项目。') : null,
              (workspaces || []).map(ws =>
                e(
                  'label',
                  { key: ws.id, className: 'dss-field' },
                  ws.title,
                  e('input', {
                    className: 'dss-input',
                    value: paths[ws.id] ?? ws.localPath,
                    disabled: busy || pending,
                    onChange: event => setPaths({ ...paths, [ws.id]: event.target.value }),
                  }),
                  e(
                    'button',
                    {
                      type: 'button',
                      className: 'dss-pill',
                      disabled: busy || pending,
                      onClick: async () => {
                        if (busy || savingRef.current) return;
                        savingRef.current = true;
                        setPending(true);
                        setMessage('');
                        try {
                          const data = await API.dataRepair('workspace-path', {
                            workspaceId: ws.id,
                            localPath: paths[ws.id] ?? ws.localPath,
                          });
                          if (!data.ok) throw new Error(data.error);
                          setMessage(data.hint || '已保存本机位置。');
                        } catch (error) {
                          setMessage(error.message || String(error));
                        } finally {
                          savingRef.current = false;
                          setPending(false);
                        }
                      },
                    },
                    '保存本机位置',
                  ),
                ),
              ),
              message ? e('p', { role: 'status', className: 'dss-desc' }, message) : null,
              workspaces === null && !pending
                ? e('button', { type: 'button', className: 'dss-pill', onClick: load }, '重新读取')
                : null,
            )
          : null,
      );
    }

    function SyncPreferences({ busy, onSaved, onChanged, onSavingChange, setup = false }) {
      const [config, setConfig] = useState(null);
      const [error, setError] = useState('');
      const [message, setMessage] = useState('');
      const [saving, setSaving] = useState(false);
      const [attempt, setAttempt] = useState(0);
      const [uncertain, setUncertain] = useState(false);
      const savingRef = useRef(false);
      const confirmed = useRef(null);
      const automatic = config?.automatic ?? config?.enabled !== false;
      const accept = actual => {
        confirmed.current = actual;
        setConfig(actual);
        setUncertain(false);
      };
      useEffect(() => {
        let alive = true;
        setError('');
        API.config()
          .then(d => {
            if (!d?.ok || !d.config) throw new Error(d?.error || '无法读取同步偏好');
            if (alive) accept(d.config);
          })
          .catch(err => {
            if (alive) setError(err.message || String(err));
          });
        return () => {
          alive = false;
        };
      }, [attempt]);
      const save = async patch => {
        if (!confirmed.current || savingRef.current || busy || uncertain) return false;
        const previous = confirmed.current;
        savingRef.current = true;
        setSaving(true);
        onSavingChange?.(true);
        setError('');
        setMessage('');
        setConfig({ ...previous, ...patch });
        try {
          const d = await API.saveConfig(patch);
          if (!d?.ok || !d.config) throw new Error(d?.error || '无法确认保存结果');
          const actual = d.config;
          const overridden = Object.keys(patch).some(key =>
            key === 'contentScope'
              ? Object.keys(patch.contentScope).some(k => actual.contentScope?.[k] !== patch.contentScope[k])
              : key === 'automatic'
                ? (actual.automatic ?? actual.enabled !== false) !== patch.automatic
                : actual[key] !== patch[key],
          );
          accept(actual);
          setMessage(overridden ? '受宿主配置限制，已显示实际值' : '已保存');
          onChanged?.();
          return true;
        } catch (err) {
          // A lost response can follow a committed write. Read back before presenting a value.
          try {
            const d = await API.config();
            if (!d?.ok || !d.config) throw new Error('readback failed');
            accept(d.config);
            setError(err.message || String(err));
          } catch {
            setConfig(previous);
            setUncertain(true);
            setError('保存状态未知，请重新读取设置。');
          }
          onChanged?.();
          return false;
        } finally {
          savingRef.current = false;
          setSaving(false);
          onSavingChange?.(false);
        }
      };
      return e(
        'div',
        { className: 'dss-sec dss-setting-card', id: 'dss-scope', tabIndex: -1 },
        setup ? stepHeading(2, '选择同步内容') : e('h2', { className: 'dss-section-title' }, '同步内容'),
        !config && !error ? e('div', { className: 'dss-desc' }, '正在读取偏好…') : null,
        error ? e('div', { className: 'dss-err', role: 'alert' }, error) : null,
        (!config && error) || uncertain
          ? e('button', { type: 'button', className: 'dss-pill', onClick: () => setAttempt(attempt + 1) }, '重新读取')
          : null,
        config
          ? e(
              'fieldset',
              {
                className: 'dss-scope-fields',
                disabled: saving || busy || uncertain,
                style: { border: 0, margin: 0, padding: 0, minWidth: 0 },
              },
              [
                ['sessions', '会话', '对话记录与项目分组'],
                ['attachments', '聊天附件', '上传或附加到对话的图片、文件'],
                ['settings', '设置', '模型、界面与插件偏好'],
              ].map(([key, label, description]) =>
                e(
                  'label',
                  { key, className: 'dss-check' },
                  e('input', {
                    type: 'checkbox',
                    'aria-label': label,
                    checked: config.contentScope?.[key] !== false,
                    onChange: event =>
                      save({
                        contentScope: {
                          sessions: true,
                          attachments: true,
                          settings: true,
                          ...confirmed.current.contentScope,
                          [key]: event.target.checked,
                        },
                      }),
                  }),
                  e('span', { className: 'dss-choice' }, label, e('small', null, description)),
                ),
              ),
              e(
                'label',
                { className: 'dss-check' },
                e('input', {
                  type: 'checkbox',
                  'aria-label': '指令与技能',
                  checked: config.syncInstructions === true,
                  onChange: event => save({ syncInstructions: event.target.checked }),
                }),
                e(
                  'span',
                  { className: 'dss-choice' },
                  '指令与技能（实验性）',
                  e('small', null, '同步全局 AGENTS.md 与 skills 文件夹'),
                ),
              ),
              e(
                'label',
                { className: 'dss-check' },
                e('input', {
                  type: 'checkbox',
                  'aria-label': '项目文件',
                  checked: config.workspaceSync !== false,
                  onChange: event => save({ workspaceSync: event.target.checked }),
                }),
                e('span', { className: 'dss-choice' }, '项目文件', e('small', null, '项目文件夹中的文件')),
              ),
              e('div', { className: 'dss-scope-help dss-span-all' }, helpLink('范围与排除规则', DOCS + 'sync-content.md')),
              config.workspaceSync !== false ? e(WorkspaceLocations, { busy: busy || saving || uncertain }) : null,
              e(
                'div',
                { className: 'dss-rowline dss-subsection-heading dss-span-all' },
                e('div', { className: 'dss-rowtext' }, e('h4', { className: 'dss-subtitle' }, '自动同步（实验性）')),
                e(
                  'button',
                  {
                    type: 'button',
                    role: 'switch',
                    'aria-label': '自动同步',
                    'aria-checked': automatic,
                    className: 'dss-switch' + (automatic ? ' dss-switch-on' : ''),
                    onClick: () => save({ automatic: !automatic }),
                  },
                  e('span', { className: 'dss-switch-knob' }),
                ),
              ),
              !automatic ? e('div', { className: 'dss-desc dss-span-all' }, '自动操作已暂停，仍可手动同步') : null,
              e(
                'div',
                { className: 'dss-auto-options dss-span-all' },
                e(
                  'label',
                  { className: 'dss-check' },
                  e('input', {
                    type: 'checkbox',
                    'aria-label': '启动时自动同步',
                    checked: config.autoPullOnStart !== false,
                    onChange: event => save({ autoPullOnStart: event.target.checked }),
                  }),
                  e('span', { className: 'dss-choice' }, '启动时自动同步'),
                ),
                e(
                  'label',
                  { className: 'dss-check' },
                  e('input', {
                    type: 'checkbox',
                    'aria-label': '退出时自动同步',
                    checked: config.autoPushOnExit !== false,
                    onChange: event => save({ autoPushOnExit: event.target.checked }),
                  }),
                  e(
                    'span',
                    { className: 'dss-choice' },
                    '退出时自动同步',
                    e('small', null, '完全退出应用后上传本机改动，下次启动显示结果'),
                  ),
                ),
              ),
              setup
                ? e(
                    'button',
                    {
                      type: 'button',
                      className: 'dss-pill dss-primary',
                      style: { marginTop: '12px' },
                      'data-continue': 'true',
                      onClick: () => {
                        if (!busy && !uncertain && !savingRef.current) onSaved?.();
                      },
                    },
                    '继续',
                  )
                : null,
            )
          : null,
        e('div', { className: 'dss-save-state', role: 'status', 'aria-live': 'polite' }, saving ? '正在保存…' : message),
      );
    }

    // Compare JSON values without treating indentation, key order or JSONL blank
    // lines as changes. String values (including message whitespace) stay exact.
    function recoveryContentText(text) {
      const parse = value =>
        JSON.parse(value, (_key, field) => {
          // Preserve the original text when numeric parsing could hide a difference.
          if (typeof field === 'number' && (!Number.isSafeInteger(field) || Object.is(field, -0)))
            throw new Error('保留数值原文');
          return field;
        });
      const sorted = value =>
        Array.isArray(value)
          ? value.map(sorted)
          : value && typeof value === 'object'
            ? Object.fromEntries(
                Object.keys(value)
                  .sort()
                  .map(key => [key, sorted(value[key])]),
              )
            : value;
      try {
        return JSON.stringify(sorted(parse(text)), null, 2);
      } catch {
        try {
          const lines = text.split(/\r?\n/).filter(line => line.trim());
          if (!lines.length) return text;
          return lines.map(line => JSON.stringify(sorted(parse(line)))).join('\n');
        } catch {
          return text;
        }
      }
    }

    function recoveryRows(left, right) {
      const a = left.split('\n'),
        b = right.split('\n');
      // Bound memory and work for large logs; never present positional rows as an exact diff.
      if (a.length * b.length > 400000)
        return {
          limited: true,
          clipped: Math.max(a.length, b.length) > 3000,
          rows: Array.from({ length: Math.min(3000, Math.max(a.length, b.length)) }, (_, i) => [
            a[i],
            b[i],
            a[i] === undefined ? null : i + 1,
            b[i] === undefined ? null : i + 1,
          ]),
        };
      const table = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
      for (let i = a.length - 1; i >= 0; i--)
        for (let j = b.length - 1; j >= 0; j--)
          table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
      const rows = [];
      let i = 0,
        j = 0;
      while (i < a.length || j < b.length) {
        if (i < a.length && j < b.length && a[i] === b[j]) {
          rows.push([a[i], b[j], ++i, ++j]);
        } else if (i < a.length && (j === b.length || table[i + 1][j] >= table[i][j + 1])) {
          rows.push([a[i], undefined, ++i, null]);
        } else {
          rows.push([undefined, b[j], null, ++j]);
        }
      }
      return { limited: false, rows };
    }
    /* ---------- 设置分节:网络连接(Git 走哪个代理 + 仓库连通测试;直连时给出可复制的代理命令) ---------- */
    const PROXY_SOURCES = { 'git-config': 'Git 代理', manual: '插件代理', env: '环境变量代理', system: '系统代理' };
    /* 本机代理只显示端口,其他主机显示 主机:端口 */
    function proxyShort(url) {
      try {
        const u = new URL(url);
        return (/^(?:127\.0\.0\.1|localhost|\[::1\])$/.test(u.hostname) ? '' : u.hostname) + ':' + u.port;
      } catch {
        return url;
      }
    }
    function CopyCommand({ label, command }) {
      const [state, setState] = useState('');
      const copy = async () => {
        try {
          await window.navigator.clipboard.writeText(command);
          setState('已复制');
        } catch {
          setState('请手动复制');
        }
      };
      return e(
        'div',
        { className: 'dss-net-command' },
        e('span', { className: 'dss-net-label' }, label),
        e('code', null, command),
        e('button', { type: 'button', className: 'dss-pill', onClick: copy }, state || '复制'),
      );
    }
    function NetworkStatus({ busy, remote }) {
      const [data, setData] = useState(null);
      const [checking, setChecking] = useState(false);
      const [attempt, setAttempt] = useState(0);
      useEffect(() => {
        let alive = true;
        setChecking(true);
        API.network()
          .then(d => alive && setData(d))
          .catch(err => alive && setData({ ok: false, error: err.message || String(err) }))
          .finally(() => alive && setChecking(false));
        return () => {
          alive = false;
        };
      }, [attempt, remote]);
      const ok = Boolean(data?.ok);
      const probe = ok ? data.probe : null;
      const route = !data
        ? '检测中…'
        : !ok
          ? '无法检测：' + (data.error || '未知原因')
          : data.route === 'proxy'
            ? (PROXY_SOURCES[data.source] || '代理') + ' ' + proxyShort(data.proxy)
            : data.route === 'ssh'
              ? 'SSH'
              : '直连';
      const result = !probe ? '' : probe.ok ? probe.ms + ' ms' : '连接失败 · ' + probe.title;
      const commands = ok && data.commands;
      return e(
        'details',
        { className: 'dss-net', open: Boolean(commands || (probe && !probe.ok)) || undefined },
        e(
          'summary',
          null,
          e('span', { className: 'dss-net-dot', 'data-route': ok ? data.route : 'unknown', 'aria-hidden': true }),
          e('span', null, '网络'),
          e('b', null, route),
          result ? e('span', { className: probe.ok ? 'dss-desc' : 'dss-err' }, result) : null,
          e(
            'button',
            {
              type: 'button',
              className: 'dss-link',
              disabled: checking || busy,
              onClick: event => {
                event.preventDefault();
                setAttempt(n => n + 1);
              },
            },
            checking ? '检测中…' : '重新检测',
          ),
        ),
        probe && !probe.ok ? e('div', { className: 'dss-err' }, probe.reason + '。' + probe.action) : null,
        commands ? e(CopyCommand, { label: '设置', command: commands.set }) : null,
        commands ? e(CopyCommand, { label: '撤销', command: commands.unset }) : null,
        commands?.placeholder ? e('div', { className: 'dss-desc' }, '「端口号」换成代理软件的端口') : null,
      );
    }
    // Use the host's own Markdown primitive when available, including code/list rendering.
    let recoveryUi = {};
    try {
      recoveryUi = require('@deepseek-ai/dsh-client-ui-primitives');
    } catch {
      /* older hosts keep readable text */
    }
    const recoveryMarkdownLabels = {
      code: {
        copyLabel: '复制',
        copiedLabel: '已复制',
        toolbarLabels: { codeLabel: '代码', wrapLabel: '自动换行', unwrapLabel: '取消换行' },
      },
      footnotes: '脚注',
    };
    function RecoveryMarkdown({ text }) {
      if (recoveryUi.MarkdownText)
        return e(recoveryUi.MarkdownText, { text, streaming: false, labels: recoveryMarkdownLabels });
      return e('div', { className: 'dss-readable-text' }, text);
    }

    function RecoveryReadableVersion({ value, onMore, loading }) {
      const presentation = value.presentation;
      if (value.missing || presentation?.kind === 'missing') return e('p', { className: 'dss-desc' }, '此版本没有文件');
      if (!presentation)
        return e('div', { className: 'dss-readable-text' }, value.text || value.hint || '此文件暂不支持预览');
      if (presentation.kind === 'conversation')
        return e(
          'div',
          { className: 'dss-transcript', 'aria-label': '会话预览' },
          presentation.messages.map((message, index) =>
            e(
              'article',
              {
                key: message.id + ':' + index,
                className: 'dss-message dss-message-' + message.role,
                'aria-label': message.role === 'user' ? '用户消息' : '助手回复',
              },
              e(
                'div',
                { className: 'dss-message-body' },
                message.content.map((part, i) =>
                  part.type === 'text'
                    ? message.role === 'assistant'
                      ? e(RecoveryMarkdown, { key: i, text: part.text })
                      : e('div', { key: i, className: 'dss-readable-text' }, part.text)
                    : e(
                        'div',
                        { key: i, className: 'dss-file-preview' },
                        e('span', { 'aria-hidden': true }, '▧'),
                        e('span', null, part.name),
                        part.bytes ? e('small', null, fmtBytes(part.bytes)) : null,
                      ),
                ),
              ),
            ),
          ),
          !presentation.total ? e('p', { className: 'dss-desc' }, '这份记录中没有用户消息或助手回复。') : null,
          presentation.incomplete ? e('p', { className: 'dss-err' }, '部分记录无法读取，预览不完整。') : null,
          presentation.hasMore
            ? e(
                'button',
                { type: 'button', className: 'dss-pill', disabled: loading, onClick: onMore },
                loading ? '正在读取…' : '继续显示对话',
              )
            : null,
        );
      if (presentation.kind === 'fields')
        return e(
          'div',
          { className: 'dss-readable-fields' },
          presentation.note ? e('p', { className: 'dss-desc' }, presentation.note) : null,
          e(
            'dl',
            null,
            presentation.fields.map((field, i) =>
              e('div', { key: i, className: 'dss-readable-field' }, e('dt', null, field.name), e('dd', null, field.value)),
            ),
          ),
        );
      if (presentation.kind === 'projects')
        return e(
          'div',
          { className: 'dss-readable-projects' },
          presentation.projects.map(project =>
            e(
              'article',
              { key: project.id },
              e('strong', null, project.title),
              e('div', null, project.location),
              e('div', { className: 'dss-desc' }, project.sessions + ' 个会话'),
            ),
          ),
          e('p', { className: 'dss-desc' }, '已归档 ' + presentation.archived + ' 个会话'),
        );
      if (presentation.kind === 'image')
        return e(
          'figure',
          { className: 'dss-readable-image' },
          e('img', { src: presentation.url, alt: presentation.name }),
          e('figcaption', null, presentation.name),
        );
      if (presentation.kind === 'file')
        return e(
          'div',
          { className: 'dss-file-preview' },
          e('span', { 'aria-hidden': true }, '▧'),
          e('strong', null, presentation.name),
          e('span', null, fmtBytes(presentation.bytes)),
          presentation.note ? e('p', { className: 'dss-desc' }, presentation.note) : null,
        );
      return e(
        'div',
        null,
        presentation.kind === 'markdown'
          ? e(RecoveryMarkdown, { text: presentation.text })
          : e('pre', { className: 'dss-readable-text' }, presentation.text),
        presentation.truncated ? e('p', { className: 'dss-desc' }, '文件较长，预览仅显示部分内容。') : null,
      );
    }

    function RecoveryReadableComparison({ preview, record, onMore, loading }) {
      const single =
        record?.reason === 'local-project-unavailable' &&
        record.versions?.local?.sha256 &&
        record.versions.local.sha256 === record.versions?.remote?.sha256;
      return e(
        'div',
        { className: 'dss-readable-comparison', style: single ? { gridTemplateColumns: 'minmax(0,1fr)' } : undefined },
        (single ? ['local'] : ['local', 'remote']).map(side =>
          e(
            'section',
            { key: side, className: 'dss-readable-side' },
            e(
              'div',
              { className: 'dss-readable-heading' },
              single ? '迁移前的会话' : side === 'local' ? '当时本机的内容' : '当时远端的内容',
            ),
            e(
              'div',
              { className: 'dss-readable-scroll', tabIndex: 0 },
              e(RecoveryReadableVersion, { value: preview[side], onMore: () => onMore?.(side), loading }),
            ),
          ),
        ),
      );
    }
    function RecoveryComparison({ preview, record }) {
      const single =
        record?.reason === 'local-project-unavailable' &&
        preview.local.sha256 &&
        preview.local.sha256 === preview.remote.sha256;
      const panes = useRef([]),
        [active, setActive] = useState(-1),
        [ignoreFormatting, setIgnoreFormatting] = useState(true);
      const original = value => (value.missing ? '' : value.text || '');
      const display = value => (ignoreFormatting ? recoveryContentText(original(value)) : original(value));
      const textual = !preview.local.binary && !preview.remote.binary;
      const comparison = useMemo(
        () => (textual ? recoveryRows(display(preview.local), display(preview.remote)) : { rows: [], limited: false }),
        [preview, ignoreFormatting],
      );
      const changes = comparison.limited ? [] : comparison.rows.flatMap((r, i) => (r[0] !== r[1] ? [i] : []));
      const jump = direction => {
        if (!changes.length) return;
        const next =
          active < 0 ? (direction < 0 ? changes.length - 1 : 0) : (active + direction + changes.length) % changes.length;
        setActive(next);
        panes.current.forEach(pane => {
          if (pane) pane.scrollTop = changes[next] * 24;
        });
      };
      const scroll = side => event => {
        const other = panes.current[1 - side],
          own = event.currentTarget;
        if (!other) return;
        // Equal row heights and aligned blank rows make a line scroll exact.
        // Equality checks stop reciprocal scroll events without a timing lock.
        if (other.scrollTop !== own.scrollTop) other.scrollTop = own.scrollTop;
        if (other.scrollLeft !== own.scrollLeft) other.scrollLeft = own.scrollLeft;
      };
      const partial = preview.local.truncated || preview.remote.truncated || comparison.clipped;
      const longest = comparison.rows.reduce((max, row) => Math.max(max, row[0]?.length || 0, row[1]?.length || 0), 0);
      return e(
        'div',
        { className: 'dss-comparison' },
        e(
          'div',
          { className: 'dss-diff-tools' },
          e(
            'span',
            { role: 'status' },
            !textual
              ? '此文件不能进行文本差异比较'
              : comparison.limited
                ? '大文件 · 按行查看'
                : changes.length
                  ? '已加载内容中有 ' + changes.length + ' 行差异'
                  : !!preview.local.missing !== !!preview.remote.missing
                    ? '一侧不存在文件；请结合原件状态查看'
                    : partial
                      ? '已加载部分相同；完整原件尚未比较'
                      : original(preview.local) !== original(preview.remote)
                        ? '内容相同，仅排版不同'
                        : single
                          ? '保存的会话原件'
                          : '两边内容相同',
          ),
          textual
            ? e(
                'label',
                { className: 'dss-check' },
                e('input', {
                  type: 'checkbox',
                  checked: ignoreFormatting,
                  onChange: ev => {
                    setIgnoreFormatting(ev.target.checked);
                    setActive(-1);
                  },
                }),
                '忽略 JSON 排版差异',
              )
            : null,
          changes.length
            ? e(
                'div',
                { className: 'dss-diff-actions' },
                e('button', { type: 'button', className: 'dss-pill', onClick: () => jump(-1) }, '上一处差异'),
                e('button', { type: 'button', className: 'dss-pill', onClick: () => jump(1) }, '下一处差异'),
              )
            : null,
        ),
        single || !changes.length
          ? null
          : e(
              'div',
              { className: 'dss-diff-legend', 'aria-label': '差异颜色说明' },
              e('strong', { className: 'dss-diff-local' }, '− 本机独有'),
              e('strong', { className: 'dss-diff-remote' }, '＋ 远端独有'),
            ),
        comparison.limited ? e('div', { className: 'dss-tip', role: 'status' }, '大文件仅按行号展示，未计算差异。') : null,
        partial ? e('div', { className: 'dss-tip', role: 'status' }, '预览已截断，仅显示部分内容。') : null,
        e(
          'div',
          {
            className: 'dss-diff-grid',
            'aria-label': single ? '迁移前的会话原件' : '双方原件同步滚动比较',
            style: single ? { gridTemplateColumns: 'minmax(0,1fr)' } : undefined,
          },
          (single ? [0] : [0, 1]).map(side => {
            const value = side ? preview.remote : preview.local;
            return e(
              'section',
              { key: side, className: 'dss-diff-side' },
              e(
                'div',
                { className: 'dss-diff-title' },
                single ? '迁移前的会话' : side ? '远端原件' : '当时本机原件',
                value.missing ? ' · 此版本没有文件' : '',
              ),
              e(
                'div',
                {
                  className: 'dss-diff-pane',
                  tabIndex: 0,
                  'aria-label': side ? '远端原件内容' : '本机原件内容',
                  ref: node => {
                    panes.current[side] = node;
                  },
                  onScroll: scroll(side),
                },
                !textual
                  ? e(
                      'div',
                      { className: 'dss-guide' },
                      value.missing
                        ? '此版本不存在文件'
                        : value.binary
                          ? value.hint || '此文件不支持文本预览'
                          : '另一侧不支持文本预览',
                    )
                  : e(
                      'div',
                      { className: 'dss-diff-lines', style: { minWidth: 'max(100%, ' + (longest + 14) + 'ch)' } },
                      comparison.rows.map((row, index) => {
                        const changed = !comparison.limited && row[0] !== row[1] && row[side] !== undefined;
                        return e(
                          'div',
                          {
                            key: index,
                            className:
                              'dss-diff-line' +
                              (changed ? (side ? ' dss-diff-add' : ' dss-diff-remove') : '') +
                              (changes[active] === index ? ' dss-diff-active' : ''),
                          },
                          e('span', { className: 'dss-diff-number', 'aria-hidden': true }, row[side + 2] ?? ''),
                          e(
                            'span',
                            { className: 'dss-diff-sign', 'aria-hidden': true },
                            changed ? (side ? '+' : '−') : ' ',
                          ),
                          row[side] ?? '',
                        );
                      }),
                    ),
              ),
            );
          }),
        ),
      );
    }

    function RecoveryDialog({ record, preview, onClose, onMore, loading, children }) {
      const dialog = useRef(null);
      const [raw, setRaw] = useState(false);
      useDialogWheel(dialog);
      const close = () => {
        if (dialog.current?.open) dialog.current.close();
        onClose();
      };
      useEffect(() => {
        const node = dialog.current;
        if (node && !node.open) node.showModal();
        return () => {
          if (node?.open) node.close();
        };
      }, []);
      return e(
        'dialog',
        {
          ref: dialog,
          className: 'dss-recovery-dialog',
          'aria-modal': true,
          'aria-label': '备份内容预览',
          onCancel: event => {
            event.preventDefault();
            close();
          },
          onClose,
          onKeyDown: event => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              close();
            }
            if (event.key === 'Tab') {
              const node = event.currentTarget;
              const focusable = [
                ...node.querySelectorAll(
                  'button:not([disabled]),select:not([disabled]),input:not([disabled]),a[href],[tabindex="0"]',
                ),
              ].filter(item => item.getClientRects().length);
              const first = focusable[0],
                last = focusable[focusable.length - 1],
                active = node.ownerDocument.activeElement;
              if (first && (event.shiftKey ? active === first : active === last)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
              }
            }
          },
        },
        e(
          'header',
          { className: 'dss-diff-header' },
          e(
            'div',
            null,
            e('h2', null, recoveryFileInfo(record).name),
            e('div', { className: 'dss-desc' }, recoveryFileInfo(record).location),
          ),
          e(
            'div',
            { className: 'dss-diff-actions' },
            e(
              'button',
              { type: 'button', className: 'dss-pill', onClick: () => setRaw(value => !value) },
              raw ? '返回预览' : '查看原始记录',
            ),
            e('button', { type: 'button', className: 'dss-pill', onClick: close }, '关闭'),
          ),
        ),
        raw
          ? e(RecoveryComparison, { preview, record })
          : e(RecoveryReadableComparison, { preview, record, onMore, loading }),
        e('footer', { className: 'dss-diff-footer' }, children),
      );
    }

    function RecoveryItem({ record, busy, onRestored }) {
      const opener = useRef(null);
      const [preview, setPreview] = useState(null);
      const [workspaceId, setWorkspaceId] = useState('');
      const [message, setMessage] = useState('');
      const [loading, setLoading] = useState(false);
      const more = async side => {
        if (!preview || loading) return;
        setLoading(true);
        try {
          const previous = preview[side].presentation;
          const result = await API.recoveryPreview(record.id, { [side]: previous.nextOffset });
          if (!result.ok) throw new Error(result.error);
          if (result[side].sha256 && preview[side].sha256 && result[side].sha256 !== preview[side].sha256)
            throw new Error('原件已变化，请重新打开');
          const next = result[side].presentation;
          if (next?.kind !== 'conversation') throw new Error('暂时无法继续读取对话');
          setPreview({
            ...preview,
            [side]: { ...result[side], presentation: { ...next, messages: [...previous.messages, ...next.messages] } },
          });
        } catch (err) {
          setMessage(err.message || String(err));
        } finally {
          setLoading(false);
        }
      };
      const show = async () => {
        if (preview) {
          setPreview(null);
          return;
        }
        setLoading(true);
        setMessage('');
        try {
          const d = await API.recoveryPreview(record.id);
          if (!d.ok) throw new Error(d.error);
          setPreview(d);
        } catch (err) {
          setMessage(err.message || String(err));
        } finally {
          setLoading(false);
        }
      };
      const restore = async side => {
        if (!preview || loading || busy) return;
        if (
          !window.confirm(
            '将项目文件「' +
              record.path +
              '」恢复为' +
              (side === 'remote' ? '远端' : '当时本机') +
              '版本？当前文件会先备份，此修改会在下次同步时上传。',
          )
        )
          return;
        setLoading(true);
        try {
          const d = await API.recoveryRestore(record.id, side, preview.currentHash);
          if (!d.ok) throw new Error(d.error);
          setMessage('已恢复，原版本已备份。');
          setPreview(null);
          onRestored();
        } catch (err) {
          setMessage(err.message || String(err));
          setPreview(null);
        } finally {
          setLoading(false);
        }
      };
      const sideView = (side, title) => {
        const value = preview[side];
        return e(
          'div',
          { className: 'dss-diff-actions' },
          preview.canRestore && !value.missing
            ? e(
                'button',
                { type: 'button', className: 'dss-pill', disabled: busy || loading, onClick: () => restore(side) },
                '恢复' + title,
              )
            : null,
          preview.sessionImport?.available && !value.missing
            ? e(
                'button',
                {
                  type: 'button',
                  className: 'dss-pill',
                  disabled: busy || loading || !workspaceId,
                  onClick: async () => {
                    if (
                      !window.confirm(
                        '将' + title + '建立为所选项目中的独立会话？原会话保持原样，新会话会在下次同步时上传。',
                      )
                    )
                      return;
                    setLoading(true);
                    setMessage('');
                    try {
                      const d = await API.recoveryImport(record.id, side, record.versions[side].sha256, workspaceId);
                      if (!d.ok) throw new Error(d.error);
                      setMessage(d.hint);
                      onRestored?.();
                    } catch (err) {
                      setMessage(err.message || String(err));
                    } finally {
                      setLoading(false);
                    }
                  },
                },
                '从' + title + '恢复新会话',
              )
            : null,
        );
      };
      return e(
        'article',
        { className: 'dss-recovery-item' },
        e(
          'div',
          { className: 'dss-recovery-file' },
          e('div', { className: 'dss-h' }, recoveryFileInfo(record).name),
          recoveryFileInfo(record).location
            ? e('div', { className: 'dss-desc dss-recovery-path' }, recoveryFileInfo(record).location)
            : null,
          e(
            'div',
            { className: 'dss-desc' },
            new Date(record.createdAt).toLocaleString() +
              ' · ' +
              (record.reason === 'local-project-unavailable'
                ? record.relocation?.archivedSource &&
                  Object.values(record.imports || {}).every(attempt => attempt.status === 'verified')
                  ? '已迁移的会话原件'
                  : '迁移前的会话原件'
                : record.kind === 'restore-backup'
                  ? '恢复前备份'
                  : record.kind === 'scope-backup'
                    ? '同步前备份'
                    : record.kind === 'data-repair'
                      ? record.status === 'repaired'
                        ? '已完成修复的备份'
                        : '修复预览原件'
                      : record.status !== 'merged'
                        ? '合并未完成'
                        : record.kept === 'local'
                          ? '已保留本机版本'
                          : record.kept === 'remote'
                            ? '已采用远端版本'
                            : '已合并'),
          ),
        ),
        e(
          'button',
          {
            ref: opener,
            type: 'button',
            className: 'dss-pill',
            'aria-expanded': !!preview,
            disabled: loading || (!preview && busy),
            onClick: show,
          },
          loading ? '正在读取…' : preview ? '关闭内容' : '查看内容',
        ),
        preview
          ? e(
              RecoveryDialog,
              {
                record,
                preview,
                onMore: more,
                loading,
                onClose: () => {
                  setPreview(null);
                  opener.current?.focus();
                },
              },
              preview.sessionImport?.available
                ? e('div', { className: 'dss-desc' }, '恢复会创建新会话，现有会话保持原样。')
                : null,
              !preview.canRestore
                ? null
                : e(
                    'div',
                    { className: 'dss-tip' },
                    '当前文件：' +
                      (preview.currentHash === null
                        ? '本机当前不存在此文件'
                        : preview.currentHash === preview.local?.sha256
                          ? '与当时本机版本一致'
                          : preview.currentHash === preview.remote?.sha256
                            ? '与远端原件一致'
                            : '已有后续更改'),
                  ),
              preview.sessionImport?.available
                ? e(
                    'label',
                    { className: 'dss-field' },
                    '新会话保存到',
                    e(
                      'select',
                      {
                        className: 'dss-input',
                        value: workspaceId,
                        disabled: busy || loading,
                        onChange: ev => setWorkspaceId(ev.target.value),
                      },
                      e('option', { value: '' }, '请选择项目'),
                      preview.sessionImport.workspaces.map(ws => e('option', { key: ws.id, value: ws.id }, ws.title)),
                    ),
                  )
                : null,
              preview.branches
                ? e(
                    'div',
                    { className: 'dss-tip' },
                    '共同历史 ' +
                      preview.branches.commonEvents +
                      ' 条事件；本机独有 ' +
                      (preview.branches.localEvents - preview.branches.commonEvents) +
                      ' 条，远端独有 ' +
                      (preview.branches.remoteEvents - preview.branches.commonEvents) +
                      ' 条。',
                  )
                : null,
              preview.branches?.divergent && preview.sessionImport?.available
                ? e(
                    'button',
                    {
                      type: 'button',
                      className: 'dss-pill',
                      disabled: busy || loading || !workspaceId,
                      onClick: async () => {
                        if (!window.confirm('将本机和远端独有的对话分别恢复为独立会话？')) return;
                        setLoading(true);
                        try {
                          const d = await API.preserveBranches({
                            id: record.id,
                            workspaceId,
                            expectedLocalHash: record.versions.local.sha256,
                            expectedRemoteHash: record.versions.remote.sha256,
                          });
                          if (!d.ok) throw new Error(d.error);
                          setMessage(d.hint);
                          onRestored?.();
                        } catch (err) {
                          setMessage(err.message);
                        } finally {
                          setLoading(false);
                        }
                      },
                    },
                    '分别恢复两边的会话',
                  )
                : null,
              preview.canRestore || preview.sessionImport?.available
                ? e(
                    'div',
                    { className: 'dss-diff-actions' },
                    sideView('local', record.reason === 'local-project-unavailable' ? '迁移前原件' : '本机原件'),
                    preview.local.sha256 && preview.local.sha256 === preview.remote.sha256
                      ? null
                      : sideView('remote', '远端原件'),
                  )
                : null,
              ['merged', 'applied', 'repaired', 'restored'].includes(record.status) &&
                !Object.values(record.imports || {}).some(attempt => attempt.status !== 'verified')
                ? e(
                    'button',
                    {
                      type: 'button',
                      className: 'dss-pill',
                      disabled: busy || loading,
                      onClick: async () => {
                        setLoading(true);
                        try {
                          const d = await API.recoveryArchive(record, record.category !== 'history');
                          if (!d.ok) throw new Error(d.error);
                          setMessage(d.hint);
                          setPreview(null);
                          onRestored?.();
                        } catch (err) {
                          setMessage(err.message || String(err));
                        } finally {
                          setLoading(false);
                        }
                      },
                    },
                    record.category === 'history' ? '放回待查看' : '无需恢复，收起记录',
                  )
                : null,
              message ? e('div', { role: 'status' }, message) : null,
              !preview.canRestore && !preview.sessionImport?.available
                ? e('div', { className: 'dss-desc' }, '只读预览')
                : null,
            )
          : null,
        message ? e('div', { className: 'dss-desc', role: 'status' }, message) : null,
      );
    }
    function DataHealth({ busy, initialIssueKey, expanded = false, onVerified, grouping = false }) {
      const [scan, setScan] = useState(null),
        [preview, setPreview] = useState(null);
      const previewRef = useRef(null);
      const [pending, setPending] = useState(false),
        [message, setMessage] = useState('');
      const [repairRemote, setRepairRemote] = useState('');
      const [repairWorkspace, setRepairWorkspace] = useState('');
      const perform = async operation => {
        if (busy || pending) return;
        setPending(true);
        setMessage('');
        try {
          const d = await operation();
          if (!d.ok) throw new Error(d.error);
          return d;
        } catch (err) {
          setMessage(err.message || String(err));
        } finally {
          setPending(false);
        }
      };
      const inspect = async () => {
        const d = await perform(API.dataHealth);
        if (d) {
          setScan(d);
          setPreview(null);
        }
      };
      const show = async body => {
        const d = await perform(() => API.dataRepair('preview', body));
        if (d) setPreview(d);
      };
      useEffect(() => {
        if (preview) {
          if (preview.relocation) setRepairWorkspace(preview.suggestedWorkspaceId || '');
          previewRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
          previewRef.current?.focus?.({ preventScroll: true });
        }
      }, [preview]);
      useEffect(() => {
        if (!expanded) return;
        let alive = true;
        setPending(true);
        (async () => {
          const d = await API.dataHealth();
          if (!d.ok) throw new Error(d.error);
          if (!alive) return;
          setScan(d);
          if (d.queued) {
            setMessage('已有已确认的修复安排。请使用下方“关闭并修复”执行；若要更换方案，先取消原安排再重新检查。');
            return;
          }
          if (initialIssueKey && d.issues.some(issue => issue.key === initialIssueKey)) {
            const p = await API.dataRepair('preview', { key: initialIssueKey });
            if (!p.ok) throw new Error(p.error);
            if (alive) setPreview(p);
          }
        })()
          .catch(err => {
            if (alive) setMessage(err.message || String(err));
          })
          .finally(() => {
            if (alive) setPending(false);
          });
        return () => {
          alive = false;
        };
      }, [expanded, initialIssueKey]);
      const items = grouping ? scan?.ungroupedSessions || [] : scan?.issues || [];
      return e(
        'section',
        { className: 'dss-sec', 'aria-label': grouping ? '未分组会话处理' : '检查与修复' },
        grouping && scan && !items.length
          ? null
          : e(
              'p',
              { className: 'dss-desc' },
              grouping ? '选择会话，再选择要放入的项目。' : '检查会话未分组、消息打不开和项目归属不对的问题。',
            ),
        scan?.verificationPending
          ? e(
              'div',
              { className: 'dss-guide', role: 'region', 'aria-label': '核对修复结果' },
              e('h2', { className: 'dss-section-title' }, '检查修复结果'),
              e(
                'ol',
                null,
                e('li', null, '回到左侧项目和会话列表，找到刚修复的会话，确认它位于你预期的项目中，且没有重复或遗漏。'),
                e('li', null, '打开这些会话，查看最近几条消息，确认正文完整；有附件时，点开确认能正常查看。'),
                e('li', null, '检查无误后回到这里，点击「已检查修复结果，允许同步」，再点上方「立即同步」。'),
              ),
              e('p', { className: 'dss-desc' }, '如果消息仍有缺失或项目归属不对，可在下方继续检查，或查看撤销修复的方案。'),
              e(
                'button',
                {
                  type: 'button',
                  className: 'dss-pill',
                  disabled: busy || pending,
                  onClick: async () => {
                    const d = await perform(() => API.dataRepair('verify'));
                    if (d) {
                      setMessage(d.hint);
                      setScan({ ...scan, verificationPending: false });
                      onVerified?.();
                    }
                  },
                },
                '已检查修复结果，允许同步',
              ),
            )
          : null,
        e(
          'button',
          { type: 'button', className: 'dss-pill', disabled: busy || pending, onClick: inspect },
          pending ? '正在检查…' : scan ? '重新检查' : '检查本机数据',
        ),
        scan
          ? e(
              'div',
              { className: 'dss-stack' },
              e(
                'p',
                { className: 'dss-desc', role: 'status' },
                grouping
                  ? items.length
                    ? '有 ' + items.length + ' 个未分组会话。'
                    : '没有需要修复的未分组会话。'
                  : scan.issues.length
                    ? '发现 ' + scan.issues.length + ' 项会话问题。'
                    : '检查完成，未发现会话问题。',
              ),
              grouping && (scan.ordinaryUngroupedSessions?.length || scan.archivedUngroupedSessions?.length)
                ? e(
                    'div',
                    { className: 'dss-stack' },
                    e('p', { className: 'dss-desc' }, '删除工作区后留下的会话属于正常未分组；归档会话也不需要修复。'),
                    [
                      ['正常未分组', scan.ordinaryUngroupedSessions],
                      ['未分组中的归档会话', scan.archivedUngroupedSessions],
                    ].map(([label, sessions]) =>
                      sessions?.length
                        ? e(
                            'details',
                            { key: label, className: 'dss-utility-card' },
                            e('summary', null, label + '（' + sessions.length + '）'),
                            e(
                              'ul',
                              null,
                              sessions.map(session => e('li', { key: session.sessionId }, session.title)),
                            ),
                          )
                        : null,
                    ),
                  )
                : null,
              !grouping && scan.ungroupedSessions?.length
                ? e(
                    'button',
                    { type: 'button', className: 'dss-pill', onClick: () => openRepairPage({ mode: 'grouping' }) },
                    '处理 ' + scan.ungroupedSessions.length + ' 个未分组会话',
                  )
                : null,
              e(
                'div',
                { className: 'dss-issue-list' },
                items.map(issue =>
                  e(
                    'article',
                    { key: issue.key, className: 'dss-sec' },
                    e('div', { className: 'dss-h' }, issue.title || issue.message),
                    grouping ? e('p', { className: 'dss-desc' }, '原项目文件夹：' + issue.cwd) : null,
                    !grouping && issue.title ? e('p', { className: 'dss-desc' }, issue.message) : null,
                    e('details', null, e('summary', null, '查看记录位置'), e('code', null, issue.file || issue.sessionId)),
                    issue.kind === 'relocate'
                      ? e(
                          'p',
                          { className: 'dss-desc' },
                          '原项目文件夹在这台电脑上不可用。阅读聊天不受影响；继续处理项目文件时，请选择文件已准备好的本机项目。原目录：' +
                            issue.cwd,
                        )
                      : null,
                    issue.kind !== 'missing' || issue.file
                      ? e(
                          'button',
                          {
                            type: 'button',
                            className: 'dss-pill',
                            disabled: busy || pending,
                            onClick: () => show({ key: issue.key, ...(grouping ? { relocate: true } : {}) }),
                          },
                          grouping ? '查看处理方案' : issue.action,
                        )
                      : e('p', null, issue.action),
                    !grouping && issue.kind === 'membership' && !issue.archived
                      ? e(
                          'button',
                          {
                            type: 'button',
                            className: 'dss-pill',
                            disabled: busy || pending,
                            onClick: () => show({ key: issue.key, relocate: true }),
                          },
                          '改到其他本机项目继续',
                        )
                      : null,
                  ),
                ),
              ),
              !grouping && scan.repairBackups?.length
                ? e(
                    'details',
                    { className: 'dss-utility-card' },
                    e('summary', null, '撤销之前的修复'),
                    e(
                      'p',
                      { className: 'dss-desc' },
                      '修复结果不符合预期时，可以恢复到修复前的状态。先查看方案，再确认执行。',
                    ),
                    scan.repairBackups.map(backup =>
                      e(
                        'div',
                        { key: backup.id, className: 'dss-backup-row' },
                        e(
                          'span',
                          { className: 'dss-desc' },
                          new Date(backup.createdAt).toLocaleString() + ' · ' + backup.file,
                        ),
                        e(
                          'button',
                          {
                            type: 'button',
                            className: 'dss-pill',
                            disabled: busy || pending,
                            onClick: () => show({ backupId: backup.id }),
                          },
                          '查看撤销方案',
                        ),
                      ),
                    ),
                  )
                : null,
            )
          : null,
        preview
          ? e(
              'div',
              { className: 'dss-guide', ref: previewRef, tabIndex: -1, role: 'region', 'aria-label': '历史数据修复预览' },
              e('h2', { className: 'dss-section-title' }, '处理方案'),
              e('p', null, preview.warning),
              preview.issue?.cwd
                ? e(
                    'p',
                    { className: 'dss-desc' },
                    preview.relocation
                      ? '原会话使用的目录：' +
                          preview.issue.cwd +
                          (preview.suggestedPath ? '；已匹配本机项目：' + preview.suggestedPath : '')
                      : '当前登记：' +
                          (preview.issue.currentProjects || []).map(ws => ws.title).join('、') +
                          '；建议按原始目录归位：' +
                          preview.issue.cwd,
                  )
                : null,
              preview.relocation
                ? e(
                    'label',
                    { className: 'dss-field' },
                    '将此会话放入哪个本机项目？',
                    e(
                      'select',
                      {
                        className: 'dss-input',
                        value: repairWorkspace,
                        onChange: ev => setRepairWorkspace(ev.target.value),
                      },
                      e('option', { value: '' }, '请选择本机项目'),
                      (preview.workspaces || []).map(ws => e('option', { key: ws.id, value: ws.id }, ws.title)),
                    ),
                    e(
                      'button',
                      {
                        type: 'button',
                        className: 'dss-pill',
                        disabled: busy || pending || !repairWorkspace,
                        onClick: async () => {
                          if (!window.confirm(preview.warning)) return;
                          const d = await perform(() =>
                            API.dataRepair('import', {
                              recoveryId: preview.recoveryId,
                              expectedHash: preview.expectedHash,
                              workspaceId: repairWorkspace,
                              archiveSource: true,
                            }),
                          );
                          if (d) {
                            setMessage(d.hint);
                            setPreview(null);
                            const fresh = await API.dataHealth();
                            if (fresh.ok) setScan(fresh);
                          }
                        },
                      },
                      '在本机项目继续会话',
                    ),
                  )
                : null,
              preview.issue?.kind === 'config' && !preview.planId
                ? e(
                    'label',
                    { className: 'dss-field' },
                    '也可重建为手动连接（先备份原配置）',
                    e('input', {
                      className: 'dss-input',
                      value: repairRemote,
                      placeholder: '私有 Git 仓库地址；留空表示暂不连接',
                      onChange: ev => setRepairRemote(ev.target.value),
                    }),
                    e(
                      'button',
                      {
                        type: 'button',
                        className: 'dss-pill',
                        disabled: busy || pending,
                        onClick: () => show({ key: preview.issue.key, replacementConfig: { remote: repairRemote } }),
                      },
                      '预览重建手动配置',
                    ),
                  )
                : null,
              (preview.candidates || []).map(candidate =>
                e(
                  'button',
                  {
                    type: 'button',
                    className: 'dss-pill',
                    key: candidate.hash,
                    disabled: busy || pending,
                    onClick: () => show({ key: preview.issue.key, candidateHash: candidate.hash }),
                  },
                  candidate.source + (candidate.records != null ? ' · ' + candidate.records + ' 行记录' : ''),
                ),
              ),
              (preview.choices || []).map(file =>
                e(
                  'button',
                  {
                    type: 'button',
                    className: 'dss-pill',
                    key: file,
                    disabled: busy || pending,
                    onClick: () => show({ key: preview.issue.key, selectedFile: file }),
                  },
                  '保留 ' + file,
                ),
              ),
              (preview.files || []).map(file => e('p', { key: file.file }, file.file)),
              preview.planId
                ? e(
                    'button',
                    {
                      type: 'button',
                      className: 'dss-pill',
                      disabled: busy || pending,
                      onClick: async () => {
                        if (!window.confirm(preview.warning + '\n\n安排这次修复？完全退出 DSH 后执行。')) return;
                        const d = await perform(() => API.dataRepair('queue', { planId: preview.planId }));
                        if (d) {
                          setMessage(d.hint);
                          setPreview(null);
                          setScan({ ...scan, queued: (scan?.queued || 0) + 1 });
                        }
                      },
                    },
                    '确认预览，安排修复',
                  )
                : !preview.relocation && !(preview.candidates?.length || preview.choices?.length)
                  ? e('p', null, '没有找到可恢复的备份。')
                  : null,
            )
          : null,
        scan?.queued > 0
          ? e(
              'div',
              { className: 'dss-actions' },
              e('p', { style: { flexBasis: '100%' } }, '修复已安排。完全退出后执行；Web 端请退出后稍候再重新打开。'),
              e(
                'button',
                {
                  type: 'button',
                  className: 'dss-pill',
                  disabled: busy || pending,
                  onClick: async () => {
                    const d = await perform(() => API.dataRepair('cancel'));
                    if (d) {
                      setMessage(d.hint);
                      setScan({ ...scan, queued: 0 });
                    }
                  },
                },
                '取消修复安排',
              ),
              // Closing and reopening the app exists only on Windows Desktop. Everywhere else
              // the queued repair runs by itself once the person quits DSH.
              scan.closeAndRepair
                ? e(
                    'button',
                    {
                      type: 'button',
                      className: 'dss-pill',
                      disabled: busy || pending,
                      onClick: async () => {
                        if (!window.confirm('现在关闭桌面应用，应用已确认的修复，再重新打开？请先结束当前对话。')) return;
                        const d = await perform(() => API.dataRepair('restart'));
                        if (d) setMessage(d.hint);
                      },
                    },
                    '关闭并修复（桌面端）',
                  )
                : null,
            )
          : null,
        message ? e('p', { role: 'status' }, message) : null,
      );
    }

    function GroupingRepairOverlay() {
      const [notice, setNotice] = useState(null),
        [error, setError] = useState('');
      const seen = useRef({ candidate: '', dismissed: '' }),
        dialog = useRef(null);
      useEffect(() => {
        let alive = true,
          checking = false;
        const check = async () => {
          if (checking) return;
          checking = true;
          try {
            const d = await API.grouping();
            if (!alive || !d.ok) return;
            if (!d.count) {
              seen.current = { candidate: '', dismissed: '' };
              setNotice(null);
              return;
            }
            const stable = seen.current.candidate === d.signature;
            seen.current.candidate = d.signature;
            if (!d.enabled || d.busy || !stable || seen.current.dismissed === d.signature) return;
            // Defer while another native dialog is open, preserving its input.
            if (typeof document !== 'undefined' && document.querySelector('dialog[open]') && !dialog.current?.open) return;
            setNotice(d);
          } catch {
            /* Retry the local diagnosis on the next poll. */
          } finally {
            checking = false;
          }
        };
        check();
        const timer = setInterval(check, 5000);
        return () => {
          alive = false;
          clearInterval(timer);
        };
      }, []);
      useEffect(() => {
        if (!notice || !dialog.current) return;
        const panel = dialog.current,
          previous = document.activeElement;
        if (!panel.open) panel.showModal();
        return () => {
          if (panel.open) panel.close();
          previous?.focus?.();
        };
      }, [Boolean(notice)]);
      const dismiss = () => {
        seen.current.dismissed = notice.signature;
        setNotice(null);
      };
      if (!notice) return null;
      return e(
        'dialog',
        {
          className: 'dss-startup-dialog dss-grouping-notice',
          ref: dialog,
          role: 'dialog',
          'aria-modal': true,
          'aria-label': '未分组会话修复',
          onCancel: dismiss,
          onKeyDown: event => event.stopPropagation(),
        },
        e('div', { className: 'dss-startup-kicker' }, 'ChatSync'),
        e('h2', null, '发现 ' + notice.count + ' 个未分组会话'),
        error ? e('p', { className: 'dss-err', role: 'alert' }, error) : null,
        e(
          'div',
          { className: 'dss-startup-actions' },
          e(
            'button',
            {
              type: 'button',
              className: 'dss-pill dss-startup-primary',
              onClick: () => {
                try {
                  openRepairPage({ mode: 'grouping' });
                  dismiss();
                } catch (err) {
                  setError(err.message);
                }
              },
            },
            '去处理',
          ),
          e('button', { type: 'button', className: 'dss-pill', onClick: dismiss }, '稍后处理'),
        ),
      );
    }

    function RecoveryCenter({ busy, lastSyncAt }) {
      const [records, setRecords] = useState(null);
      const [error, setError] = useState('');
      const [open, setOpen] = useState(false);

      const load = () =>
        API.recovery()
          .then(d => {
            if (!d.ok) throw new Error(d.error);
            setRecords(d.records);
            setError('');
          })
          .catch(err => setError(err.message || String(err)));
      useEffect(() => {
        load();
      }, [lastSyncAt]);
      const newest = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);
      const history = (records?.filter(record => record.category === 'history') || []).sort(newest);
      const attention = (records?.filter(record => record.category !== 'history') || []).sort(newest);
      const status =
        records === null
          ? '正在读取…'
          : records.length + ' 条记录 · 待查看 ' + attention.length + ' 条 · 留存备份 ' + history.length + ' 条';
      const list = (title, rows) =>
        rows.length
          ? [
              e('h3', { key: title, className: 'dss-subtitle' }, title + '（' + rows.length + '）'),
              e(
                'div',
                { key: title + '-list', className: 'dss-recovery-list' },
                rows.map(record => e(RecoveryItem, { key: record.id, record, busy, onRestored: load })),
              ),
            ]
          : [];
      return e(
        'div',
        { className: 'dss-stack' },
        e('p', { className: 'dss-desc' }, '查看同步、迁移或修复前保存的版本，找回缺失的消息或文件。'),
        error
          ? e(
              'div',
              { className: 'dss-err', role: 'alert' },
              error,
              e('button', { type: 'button', className: 'dss-pill', onClick: load }, '重新读取'),
            )
          : e(
              'div',
              { className: 'dss-storage-head' },
              e('span', { className: 'dss-desc', role: 'status' }, status),
              records?.length ? pill('查看', () => setOpen(true)) : null,
            ),
        open
          ? e(
              Modal,
              {
                title: '找回同步前的内容',
                wide: true,
                onClose: () => setOpen(false),
              },
              dialogBody(...list('待查看', attention), ...list('留存备份', history)),
              dialogActions(
                '',
                pill('关闭', () => setOpen(false)),
              ),
            )
          : null,
      );
    }
    // Where the sync page was when a sub-page opened, so returning lands in the same place.
    // The section is found again by its heading; the page re-renders from scratch.
    const RETURN_ANCHORS = '.dss-sec, .dss-setting-card';
    let returnPosition = null;
    function anchorKey(node) {
      return node.querySelector('h2, .dss-card-title, .dss-h')?.textContent || '';
    }
    function rememberPosition() {
      if (typeof document === 'undefined') return;
      const from = document.activeElement?.closest?.(RETURN_ANCHORS);
      if (from) returnPosition = { key: anchorKey(from), top: from.getBoundingClientRect().top };
    }
    function scrollParent(node) {
      for (let el = node.parentElement; el; el = el.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) return el;
      }
      return document.scrollingElement;
    }
    function restorePosition(tries = 30) {
      if (!returnPosition || typeof document === 'undefined') return;
      const target = [...document.querySelectorAll(RETURN_ANCHORS)].find(node => anchorKey(node) === returnPosition.key);
      if (!target) {
        if (tries > 0) requestAnimationFrame(() => restorePosition(tries - 1));
        else returnPosition = null;
        return;
      }
      const container = scrollParent(target);
      if (container) container.scrollTop += target.getBoundingClientRect().top - returnPosition.top;
      returnPosition = null;
    }
    function Section(props) {
      const { busy, status, statusError, progress, run, refresh, review } = useSync();
      // The settings.section owner passes its close action for flows leaving the modal.
      const openRepair = request => {
        rememberPosition();
        openRepairPage(request);
        props?.close?.();
      };
      const runRef = useRef(null);
      const [setupStep, setSetupStep] = useState(null);
      const [page, setPage] = useState(null);
      const [settingsPending, setSettingsPending] = useState(false);
      const stepIds = ['dss-connect', 'dss-scope', 'dss-run', 'dss-result'];
      const goToStep = number => {
        setSetupStep(number);
        setPage('setup');
        if (typeof document !== 'undefined') {
          const target = document.getElementById(stepIds[number - 1]);
          target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
          target?.focus?.({ preventScroll: true });
        }
      };
      const configured = Boolean(status?.remote);
      const currentPage = page || (!status ? 'loading' : configured ? 'sync' : 'setup');
      const nextStep = setupStep || 1;
      const showRun = currentPage === 'sync' || (currentPage === 'setup' && nextStep === 3);
      useEffect(() => {
        if (currentPage === 'sync' && typeof requestAnimationFrame === 'function')
          requestAnimationFrame(() => restorePosition());
      }, [currentPage]);
      const [autoRestart, setAutoRestart] = useState(null); // null=加载中
      /* 读取/切换「同步后自动重启修复」开关 */
      useEffect(() => {
        let alive = true;
        API.config()
          .then(d => {
            if (alive && d && d.ok) setAutoRestart(d.config && d.config.autoRestartAfterRepair === true);
          })
          .catch(() => {});
        return () => {
          alive = false;
        };
      }, []);
      const toggleAutoRestart = () => {
        const next = !(autoRestart === true);
        setAutoRestart(next);
        API.saveConfig({ autoRestartAfterRepair: next })
          .then(d => {
            if (d && d.ok) bubble(null, next ? '同步后分组检查已开启' : '同步后分组检查已关闭', true);
            else {
              setAutoRestart(!next);
              bubble(null, (d && d.error) || '设置失败', false);
            }
          })
          .catch(err => {
            setAutoRestart(!next);
            bubble(null, err.message || String(err), false);
          });
      };
      const onRun = () => {
        if (settingsPending) return Promise.resolve();
        setPage('sync');
        refresh();
        return run(runRef.current);
      };
      const detail = useMemo(() => (status ? lastDetailText(status.lastDetail) : ''), [status]);
      const currentNotice = status && syncMessagePresentation(status.lastMessage, status.lastOk, status.lastDetail).current;
      const verificationPending = status?.dataVerificationPending ?? status?.lastDetail?.dataVerificationPending;
      const repairQueued = status?.queuedRepairs > 0;

      const statusDesc = (() => {
        if (!status) return '正在读取同步状态…';
        if (status.gitMissing) return '未检测到 git,无法同步 —— 请先安装 git。';
        if (!status.remote) {
          if (status.autoRepo === false) return '仅本地快照 · 未上传';
          if (status.remoteNotice) return '尚未连接仓库 · ' + status.remoteNotice;
          return '尚未连接仓库 · 同步时创建或复用 dsh-sync';
        }
        const state = verificationPending
          ? '修复完成，待你核对'
          : repairQueued
            ? '有修复待应用'
            : status.lastDetail?.cancelled
              ? '已取消'
              : status.lastDetail?.needsReview
                ? '等待确认'
                : status.lastOk === false
                  ? '同步异常'
                  : status.lastDetail?.downloadPending
                    ? '有内容待取回'
                    : status.lastDetail?.settingsPause
                      ? '设置暂停同步（DSH 版本不同）'
                      : status.lastOk === true
                        ? '同步正常'
                        : '尚未同步';
        return (
          (status.auto ? '自动同步已开启' : '自动同步已关闭') +
          ' · ' +
          state +
          (status.ungroupedCount > 0 ? ' · ' + status.ungroupedCount + ' 个会话未分组' : '')
        );
      })();

      return e(
        'div',
        { className: 'dss-wrap' },
        e('style', null, STYLE),
        e(UpdateNotice, null),
        currentPage === 'loading' ? e('div', { className: 'dss-desc', role: 'status' }, '正在读取同步状态…') : null,
        statusError
          ? e(
              'div',
              { className: 'dss-err', role: 'alert' },
              statusError,
              e(
                'button',
                { type: 'button', className: 'dss-pill', onClick: refresh, style: { marginLeft: '8px' } },
                '重新读取状态',
              ),
            )
          : null,
        currentPage === 'setup'
          ? e(
              'div',
              { className: 'dss-onboarding' },
              e(
                'div',
                { className: 'dss-daily-heading' },
                e('div', { className: 'dss-onboarding-title' }, '第一次设置'),
                e(SidebarVisibilityToggle),
              ),
              e('div', { className: 'dss-desc' }, '只需设置一次，之后直接同步。'),
              e(
                'nav',
                { className: 'dss-steps', 'aria-label': '同步设置步骤' },
                ['同步仓库', '选择内容', '首次同步'].map((label, i) =>
                  e(
                    'button',
                    {
                      key: i,
                      type: 'button',
                      disabled: settingsPending || busy,
                      className: 'dss-step-link',
                      'aria-current': nextStep === i + 1 ? 'step' : undefined,
                      onClick: () => goToStep(i + 1),
                    },
                    i + 1 + '. ' + label,
                  ),
                ),
              ),
            )
          : e(
              'div',
              { className: 'dss-daily' },
              e(
                'div',
                { className: 'dss-daily-heading' },
                e('h1', { className: 'dss-onboarding-title' }, '日常同步'),
                e(SidebarVisibilityToggle),
              ),
            ),
        currentPage === 'setup' && nextStep === 2
          ? e(SyncPreferences, {
              setup: true,
              busy,
              onSavingChange: setSettingsPending,
              onChanged: refresh,
              onSaved: () => goToStep(3),
            })
          : null,
        currentPage === 'setup' && nextStep === 1
          ? e(ConnectionSettings, {
              setup: true,
              remote: status?.remote,
              branch: status?.branch,
              busy,
              onSaved: () => {
                refresh();
                goToStep(2);
              },
            })
          : null,
        /* —— 同步组:状态 + 立即同步 —— */
        showRun
          ? e(
              'div',
              { className: 'dss-sec', id: 'dss-run', tabIndex: -1 },
              e(
                'div',
                { className: 'dss-rowline' },
                e(
                  'div',
                  { className: 'dss-rowtext' },
                  currentPage === 'setup'
                    ? stepHeading(3, '首次同步')
                    : e('h2', { className: 'dss-section-title' }, '同步状态'),
                  busy
                    ? [
                        e(
                          'div',
                          { className: 'dss-prog' },
                          e(SyncIcon, { spin: true }),
                          (progress && progress.label) || '同步中…',
                          progress && progress.startedAt
                            ? e(ElapsedText, { className: 'dss-desc', startedAt: progress.startedAt, prefix: '· ' })
                            : null,
                        ),
                        progress && progress.transfer ? e(TransferLine, { t: progress.transfer }) : null,
                      ]
                    : e('div', null, e('div', { className: 'dss-desc' }, statusDesc)),
                ),
                e(
                  'button',
                  {
                    type: 'button',
                    className: 'dss-pill dss-primary',
                    ref: runRef,
                    disabled: busy || settingsPending || Boolean(status && status.gitMissing),
                    title: '取回远端更新并上传本机改动',
                    onClick: onRun,
                  },
                  e(SyncIcon, { spin: busy }),
                  busy ? '同步中' : '立即同步',
                ),
              ),
              e(TransferReview, { review, busy: busy || settingsPending, onConfirm: id => run(runRef.current, id) }),
              !busy && currentNotice
                ? e(
                    'div',
                    { className: 'dss-current-status', role: 'status', style: { color: '#4d6bfe' } },
                    status.lastMessage,
                  )
                : null,
              verificationPending || repairQueued
                ? e(
                    'div',
                    { className: 'dss-guide', role: 'status' },
                    e(
                      'div',
                      { className: 'dss-h' },
                      verificationPending ? '同步已暂停：修复完成，待你核对' : '同步已暂停：有修复待执行',
                    ),
                    e(
                      'p',
                      { className: 'dss-desc' },
                      verificationPending
                        ? '先打开修复过的会话，检查消息、附件及所在项目。检查无误后，在下方确认，再点「立即同步」。本轮未上传或下载。'
                        : '修复已安排。请打开处理页执行或取消修复，再继续同步。',
                    ),
                    e(
                      'button',
                      {
                        type: 'button',
                        className: 'dss-pill',
                        disabled: busy || settingsPending,
                        'aria-controls': 'dss-repair-page',
                        onClick: () => openRepair({ mode: 'all' }),
                      },
                      verificationPending ? '前往核对修复结果' : '前往处理修复安排',
                    ),
                  )
                : null,
              !busy && status?.lastOk === false
                ? e(SyncIssues, { issues: status.lastDetail?.issues, detail: status.lastDetail })
                : null,
              e(NetworkStatus, { busy, remote: status?.remote }),
              /* 上次结果明细:错误保留很久便于排障 */
              detail
                ? e(
                    'details',
                    { open: status && status.lastOk === false ? true : undefined },
                    e(
                      'summary',
                      null,
                      '上次同步详情' +
                        (status && status.lastSyncAt ? ' · ' + new Date(status.lastSyncAt).toLocaleString() : ''),
                    ),
                    e('div', { className: status && status.lastOk === false ? 'dss-err' : 'dss-desc' }, detail),
                  )
                : status && status.lastOk === false && status.lastMessage
                  ? e('div', { className: 'dss-err' }, status.lastMessage)
                  : null,
            )
          : null,
        e('div', { className: 'dss-feedback', 'aria-live': 'polite' }),
        currentPage === 'sync'
          ? e(
              'div',
              { className: 'dss-sec dss-settings-group', 'data-sync-settings': true },
              e(
                'div',
                { className: 'dss-settings-body' },
                e(SyncPreferences, { busy, onSavingChange: setSettingsPending, onChanged: refresh }),
                e(ConnectionSettings, {
                  remote: status?.remote,
                  branch: status?.branch,
                  busy: busy || settingsPending,
                  onSaved: refresh,
                }),
              ),
            )
          : null,
        currentPage === 'sync'
          ? e(
              'section',
              { className: 'dss-sec', 'data-sync-recovery': true },
              e('h2', { className: 'dss-section-title' }, '找回同步前的内容（实验性）'),
              e(RecoveryCenter, { busy: busy || settingsPending, lastSyncAt: status?.lastSyncAt }),
            )
          : null,
        currentPage === 'sync'
          ? e(StorageOverview, { busy: busy || settingsPending, remote: Boolean(status?.remote) })
          : null,
        currentPage === 'sync'
          ? e(
              'section',
              { className: 'dss-sec' },
              e('h2', { className: 'dss-section-title' }, '修复会话问题（实验性）'),
              e('p', { className: 'dss-desc' }, '会话未分组、消息打不开或项目归属不对时，在这里检查并修复。'),
              e(
                'div',
                { className: 'dss-rowline', 'data-grouping-setting': true },
                e('span', null, '同步后自动检查分组'),
                autoRestart === null
                  ? e('span', { className: 'dss-desc' }, '正在读取…')
                  : e(
                      'button',
                      {
                        type: 'button',
                        className: 'dss-switch' + (autoRestart ? ' dss-switch-on' : ''),
                        role: 'switch',
                        'aria-checked': autoRestart,
                        'aria-label': '同步后分组检查',
                        disabled: busy || settingsPending,
                        onClick: toggleAutoRestart,
                      },
                      e('span', { className: 'dss-switch-knob' }),
                    ),
              ),
              e(
                'button',
                { type: 'button', className: 'dss-pill', onClick: () => openRepair({ mode: 'all' }) },
                '检查会话问题',
              ),
            )
          : null,
        /* —— 本机新创建的工作区:路径已按本机主目录重映射,可换位置 —— */
        (() => {
          if (!showRun) return null;
          const created =
            status && status.lastDetail && status.lastDetail.workspaces && status.lastDetail.workspaces.created;
          if (!Array.isArray(created) || !created.length) return null;
          return e(
            'div',
            { className: 'dss-sec' },
            e('div', { className: 'dss-h' }, '本机新创建的工作区'),
            created.map(w =>
              e(
                'div',
                { key: w.id, className: 'dss-wsbanner' },
                e(
                  'div',
                  { className: 'dss-wsbanner-text' },
                  e('div', { className: 'dss-wsbanner-title' }, '工作区「' + (w.title || w.id) + '」已在本机创建'),
                  e('div', { className: 'dss-confmeta' }, '路径: ' + w.path),
                  w.recorded && String(w.recorded).toLowerCase() !== String(w.path).toLowerCase()
                    ? e('div', { className: 'dss-confmeta' }, '记录路径: ' + w.recorded + '(按本机主目录自动重映射)')
                    : null,
                ),
                e(
                  'div',
                  { className: 'dss-confbtns' },
                  e(
                    'button',
                    {
                      type: 'button',
                      className: 'dss-btn',
                      onClick: () => {
                        const p = window.prompt(
                          '为工作区「' + (w.title || w.id) + '」选择本机文件夹(留空则恢复按记录路径):',
                          w.path,
                        );
                        if (p === null) return;
                        API.workspacePath(w.id, p.trim())
                          .then(d => {
                            if (d && d.ok) {
                              bubble(null, d.path ? '已换位置: ' + d.path : '已恢复默认', true);
                              refresh();
                              run(runRef.current);
                            } else bubble(null, (d && d.error) || '设置失败', false);
                          })
                          .catch(err => bubble(null, err.message || String(err), false));
                      },
                    },
                    '换位置',
                  ),
                  e(
                    'button',
                    {
                      type: 'button',
                      className: 'dss-btn',
                      onClick: () => {
                        API.workspacePath(w.id, '')
                          .then(d => {
                            if (d && d.ok) {
                              bubble(null, '已恢复按记录路径', true);
                              refresh();
                            } else bubble(null, (d && d.error) || '设置失败', false);
                          })
                          .catch(err => bubble(null, err.message || String(err), false));
                      },
                    },
                    '恢复默认',
                  ),
                ),
              ),
            ),
          );
        })(),
      );
    }
    /* ---------- 同步仓库与本机存储 ---------- */
    // One section with a summary line per kind; lists, choices and confirmations open
    // in a dialog whose body scrolls while its buttons stay in view.
    function Modal({ title, note, wide = false, onClose, children }) {
      const dialog = useRef(null);
      useDialogWheel(dialog);
      useEffect(() => {
        const node = dialog.current;
        if (node && !node.open) node.showModal?.();
        return () => {
          if (node?.open) node.close();
        };
      }, []);
      return e(
        'dialog',
        {
          ref: dialog,
          className: 'dss-confirm-dialog' + (wide ? ' dss-dialog-wide' : ''),
          'aria-modal': true,
          'aria-label': title,
          onCancel: event => {
            event.preventDefault();
            onClose();
          },
          onKeyDown: event => event.stopPropagation(),
        },
        e(
          'div',
          { className: 'dss-confirm-head' },
          e('h2', null, title),
          note ? e('p', { className: 'dss-desc' }, note) : null,
        ),
        children,
      );
    }
    function dialogBody(...children) {
      return e('div', { className: 'dss-confirm-body' }, ...children);
    }
    function dialogActions(status, ...buttons) {
      return e(
        'div',
        { className: 'dss-confirm-actions' },
        e('span', { className: 'dss-confirm-status' }, status || ''),
        ...buttons,
      );
    }
    function pill(label, onClick, { disabled = false, kind = '' } = {}) {
      return e(
        'button',
        { type: 'button', className: 'dss-pill' + (kind ? ' dss-' + kind : ''), disabled, onClick },
        label,
      );
    }
    // A folded group: one row with a select-all box, a count and a toggle.
    function PickGroup({ title, note, ids, selected, disabled, open, onToggleOpen, onPick, children }) {
      const selectable = ids.filter(Boolean);
      const all = selectable.length > 0 && selectable.every(id => selected.includes(id));
      return e(
        'div',
        { className: 'dss-group' },
        e(
          'div',
          { className: 'dss-group-row' },
          e('input', {
            type: 'checkbox',
            'aria-label': '选中「' + title + '」中的全部',
            checked: all,
            disabled: disabled || !selectable.length,
            onChange: event => onPick(selectable, event.target.checked),
          }),
          e(
            'div',
            { className: 'dss-group-text' },
            e('span', null, title),
            note ? e('small', { className: 'dss-desc' }, note) : null,
          ),
          e(
            'button',
            { type: 'button', className: 'dss-link', 'aria-expanded': Boolean(open), onClick: onToggleOpen },
            open ? '收起' : '展开',
          ),
        ),
        open ? e('div', { className: 'dss-group-items' }, children) : null,
      );
    }
    function pickRow({ key, label, detail, checked, disabled, onChange }) {
      return e(
        'label',
        { key, className: 'dss-pick' },
        e('input', {
          type: 'checkbox',
          'aria-label': label,
          checked,
          disabled,
          onChange: event => onChange(event.target.checked),
        }),
        e('span', { className: 'dss-choice' }, label, detail ? e('small', null, detail) : null),
      );
    }
    const togglePick = (setSelected, ids, on) =>
      setSelected(old => (on ? [...new Set([...old, ...ids])] : old.filter(id => !ids.includes(id))));

    /* —— 同步的会话 —— */
    function sessionLabel(session) {
      return session.title || '未命名会话 · ' + session.id.slice(-8);
    }
    function sessionGroups(sessions) {
      return [
        {
          key: 'visible',
          title: '在 DSH 中可见',
          rows: sessions.filter(s => !s.archived && s.project !== null),
        },
        { key: 'archived', title: '已归档', rows: sessions.filter(s => s.archived) },
        {
          key: 'hidden',
          title: '在 DSH 中看不到',
          note: '没有登记在任何项目下',
          rows: sessions.filter(s => !s.archived && s.project === null),
        },
      ].filter(group => group.rows.length);
    }
    function sessionsSummary(data) {
      const archived = data.sessions.filter(s => s.archived).length,
        hidden = data.sessions.filter(s => !s.archived && s.project === null).length;
      const parts = [archived ? '已归档 ' + archived : '', hidden ? 'DSH 中看不到 ' + hidden : ''].filter(Boolean);
      return data.sessions.length + ' 个' + (parts.length ? '（' + parts.join('，') + '）' : '');
    }
    // The first messages of a session, loaded when the user asks for them.
    function SessionPreview({ id }) {
      const [state, setState] = useState(null);
      const load = async () => {
        setState({ loading: true });
        try {
          const d = await API.sessionPreview(id);
          if (!d?.ok) throw new Error(d?.error || '读取失败');
          setState({ data: d });
        } catch (err) {
          setState({ error: err.message || String(err) });
        }
      };
      if (!state) return e('button', { type: 'button', className: 'dss-link', onClick: load }, '预览');
      if (state.loading) return e('span', { className: 'dss-desc' }, '正在读取…');
      if (state.error) return e('span', { className: 'dss-err' }, state.error);
      const d = state.data;
      return e(
        'div',
        { className: 'dss-session-preview' },
        e(
          'small',
          { className: 'dss-desc' },
          d.messages +
            ' 条提问' +
            (d.firstAt ? ' · ' + new Date(d.firstAt).toLocaleString() : '') +
            (d.source === 'history' ? ' · 只在同步历史中' : ''),
        ),
        d.preview.length
          ? d.preview.map((text, i) => e('p', { key: i }, text))
          : e('p', { className: 'dss-desc' }, '没有文字提问'),
      );
    }
    function SessionsDialog({ data, busy, focus, onClose, onDone }) {
      const focused = focus ? sessionGroups(data.sessions).find(group => group.key === focus) : null;
      const [selected, setSelected] = useState(() => (focused ? focused.rows.map(s => s.id) : [])),
        [expanded, setExpanded] = useState(() => (focus ? { [focus]: true } : {})),
        [confirming, setConfirming] = useState(false),
        [pending, setPending] = useState(false),
        [error, setError] = useState('');
      const blocked = busy || pending;
      const chosen = data.sessions.filter(s => selected.includes(s.id));
      const remove = async () => {
        setPending(true);
        setError('');
        try {
          const d = await API.removeSessions(selected);
          if (!d?.ok) throw new Error(d?.error || '移除失败，请重试');
          onDone('已把 ' + selected.length + ' 个会话移出同步，下次同步时从同步仓库删除。');
        } catch (err) {
          setError(err.message || String(err));
        } finally {
          setPending(false);
        }
      };
      if (confirming)
        return e(
          Modal,
          {
            title: '把 ' + chosen.length + ' 个会话移出同步',
            note: '所有电脑停止同步这些会话，下次同步时从同步仓库删除。各电脑上的副本留在原处。',
            onClose,
          },
          dialogBody(
            error ? e('div', { className: 'dss-err', role: 'alert' }, error) : null,
            chosen.map(s =>
              e(
                'div',
                { key: s.id, className: 'dss-confirm-row' },
                e('span', null, sessionLabel(s)),
                e('span', { className: 'dss-desc' }, s.project || '未登记'),
              ),
            ),
          ),
          dialogActions(
            '',
            pill('返回', () => setConfirming(false), { disabled: pending }),
            pill(pending ? '正在处理…' : '移出同步', remove, { disabled: blocked, kind: 'danger' }),
          ),
        );
      return e(
        Modal,
        {
          title: '同步的会话',
          note:
            (data.sharedKnown ? '同步仓库与这台电脑' : '这台电脑') +
            '共有 ' +
            data.sessions.length +
            ' 个会话' +
            (data.removedCount ? '，另有 ' + data.removedCount + ' 个已移出同步' : '') +
            '。选中的会话会从同步仓库删除。',
          wide: true,
          onClose,
        },
        dialogBody(
          ...sessionGroups(data.sessions).map(group =>
            e(
              PickGroup,
              {
                key: group.key,
                title: group.title + ' · ' + group.rows.length + ' 个',
                note: group.note,
                ids: group.rows.map(s => s.id),
                selected,
                disabled: blocked,
                open: expanded[group.key],
                onToggleOpen: () => setExpanded(old => ({ ...old, [group.key]: !old[group.key] })),
                onPick: (ids, on) => togglePick(setSelected, ids, on),
              },
              group.rows.map(session =>
                e(
                  'div',
                  { key: session.id, className: 'dss-session-row' },
                  pickRow({
                    key: 'pick',
                    label: sessionLabel(session),
                    detail:
                      (session.project ? session.project + ' · ' : '') +
                      (session.updatedAt ? new Date(session.updatedAt).toLocaleString() : '') +
                      (session.onThisComputer ? '' : ' · 这台电脑上没有'),
                    checked: selected.includes(session.id),
                    disabled: blocked,
                    onChange: on => togglePick(setSelected, [session.id], on),
                  }),
                  e(SessionPreview, { id: session.id }),
                ),
              ),
            ),
          ),
        ),
        dialogActions(
          selected.length ? '已选 ' + selected.length + ' 个' : '',
          pill('关闭', onClose),
          pill('移出同步…', () => setConfirming(true), { disabled: blocked || !selected.length }),
        ),
      );
    }

    /* —— 同步仓库占用 —— */
    function usageSummary(data) {
      return (
        '当前内容 ' +
        fmtBytes(data.currentBytes) +
        '；同步分支历史 ' +
        fmtBytes(data.historyBytes) +
        (data.localOtherBytes ? '；本机另存旧历史 ' + fmtBytes(data.localOtherBytes) : '')
      );
    }
    // What each row can do: sessions leave the sync, old files leave the repository.
    const USAGE_ACTIONS = {
      archived: ['移出同步', 'sessions'],
      hidden: ['移出同步', 'sessions'],
      leftover: ['移除', 'remoteFiles'],
    };
    function UsageDialog({ data, busy, onClose, onRefresh, onOpen }) {
      const rows = data.groups.filter(g => g.files || g.historyBytes);
      return e(
        Modal,
        {
          title: '同步仓库占用',
          note:
            '本机可见的同步分支：当前内容 ' +
            fmtBytes(data.currentBytes) +
            '，历史版本 ' +
            fmtBytes(data.historyBytes) +
            '，目录与提交记录 ' +
            fmtBytes(data.structureBytes) +
            '。' +
            (data.localBytes != null ? '这台电脑的同步副本共占 ' + fmtBytes(data.localBytes) + '。' : ''),
          wide: true,
          onClose,
        },
        dialogBody(
          e(
            'div',
            { className: 'dss-usage-table' },
            e(
              'div',
              { className: 'dss-usage-row dss-usage-head' },
              e('span', null, '内容'),
              e('span', null, '当前'),
              e('span', null, '历史版本'),
              e('span', null, ''),
            ),
            rows.map(g => {
              const action = g.files ? USAGE_ACTIONS[g.id] : null;
              return e(
                'div',
                { key: g.id, className: 'dss-usage-row', 'data-usage-row': g.id },
                e('span', null, g.title),
                e('span', null, g.files + ' 个 · ' + fmtBytes(g.storedBytes)),
                e('span', null, fmtBytes(g.historyBytes)),
                action
                  ? e(
                      'button',
                      {
                        type: 'button',
                        className: 'dss-link',
                        disabled: busy,
                        onClick: () => onOpen(action[1], g.id),
                      },
                      action[0],
                    )
                  : e('span'),
              );
            }),
          ),
          e(
            'div',
            { className: 'dss-history-bar' },
            e(
              'div',
              { className: 'dss-group-text' },
              e('span', null, '历史版本 ' + fmtBytes(data.historyBytes) + ' · ' + data.commits + ' 次同步记录'),
              e(
                'small',
                { className: 'dss-desc' },
                '这些是 chatsync 每次同步产生的 Git 提交，不是 DSH 自带数据。新电脑只取当前快照；同步仓库可能保留更多旧历史，可打开仓库查看。',
              ),
            ),
            pill('清除历史版本…', () => onOpen('history'), { disabled: busy || (data.commits <= 1 && !data.shallow) }),
            data.repositoryUrl
              ? data.repositoryLabel === 'GitHub'
                ? helpLink('在 GitHub 查看历史', data.repositoryUrl + '/commits/' + encodeURIComponent(data.branch))
                : helpLink('在 ' + (data.repositoryLabel || '网页') + ' 查看仓库', data.repositoryUrl)
              : null,
          ),
          data.localOtherBytes
            ? e(
                'div',
                { className: 'dss-history-bar', 'data-local-history': true },
                e(
                  'div',
                  { className: 'dss-group-text' },
                  e('span', null, '本机另存的旧历史 ' + fmtBytes(data.localOtherBytes)),
                  e(
                    'small',
                    { className: 'dss-desc' },
                    '同步分支已不包含、只在这台电脑的同步副本中保留的旧提交，例如早先版本清除历史后留下的同步前备份。新电脑不会下载它们。',
                  ),
                ),
                pill('回收本机空间…', () => onOpen('localHistory'), { disabled: busy }),
              )
            : null,
          e(
            'p',
            { className: 'dss-desc' },
            data.branches
              ? '同步仓库另有项目分支 ' +
                  data.branches.project +
                  ' 个、同步前备份分支 ' +
                  data.branches.backup +
                  ' 个、电脑同步回执 ' +
                  data.branches.device +
                  ' 个' +
                  (data.branches.other ? '、其他分支 ' + data.branches.other + ' 个' : '') +
                  '。新电脑只下载同步分支和仍在用的项目分支。'
              : '连不上同步仓库，没有统计其他分支。',
          ),
        ),
        dialogActions('大小按压缩后的存储计算', pill('重新统计', onRefresh, { disabled: busy }), pill('关闭', onClose)),
      );
    }

    /* —— 清除历史版本 —— */
    function HistoryDialog({ busy, onClose, onDone }) {
      const [preview, setPreview] = useState(null),
        [retired, setRetired] = useState([]),
        [deleteBranches, setDeleteBranches] = useState(false),
        [confirming, setConfirming] = useState(false),
        [pending, setPending] = useState(true),
        [error, setError] = useState('');
      const load = async () => {
        setPending(true);
        setError('');
        try {
          const d = await API.historyRebuild();
          if (!d?.ok) throw new Error(d?.error || '检查失败，请重试');
          setPreview(d);
        } catch (err) {
          setError(err.message || String(err));
        } finally {
          setPending(false);
        }
      };
      useEffect(() => {
        load();
      }, []);
      const blocked = busy || pending;
      const waiting = preview ? preview.blockers.filter(b => !retired.includes(b.deviceId)) : [];
      const apply = async () => {
        setPending(true);
        setError('');
        try {
          const d = await API.applyHistoryRebuild({
            previewId: preview.previewId,
            retiredDevices: retired,
            deleteBackupBranches: deleteBranches,
          });
          if (!d?.ok) throw new Error(d?.error || '没有完成，请重新检查');
          onDone(
            (d.commit ? '同步分支已改为只含当前内容。' : '') +
              (d.deletedBranches?.length ? '已删除 ' + d.deletedBranches.length + ' 个同步前备份分支。' : '') +
              (d.branchError || '') +
              (d.localCleanupError || '') +
              (d.backup ? '旧历史保留在同步仓库的 ' + d.backup + ' 分支，没有生成本机备份。' : ''),
          );
        } catch (err) {
          setError(err.message || String(err));
          setConfirming(false);
        } finally {
          setPending(false);
        }
      };
      const errorLine = error ? e('div', { className: 'dss-err', role: 'alert' }, error) : null;
      if (confirming)
        return e(
          Modal,
          { title: '清除历史版本', note: '同步分支将只保留当前内容；旧历史保留在同步仓库的归档分支。', onClose },
          dialogBody(
            errorLine,
            e(
              'ul',
              { className: 'dss-steps' },
              e('li', null, '旧历史留在同步仓库的归档分支，不下载、不生成本机备份。'),
              e('li', null, '把同步仓库中的同步分支换成只含当前内容的一次记录。'),
              e('li', null, '回收这台电脑同步副本中的旧历史；同步仓库总占用不会因此清零。'),
              deleteBranches ? e('li', null, '删除 ' + preview.backupBranches.length + ' 个同步前备份分支。') : null,
              e('li', null, '其他电脑下次同步时自动改用新的历史，各电脑上的数据不变。'),
            ),
          ),
          dialogActions(
            '',
            pill('返回', () => setConfirming(false), { disabled: pending }),
            pill(pending ? '正在清除…' : '清除', apply, { disabled: blocked, kind: 'danger' }),
          ),
        );
      return e(
        Modal,
        {
          title: '清除历史版本',
          note: '清除后，同步分支只保留当前内容，并回收本机旧历史。旧历史仍保留在同步仓库的归档分支。',
          onClose,
        },
        dialogBody(
          errorLine,
          pending && !preview
            ? e('p', { className: 'dss-desc', role: 'status' }, '正在读取同步仓库与设备回执（最多 2 分钟）…')
            : null,
          preview
            ? e(
                'div',
                { className: 'dss-stack' },
                e(
                  'p',
                  { className: 'dss-desc' },
                  '本机已取回 ' +
                    preview.commits +
                    ' 次同步记录' +
                    (preview.shallow ? '（仅当前快照，同步仓库可能有更多历史）' : '') +
                    '。旧历史只保留在同步仓库，不生成完整本机备份。',
                ),
                preview.blockers.length
                  ? e(
                      'div',
                      { className: 'dss-stack' },
                      e(
                        'p',
                        { className: 'dss-err', role: 'alert' },
                        '这些电脑还不是 ' +
                          preview.minVersion +
                          ' 或更新版本。旧版本会把旧历史重新传回去，请先在它们上面升级并同步一次；不再使用的电脑可以勾选：',
                      ),
                      ...preview.blockers.map(b =>
                        pickRow({
                          key: b.deviceId,
                          label: b.deviceName + ' 已不再使用',
                          detail: b.reason + (b.appliedAt ? ' · 最后同步 ' + new Date(b.appliedAt).toLocaleString() : ''),
                          checked: retired.includes(b.deviceId),
                          disabled: blocked,
                          onChange: on =>
                            setRetired(old => (on ? [...old, b.deviceId] : old.filter(id => id !== b.deviceId))),
                        }),
                      ),
                    )
                  : null,
                preview.backupBranches.length
                  ? pickRow({
                      key: 'branches',
                      label: '同时删除同步仓库中 ' + preview.backupBranches.length + ' 个同步前备份分支',
                      detail: '同步遇到冲突时保存的远端版本。不删除的话，它们仍占用同步仓库的空间。',
                      checked: deleteBranches,
                      disabled: blocked,
                      onChange: setDeleteBranches,
                    })
                  : null,
              )
            : null,
        ),
        dialogActions(
          waiting.length ? waiting.length + ' 台电脑需要先升级' : '',
          pill('关闭', onClose),
          error ? pill('重新检查', load, { disabled: blocked }) : null,
          pill('清除…', () => setConfirming(true), {
            disabled:
              blocked || !preview || waiting.length > 0 || (preview.commits <= 1 && !preview.shallow && !deleteBranches),
          }),
        ),
      );
    }

    /* —— 回收本机另存的旧历史 —— */
    function LocalHistoryDialog({ busy, onClose, onDone }) {
      const [preview, setPreview] = useState(null),
        [pending, setPending] = useState(true),
        [error, setError] = useState('');
      const load = async () => {
        setPending(true);
        setError('');
        try {
          const d = await API.localHistory();
          if (!d?.ok) throw new Error(d?.error || '检查失败，请重试');
          setPreview(d);
        } catch (err) {
          setError(err.message || String(err));
        } finally {
          setPending(false);
        }
      };
      useEffect(() => {
        load();
      }, []);
      const removable = preview ? preview.refs.filter(r => r.removable) : [];
      const apply = async () => {
        setPending(true);
        setError('');
        try {
          const d = await API.reclaimLocalHistory({ previewId: preview.previewId });
          if (!d?.ok) throw new Error(d?.error || '没有完成，请重新检查');
          onDone(
            '已删除 ' +
              d.removed.length +
              ' 个本机旧备份引用，回收 ' +
              fmtBytes(d.freedBytes) +
              '；同步副本现占 ' +
              fmtBytes(d.totalBytes) +
              '。',
          );
        } catch (err) {
          setError(err.message || String(err));
        } finally {
          setPending(false);
        }
      };
      return e(
        Modal,
        {
          title: '回收本机空间',
          note: '只删除同步仓库仍保留着的旧备份在这台电脑的副本；同步仓库、其他电脑和 DSH 数据都不变。',
          onClose,
        },
        dialogBody(
          error ? e('div', { className: 'dss-err', role: 'alert' }, error) : null,
          pending && !preview
            ? e('p', { className: 'dss-desc', role: 'status' }, '正在核对本机副本与同步仓库中的历史…')
            : null,
          preview
            ? e(
                'div',
                { className: 'dss-stack' },
                e(
                  'p',
                  { className: 'dss-desc' },
                  '同步副本共占 ' +
                    fmtBytes(preview.totalBytes) +
                    '，其中当前同步分支 ' +
                    fmtBytes(preview.currentBytes) +
                    '。',
                ),
                preview.refs.length
                  ? e(
                      'ul',
                      { className: 'dss-steps' },
                      preview.refs.map(r =>
                        e(
                          'li',
                          { key: r.ref },
                          r.ref.replace(/^refs\/(?:heads|remotes)\//, '') +
                            ' · 另占 ' +
                            fmtBytes(r.bytes) +
                            (r.removable ? ' · 同步仓库已保留，可删除' : ' · ' + r.reason),
                        ),
                      ),
                    )
                  : e('p', { className: 'dss-desc' }, '没有占用空间的旧备份引用；可能只是尚未回收的旧对象。'),
                preview.reflogClean
                  ? null
                  : e('p', { className: 'dss-err' }, '恢复记录中还有未归档的独有提交，暂不能回收。'),
              )
            : null,
        ),
        dialogActions(
          removable.length ? '可删除 ' + removable.length + ' 个' : '',
          pill('关闭', onClose),
          error ? pill('重新检查', load, { disabled: busy || pending }) : null,
          pill(pending && preview ? '正在回收…' : '回收', apply, {
            disabled: busy || pending || !preview || !preview.reflogClean || (!removable.length && !preview.otherBytes),
            kind: 'danger',
          }),
        ),
      );
    }

    /* —— 本机备份 —— */
    function backupSummary(scan) {
      const free = scan.items.filter(i => !i.protected).reduce((sum, i) => sum + i.bytes, 0);
      if (scan.backupBytes !== undefined)
        return (
          '恢复原件 ' +
          fmtBytes(scan.backupBytes) +
          ' · 同步副本 ' +
          fmtBytes(scan.transportBytes) +
          ' · 旧版遗留 ' +
          fmtBytes(scan.legacyBytes) +
          (free ? '；可清理 ' + fmtBytes(free) : '')
        );
      return '共 ' + fmtBytes(scan.totalBytes) + (free ? '，可清理 ' + fmtBytes(free) : '，没有可清理的');
    }
    function BackupDialog({ scan, busy, onClose, onRescan }) {
      const [selected, setSelected] = useState([]),
        [expanded, setExpanded] = useState({}),
        [preview, setPreview] = useState(null),
        [separate, setSeparate] = useState(false),
        [result, setResult] = useState(null),
        [pending, setPending] = useState(false),
        [error, setError] = useState('');
      const blocked = busy || pending;
      const perform = async task => {
        setPending(true);
        setError('');
        try {
          const data = await task();
          if (!data?.ok) {
            if (data?.results) setResult(data);
            throw new Error(data?.error || '部分备份没有删除，请看逐项结果');
          }
          return data;
        } catch (err) {
          setError(err.message || '操作失败，请重试');
          return null;
        } finally {
          setPending(false);
        }
      };
      const errorLine = error ? e('div', { className: 'dss-err', role: 'alert' }, error) : null;
      if (result)
        return e(
          Modal,
          { title: '本机备份', note: '已删除 ' + fmtBytes(result.removedBytes || 0) + '。', onClose },
          dialogBody(
            errorLine,
            (result.results || []).map(row =>
              e(
                'div',
                { key: row.id, className: 'dss-confirm-row' },
                e('span', null, row.name || '所选备份'),
                e(
                  'span',
                  { className: row.ok ? 'dss-desc' : 'dss-err' },
                  row.ok ? '已删除' : row.error + (row.retainedPath ? '；仍在 ' + row.retainedPath : ''),
                ),
              ),
            ),
          ),
          dialogActions('', pill('完成', onClose)),
        );
      if (preview)
        return e(
          Modal,
          {
            title: '删除 ' + preview.items.length + ' 项本机备份',
            note: '共 ' + fmtBytes(preview.bytes) + '。' + preview.warning,
            onClose,
          },
          dialogBody(
            errorLine,
            preview.items.map(item =>
              e(
                'div',
                { key: item.id, className: 'dss-confirm-row' },
                e('code', null, item.path),
                e('span', { className: 'dss-desc' }, fmtBytes(item.bytes)),
              ),
            ),
            preview.separateConfirmation
              ? pickRow({
                  key: 'separate',
                  label: '我已核对所选原件和旧仓库，不再需要其中的独有历史，并已关闭相关编辑',
                  checked: separate,
                  disabled: blocked,
                  onChange: setSeparate,
                })
              : null,
          ),
          dialogActions(
            '',
            pill('返回', () => setPreview(null), { disabled: pending }),
            pill(
              pending ? '正在删除…' : '永久删除',
              async () => {
                const data = await perform(() =>
                  API.localStorage('apply', { token: preview.token, confirm: true, confirmSeparate: separate }),
                );
                if (data) setResult(data);
                onRescan();
              },
              { disabled: blocked || (preview.separateConfirmation && !separate), kind: 'danger' },
            ),
          ),
        );
      const bytes = scan.items.filter(i => selected.includes(i.id)).reduce((sum, i) => sum + i.bytes, 0);
      return e(
        Modal,
        {
          title: '本机存储明细',
          wide: true,
          onClose,
        },
        dialogBody(
          errorLine,
          e(
            'label',
            { className: 'dss-pick' },
            '保留最近的备份',
            e(
              'select',
              {
                value: scan.policy.retentionDays,
                disabled: blocked,
                onChange: async event => {
                  const retentionDays = Number(event.target.value);
                  const saved = await perform(() => API.localStorage('policy', { retentionDays }));
                  if (saved) {
                    setSelected([]);
                    onRescan();
                  }
                },
              },
              [
                [30, '30 天'],
                [7, '7 天'],
                [90, '90 天'],
                [180, '180 天'],
                [365, '1 年'],
                [0, '不按时间保留'],
              ].map(([value, label]) => e('option', { key: value, value }, label)),
            ),
          ),
          scan.warnings?.map((warning, i) => e('p', { key: i, className: 'dss-err' }, warning)),
          ...scan.categories
            .map(category => ({ category, items: scan.items.filter(item => item.category === category.id) }))
            .filter(({ items }) => items.length)
            .map(({ category, items }) =>
              e(
                PickGroup,
                {
                  key: category.id,
                  title: category.title + ' · ' + fmtBytes(category.bytes),
                  note: category.purpose,
                  ids: items.filter(i => !i.protected).map(i => i.id),
                  selected,
                  disabled: blocked,
                  open: expanded[category.id],
                  onToggleOpen: () => setExpanded(old => ({ ...old, [category.id]: !old[category.id] })),
                  onPick: (ids, on) => togglePick(setSelected, ids, on),
                },
                items.map(item =>
                  pickRow({
                    key: item.id,
                    label: item.name + ' · ' + fmtBytes(item.bytes),
                    detail: item.protected ? '保留：' + item.reason : item.path,
                    checked: selected.includes(item.id),
                    disabled: blocked || item.protected,
                    onChange: on => togglePick(setSelected, [item.id], on),
                  }),
                ),
              ),
            ),
          e('p', { className: 'dss-desc' }, scan.note),
        ),
        dialogActions(
          selected.length ? '已选 ' + selected.length + ' 项 · ' + fmtBytes(bytes) : '',
          pill('关闭', onClose),
          pill(
            '删除…',
            async () => {
              setSeparate(false);
              const data = await perform(() => API.localStorage('preview', { ids: selected }));
              if (data) setPreview(data);
            },
            { disabled: blocked || !selected.length },
          ),
        ),
      );
    }

    /* —— 远端旧文件 —— */
    // Older versions uploaded machine-only files. They leave the shared copy only after
    // every computer in use runs a version that keeps its own copy.
    function remoteSummary(preview) {
      if (!preview.files.length) return '没有';
      return (
        preview.files.length + ' 个' + (preview.blockers.length ? '，' + preview.blockers.length + ' 台电脑需要先升级' : '')
      );
    }
    function RemoteFilesDialog({ preview, busy, onClose, onDone }) {
      const [retired, setRetired] = useState([]),
        [confirming, setConfirming] = useState(false),
        [pending, setPending] = useState(false),
        [error, setError] = useState('');
      const blocked = busy || pending;
      const waiting = preview.blockers.filter(b => !retired.includes(b.deviceId));
      const apply = async () => {
        setPending(true);
        setError('');
        try {
          const data = await API.applyRemoteCleanup({ previewId: preview.previewId, retiredDevices: retired });
          if (!data?.ok) throw new Error(data?.error || '没有完成，请重新检查');
          onDone('已从同步仓库移除 ' + data.removed + ' 个旧文件；各电脑上的这些文件留在原处。');
        } catch (err) {
          setError(err.message || String(err));
        } finally {
          setPending(false);
        }
      };
      const errorLine = error ? e('div', { className: 'dss-err', role: 'alert' }, error) : null;
      if (confirming)
        return e(
          Modal,
          {
            title: '从同步仓库移除 ' + preview.files.length + ' 个旧文件',
            note: '同步一次，把它们从同步仓库的最新版本中删除。每台电脑上的这些文件留在原处。',
            onClose,
          },
          dialogBody(
            errorLine,
            preview.files.map(file => e('div', { key: file, className: 'dss-confirm-row' }, e('code', null, file))),
          ),
          dialogActions(
            '',
            pill('返回', () => setConfirming(false), { disabled: pending }),
            pill(pending ? '正在同步…' : '移除', apply, { disabled: blocked, kind: 'danger' }),
          ),
        );
      return e(
        Modal,
        {
          title: '远端旧文件',
          note: '旧版本上传过的插件清单、备份、脚本等本机文件，现在不再同步。',
          onClose,
        },
        dialogBody(
          errorLine,
          preview.blockers.length
            ? e(
                'div',
                { className: 'dss-stack' },
                e(
                  'p',
                  { className: 'dss-err', role: 'alert' },
                  '这些电脑还不是 ' +
                    preview.minVersion +
                    ' 或更新版本。旧版本会把远端移除当作删除本机文件，请先在它们上面升级并同步一次；不再使用的电脑可以勾选：',
                ),
                ...preview.blockers.map(b =>
                  pickRow({
                    key: b.deviceId,
                    label: b.deviceName + ' 已不再使用',
                    detail: b.reason + (b.appliedAt ? ' · 最后同步 ' + new Date(b.appliedAt).toLocaleString() : ''),
                    checked: retired.includes(b.deviceId),
                    disabled: blocked,
                    onChange: on => setRetired(old => (on ? [...old, b.deviceId] : old.filter(id => id !== b.deviceId))),
                  }),
                ),
              )
            : null,
          e('h3', { className: 'dss-subtitle' }, preview.files.length + ' 个文件'),
          preview.files.map(file => e('div', { key: file, className: 'dss-confirm-row' }, e('code', null, file))),
        ),
        dialogActions(
          waiting.length ? waiting.length + ' 台电脑需要先升级' : '',
          pill('关闭', onClose),
          pill('移除…', () => setConfirming(true), { disabled: blocked || waiting.length > 0 }),
        ),
      );
    }

    /* —— 总览 —— */
    const STORAGE_ROWS = [
      {
        key: 'sessions',
        title: '同步的会话',
        remote: true,
        action: '明细',
        load: () => API.sessions(),
        summary: sessionsSummary,
      },
      { key: 'usage', title: '同步仓库', remote: true, action: '明细', load: () => API.repoUsage(), summary: usageSummary },
      {
        key: 'backups',
        title: '本机存储',
        remote: false,
        action: '明细',
        load: () => API.localStorage(),
        summary: backupSummary,
      },
      {
        key: 'remoteFiles',
        title: '远端旧文件',
        remote: true,
        action: '明细',
        load: () => API.remoteCleanup(),
        summary: remoteSummary,
        empty: data => !data.files.length,
      },
    ];
    function StorageOverview({ busy, remote }) {
      const [results, setResults] = useState({}),
        [loading, setLoading] = useState({}),
        [open, setOpen] = useState(null),
        [message, setMessage] = useState('');
      const rows = STORAGE_ROWS.filter(row => remote || !row.remote);
      const load = async keys => {
        setLoading(old => ({ ...old, ...Object.fromEntries(keys.map(k => [k, true])) }));
        await Promise.all(
          keys.map(async key => {
            let value;
            try {
              const data = await STORAGE_ROWS.find(row => row.key === key).load();
              value = data?.ok ? { data } : { error: data?.error || '检查失败，请重试' };
            } catch (err) {
              value = { error: err.message || String(err) };
            }
            setResults(old => ({ ...old, [key]: value }));
            setLoading(old => ({ ...old, [key]: false }));
          }),
        );
      };
      const checking = rows.some(row => loading[row.key]);
      const checked = rows.some(row => results[row.key]);
      const close = () => setOpen(null);
      // After a change, the affected lines and the repository usage are checked again.
      const done = keys => text => {
        setOpen(null);
        setMessage(text);
        load(keys.filter(key => rows.some(row => row.key === key)));
      };
      const dialogProps = { busy, onClose: close };
      const data = open && results[open.key]?.data;
      const dialog =
        open?.key === 'history'
          ? e(HistoryDialog, { ...dialogProps, onDone: done(['usage', 'backups']) })
          : open?.key === 'localHistory'
            ? e(LocalHistoryDialog, { ...dialogProps, onDone: done(['usage']) })
            : !data
              ? null
              : open.key === 'sessions'
                ? e(SessionsDialog, { ...dialogProps, data, focus: open.focus, onDone: done(['sessions', 'usage']) })
                : open.key === 'usage'
                  ? e(UsageDialog, {
                      ...dialogProps,
                      data,
                      onRefresh: () => load(['usage']),
                      onOpen: (key, focus) => setOpen({ key, focus }),
                    })
                  : open.key === 'backups'
                    ? e(BackupDialog, { ...dialogProps, scan: data, onRescan: () => load(['backups']) })
                    : open.key === 'remoteFiles'
                      ? e(RemoteFilesDialog, { ...dialogProps, preview: data, onDone: done(['remoteFiles', 'usage']) })
                      : null;
      return e(
        'section',
        { className: 'dss-sec', 'data-storage-overview': true },
        e('h2', { className: 'dss-section-title' }, '同步仓库与本机存储（实验性）'),
        e(
          'div',
          { className: 'dss-storage-head' },
          e('p', { className: 'dss-desc' }, '看看同步了什么、占了多少，清理用不上的。'),
          pill(checking ? '正在检查…' : checked ? '重新检查' : '检查', () => load(rows.map(row => row.key)), {
            disabled: busy || checking,
          }),
        ),
        message ? e('div', { className: 'dss-save-state', role: 'status' }, message) : null,
        checked || checking
          ? e(
              'div',
              { className: 'dss-storage-rows' },
              rows.map(row => {
                const result = results[row.key];
                const ready = result?.data && !loading[row.key];
                return e(
                  'div',
                  { key: row.key, className: 'dss-storage-row', 'data-storage-row': row.key },
                  e('span', { className: 'dss-storage-title' }, row.title),
                  loading[row.key]
                    ? e('span', { className: 'dss-desc' }, '正在检查…')
                    : result?.error
                      ? e('span', { className: 'dss-err', role: 'alert' }, result.error)
                      : e('span', { className: 'dss-desc' }, ready ? row.summary(result.data) : ''),
                  ready && !row.empty?.(result.data)
                    ? e(
                        'button',
                        { type: 'button', className: 'dss-link', disabled: busy, onClick: () => setOpen({ key: row.key }) },
                        row.action,
                      )
                    : e('span'),
                );
              }),
            )
          : null,
        dialog,
      );
    }
    /* ---------- 挂载 ---------- */
    let stylesInjected = false;
    function injectStyles() {
      if (stylesInjected || typeof document === 'undefined') return;
      stylesInjected = true;
      try {
        const el = document.createElement('style');
        el.setAttribute('data-dsh-chatsync', '');
        el.textContent = STYLE;
        document.head.appendChild(el);
      } catch {
        /* ignore */
      }
    }
    function apply(ctx) {
      if (typeof ctx.inject === 'function')
        ctx.inject(['layout'], guarded => {
          repairNavigation = guarded.layout;
          guarded.effect(() => () => {
            if (repairNavigation === guarded.layout) repairNavigation = null;
          });
        });
      if (typeof ctx.inject === 'function')
        ctx.inject(['conversation'], guarded => {
          const restore = installSendProtection(guarded.conversation);
          guarded.effect(() => restore);
        });
      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register(
          { name: 'shell.overlay', id: 'dsh-sync-sidebar-preference', order: 90 },
          SidebarVisibilityProvider,
        ),
      );
      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register({ name: 'shell.overlay', id: 'dsh-sync-startup', order: 100 }, StartupSyncOverlay),
      );
      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register({ name: 'shell.overlay', id: 'dsh-sync-grouping', order: 110 }, GroupingRepairOverlay),
      );
      injectStyles(); // 侧栏胶囊按钮等样式全局注入,不依赖设置分节挂载
      // Same native panel contract as dshmarket; opening it never starts an upload.
      ctx.slots.inject('sidebar.panellist', () => {
        const main = ctx.slots.register({ name: 'main', key: 'dsh-sync', id: 'dsh-sync-panel' }, SyncPanel);
        const repair = ctx.slots.register(
          { name: 'main', key: 'dsh-sync-repair', id: 'dsh-sync-repair-panel' },
          RepairPage,
        );
        let removeEntry = null;
        const show = visible => {
          if (visible && !removeEntry)
            removeEntry = ctx.slots.register(
              { name: 'sidebar.panellist', id: 'dsh-sync', order: 450, label: '同步' },
              SidebarSyncIcon,
            );
          else if (!visible && removeEntry) {
            removeEntry();
            removeEntry = null;
          }
        };
        sidebarBinding = show;
        if (sidebarState.value !== null) show(sidebarState.value);
        return () => {
          if (sidebarBinding === show) sidebarBinding = null;
          removeEntry?.();
          main?.();
          repair?.();
        };
      });
      // 设置面板分节:同步状态卡(只读状态 + 上次结果(含错误) + 立即同步)
      ctx.slots.inject('settings.section', () =>
        ctx.slots.register(
          {
            name: 'settings.section',
            id: 'dsh-sync-manage',
            order: 400,
            label: '同步',
          },
          Section,
        ),
      );
    }

    module.exports = {
      name: 'dsh-chatsync',
      inject: ['slots'],
      apply,
    };
    return module.exports;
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
