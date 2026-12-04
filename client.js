// 由 scripts/build-client.mjs 生成；请修改 client.src.js 或 lib/migrate 后重新构建。
// 组成：本插件 UI + 合入的 dsh-workspace-migrate（lij0000-arch，MIT）浏览器端。
window.__ModuleLoader__.load({
  id: 'dsh-workspace-relocate',
  factory(require) {
    const ownModule = (function () {

    const React = require('react');
    const { useState, useEffect, useCallback, useMemo, useRef } = React;
    const h = React.createElement;

    const API = '/workspace-relocate/api';
    const UPDATE_CACHE_KEY = 'wrel:update-check';
    const UPDATE_CACHE_TTL = 24 * 60 * 60 * 1000;

    function readUpdateCache() {
      try {
        const raw = window.localStorage.getItem(UPDATE_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || Date.now() - parsed.at > UPDATE_CACHE_TTL) return null;
        return parsed.info || null;
      } catch { return null; }
    }
    function writeUpdateCache(info) {
      try { window.localStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify({ at: Date.now(), info })); } catch { /* ignore */ }
    }
    let nav = null;

    async function call(path, options) {
      const response = await fetch(API + path, options);
      let payload = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (!response.ok || !payload || payload.ok === false) {
        throw new Error((payload && payload.error && (payload.error.message || payload.error)) || ('请求失败：' + response.status));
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
        throw new Error((payload && payload.error && (payload.error.message || payload.error)) || ('请求失败：' + response.status));
      }
      return payload;
    }
    const syncGet = (path) => fetchJson('/workspace-relocate/api/sync' + path);
    const syncPost = (path, body) => fetchJson('/workspace-relocate/api/sync' + path, {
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

    // 渲染异常兜底：把真实错误显示在页面上，避免整块面板变空白。
    class ErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      render() {
        if (this.state.error) {
          return h('div', { className: 'wrel-wrap' },
            h('div', { className: 'wrel-error' },
              '页面渲染出错：' + String((this.state.error && (this.state.error.stack || this.state.error.message)) || this.state.error)));
        }
        return this.props.children;
      }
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

    // 通用目录选择：输入框 + 浏览（用插件的 /browse 契约）
    function DirPicker(props) {
      const [open, setOpen] = useState(false);
      const [data, setData] = useState(null);
      const [error, setError] = useState(null);
      async function go(path) {
        try { setData(await call('/browse?path=' + encodeURIComponent(path || ''))); setError(null); }
        catch (e) { setError(e.message); }
      }
      return h('div', null,
        h('div', { className: 'wrel-row' },
          h('input', {
            value: props.value || '',
            placeholder: props.placeholder || '选择目录…',
            spellCheck: false,
            style: { flex: '1 1 320px' },
            onChange: (event) => props.onChange(event.target.value),
          }),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => { setOpen((v) => !v); if (!data) go(props.value || ''); } }, open ? '收起浏览' : '浏览…')),
        open ? h('div', { className: 'wrel-picker' },
          h('div', { className: 'wrel-row' },
            h('span', { className: 'wrel-mono' }, (data && data.path) || '此电脑'),
            data && data.parent ? h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => go(data.parent) }, '上一级') : null,
            h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', 'data-primary': 'true', disabled: !(data && data.path), onClick: () => { props.onChange(data.path); setOpen(false); } }, '选此目录')),
          error ? h('p', { className: 'wrel-error' }, error) : null,
          h('div', { className: 'wrel-picker-list' }, ((data && data.entries) || []).map((entry) => h('button', {
            key: entry.path, className: 'wrel-dir', type: 'button', onClick: () => go(entry.path),
          }, entry.name)))) : null);
    }

    function formatBytes(bytes) {
      const value = Number(bytes) || 0;
      if (value < 1024) return value + ' B';
      if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
      if (value < 1024 * 1024 * 1024) return (value / 1024 / 1024).toFixed(1) + ' MB';
      return (value / 1024 / 1024 / 1024).toFixed(2) + ' GB';
    }

    function TaskProgress(props) {
      const task = props.task;
      if (!task) return null;
      const pct = task.progress && task.progress.total > 0
        ? Math.round((task.progress.current / task.progress.total) * 100)
        : (task.state === 'running' ? 10 : 100);
      return h('div', { style: { marginTop: 12 } },
        h('div', { className: 'wrel-summary' }, h('span', null, task.progress && task.progress.stage ? task.progress.stage : '处理中…'),
          h('span', null, task.state === 'running' ? (pct + '%') : (task.state === 'done' ? '完成' : '失败'))),
        h('div', { style: { height: 8, borderRadius: 4, background: '#eef1f6', overflow: 'hidden' } },
          h('div', { style: { width: pct + '%', height: '100%', background: task.state === 'failed' ? '#e5484d' : '#4d6bfe' } })),
        task.error ? h('p', { className: 'wrel-error', style: { marginTop: 8 } }, task.error) : null);
    }

    function ExportView() {
      const [inv, setInv] = useState(null);
      const [selected, setSelected] = useState([]);
      const [targetPlatform, setTargetPlatform] = useState('windows');
      const [outDir, setOutDir] = useState('');
      const [includeFiles, setIncludeFiles] = useState(true);
      const [includeAttachments, setIncludeAttachments] = useState(true);
      const [includePlugins, setIncludePlugins] = useState(false);
      const [task, setTask] = useState(null);
      const [busy, setBusy] = useState('');
      const [error, setError] = useState(null);
      const [updateSel, setUpdateSel] = useState([]);
      const [updateTask, setUpdateTask] = useState(null);
      const [updateBusy, setUpdateBusy] = useState('');
      const alive = useRef(true);

      useEffect(() => {
        alive.current = true;
        call('/export/inventory').then((data) => {
          setInv(data);
          setSelected((data.workspaces || []).map((workspace) => workspace.id));
        }).catch((e) => setError(e.message));
        return () => { alive.current = false; };
      }, []);

      const workspaces = (inv && inv.workspaces) || [];
      const totalBytes = workspaces.filter((workspace) => selected.includes(workspace.id))
        .reduce((sum, workspace) => sum + (workspace.bytes || 0), 0);

      function toggle(id, checked) {
        setSelected((current) => (checked ? [...current, id] : current.filter((item) => item !== id)));
      }

      async function run() {
        setError(null); setBusy('run'); setTask(null);
        try {
          const started = await postJson('/export/run', {
            workspaceIds: selected, targetPlatform, outDir: outDir.trim(),
            includeFiles, includeAttachments, includePlugins,
          });
          let current = null;
          for (let attempt = 0; attempt < 900; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 800));
            if (!alive.current) return;
            current = await call('/tasks?id=' + encodeURIComponent(started.taskId));
            setTask(current);
            if (current.state !== 'running') break;
          }
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      async function runUpdateBundles() {
        setError(null); setUpdateBusy('run'); setUpdateTask(null);
        try {
          const started = await postJson('/export/update', { paths: updateSel });
          for (let attempt = 0; attempt < 900; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 800));
            if (!alive.current) return;
            const current = await call('/tasks?id=' + encodeURIComponent(started.taskId));
            setUpdateTask(current);
            if (current.state !== 'running') break;
          }
        } catch (e) { setError(e.message); }
        finally { setUpdateBusy(''); }
      }

      if (!inv) {
        return h('div', null,
          h('p', { className: 'wrel-muted' }, error ? ('读取工作区失败：' + error) : '正在读取工作区…'));
      }

      const result = task && task.state === 'done' ? task.result : null;

      return h('div', null,
        h('p', { className: 'wrel-hint' }, '勾选要带走的工作区，导出为每项目一个 .dshmig（ZIP），连同项目文件一起打包。'),
        h('div', { className: 'wrel-row', style: { marginBottom: 8 } },
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => setSelected(workspaces.map((workspace) => workspace.id)) }, '全选'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => setSelected([]) }, '清空'),
          h('span', { className: 'wrel-muted' }, '已选 ' + selected.length + ' 个工作区 · ' + formatBytes(totalBytes))),
        h('div', { className: 'wrel-scroll' },
          h('table', { className: 'wrel-table' },
            h('thead', null, h('tr', null, h('th', null, ''), h('th', null, '工作区'), h('th', null, '路径'), h('th', null, '会话'), h('th', null, '体积'))),
            h('tbody', null, workspaces.map((workspace) => h('tr', { key: workspace.id },
              h('td', null, h('input', { type: 'checkbox', checked: selected.includes(workspace.id), onChange: (event) => toggle(workspace.id, event.target.checked) })),
              h('td', null, workspace.title || '(未命名)'),
              h('td', { className: 'wrel-mono' }, workspace.path),
              h('td', null, String(workspace.sessionCount || 0)),
              h('td', null, formatBytes(workspace.bytes))))))),
        h('div', { className: 'wrel-row', style: { marginTop: 14 } },
          h('label', { className: 'wrel-field', style: { margin: 0, flex: '1 1 220px' } },
            h('label', null, '目标系统'),
            h('select', { className: 'wrel-select', value: targetPlatform, onChange: (event) => setTargetPlatform(event.target.value) },
              h('option', { value: 'windows' }, 'Windows（或与当前相同 ' + (inv.hostPlatform || '') + '）'),
              h('option', { value: 'macos' }, 'macOS'),
              h('option', { value: 'linux' }, 'Linux')))),
        h('div', { className: 'wrel-field' },
          h('label', null, '导出位置（留空用 ' + (inv.migrationsDir || '~/.dsh/migrations') + '）'),
          h(DirPicker, { value: outDir, onChange: setOutDir, placeholder: 'E:\\导出' })),
        h('div', { className: 'wrel-row', style: { marginBottom: 12 } },
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: includeFiles, onChange: (event) => setIncludeFiles(event.target.checked) }),
            h('span', null, '同时打包项目文件')),
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: includeAttachments, onChange: (event) => setIncludeAttachments(event.target.checked) }),
            h('span', null, '同时打包图片附件')),
          inv.plugins && inv.plugins.count > 0
            ? h('label', { className: 'wrel-check', style: { margin: 0 } },
              h('input', { type: 'checkbox', checked: includePlugins, onChange: (event) => setIncludePlugins(event.target.checked) }),
              h('span', null, '记录插件清单（' + inv.plugins.count + ' 个）')) : null),
        h('div', { className: 'wrel-row' },
          h('button', { className: 'wrel-btn', type: 'button', 'data-primary': 'true', disabled: !!busy || selected.length === 0, onClick: run },
            busy === 'run' ? '导出中…' : ('开始导出（' + selected.length + ' 个项目）'))),
        h(TaskProgress, { task }),
        result ? h('div', { className: 'wrel-ok', style: { marginTop: 10 } },
          '导出完成：' + result.workspaces + ' 个工作区 · ' + result.sessions + ' 个会话 · ' + formatBytes(result.bytes)
          + (result.files.length ? '；文件：' + result.files.join('、') : '')
          + (result.largeFiles && result.largeFiles.length ? '；' + result.largeFiles.length + ' 个超限文件已放入 .large 目录' : '')) : null,
        h('div', { style: { marginTop: 18, borderTop: '1px dashed var(--dsw-alias-border-1,#e3e7ec)', paddingTop: 12 } },
          h('h2', null, '增量更新已有迁移包'),
          h('p', { className: 'wrel-hint' }, '旧电脑还在用时，刷新同一个包：只追加新事件、按文件增量复制。'),
          ((inv && inv.bundles) || []).length
            ? h('div', null,
              h('div', { className: 'wrel-row', style: { marginBottom: 6 } },
                h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => setUpdateSel(inv.bundles.map((bundle) => bundle.path)) }, '全选'),
                h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => setUpdateSel([]) }, '清空'),
                h('span', { className: 'wrel-muted' }, '已选 ' + updateSel.length + ' 个包')),
              h('div', { className: 'wrel-scroll' },
                h('table', { className: 'wrel-table' },
                  h('thead', null, h('tr', null, h('th', null, ''), h('th', null, '迁移包'), h('th', null, '会话'), h('th', null, '体积'))),
                  h('tbody', null, inv.bundles.map((bundle) => h('tr', { key: bundle.path },
                    h('td', null, h('input', { type: 'checkbox', checked: updateSel.includes(bundle.path), onChange: (event) => setUpdateSel((current) => event.target.checked ? [...current, bundle.path] : current.filter((path) => path !== bundle.path)) })),
                    h('td', null, bundle.name),
                    h('td', null, String(bundle.sessionCount || 0)),
                    h('td', null, formatBytes(bundle.bytes))))))),
              h('button', { className: 'wrel-btn', type: 'button', disabled: !!updateBusy || updateSel.length === 0, onClick: runUpdateBundles },
                updateBusy === 'run' ? '更新中…' : ('更新选中的 ' + updateSel.length + ' 个包')))
            : h('p', { className: 'wrel-muted' }, '还没有迁移包（导出后会出现在这里）。'),
          h(TaskProgress, { task: updateTask })));
    }

    const VERDICT_LABEL = {
      new: ['本机没有 · 将导入', 'ok'],
      update: ['包内更新 · 可追加', 'ok'],
      diverge: ['两边都有新增', 'warn'],
      same: ['完全一致 · 跳过', ''],
      unreadable: ['本机会话无法读取', 'warn'],
      missing: ['源端缺失', 'bad'],
    };
    const DECISION_LABEL = { append: '追加', diverge: '作为分叉', skip: '跳过' };

    function ImportView() {
      const [dir, setDir] = useState('');
      const [rootDir, setRootDir] = useState('');
      const [packs, setPacks] = useState([]);
      const [selected, setSelected] = useState([]);
      const [preview, setPreview] = useState(null);
      const [decisions, setDecisions] = useState({});
      const [includeFiles, setIncludeFiles] = useState(true);
      const [overwriteFiles, setOverwriteFiles] = useState(false);
      const [rewritePaths, setRewritePaths] = useState(true);
      const [task, setTask] = useState(null);
      const [busy, setBusy] = useState('');
      const [error, setError] = useState(null);
      const [rolledBack, setRolledBack] = useState(null);
      const alive = useRef(true);

      useEffect(() => {
        alive.current = true;
        return () => { alive.current = false; };
      }, []);

      async function scan() {
        setError(null); setBusy('scan'); setPreview(null);
        try {
          const data = await postJson('/import/scan', { dir: dir.trim() });
          setPacks(data.packs || []);
          setSelected((data.packs || []).map((pack) => pack.path));
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      async function check() {
        setError(null); setBusy('check');
        try {
          const data = await postJson('/import/preview', { paths: selected, rootDir: rootDir.trim(), remap: {} });
          setPreview(data);
          setDecisions((current) => {
            const next = { ...current };
            for (const item of data.items || []) {
              if ((item.action === 'update' || item.action === 'diverge') && !next[item.sessionId]) next[item.sessionId] = 'append';
            }
            return next;
          });
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      async function run() {
        setError(null); setBusy('run'); setTask(null); setRolledBack(null);
        try {
          const started = await postJson('/import/run', {
            confirm: true, paths: selected, rootDir: rootDir.trim(), remap: {},
            includeFiles, overwriteFiles, rewritePaths, decisions,
          });
          for (let attempt = 0; attempt < 900; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 800));
            if (!alive.current) return;
            const current = await call('/tasks?id=' + encodeURIComponent(started.taskId));
            setTask(current);
            if (current.state !== 'running') break;
          }
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      async function rollback() {
        if (!window.confirm('撤销上一次导入（移除本次导入的会话与工作区登记）？')) return;
        setBusy('rollback'); setError(null);
        try { setRolledBack(await postJson('/import/rollback', { confirm: true })); }
        catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      const results = task && task.state === 'done' ? task.result : null;
      const comparable = (preview && preview.items ? preview.items : []).filter((item) => item.action === 'update' || item.action === 'diverge');

      return h('div', null,
        h('p', { className: 'wrel-hint' }, '在新电脑上：选目录 → 勾选迁移包 → 导入前体检 → 开始导入；完成后需完全退出 DSH 再打开。'),
        h('div', { className: 'wrel-field' },
          h('label', null, '迁移包所在目录'),
          h(DirPicker, { value: dir, onChange: setDir, placeholder: 'E:\\导出' })),
        h('div', { className: 'wrel-row', style: { marginBottom: 12 } },
          h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy, onClick: scan }, busy === 'scan' ? '扫描中…' : '扫描目录'),
          h('span', { className: 'wrel-muted' }, packs.length ? ('找到 ' + packs.length + ' 个迁移包') : '')),
        packs.length ? h('div', { className: 'wrel-scroll' },
          h('table', { className: 'wrel-table' },
            h('thead', null, h('tr', null, h('th', null, ''), h('th', null, '迁移包'), h('th', null, '会话'), h('th', null, '体积'), h('th', null, '状态'))),
            h('tbody', null, packs.map((pack) => h('tr', { key: pack.path },
              h('td', null, h('input', {
                type: 'checkbox',
                checked: selected.includes(pack.path),
                onChange: (event) => setSelected((current) => event.target.checked ? [...current, pack.path] : current.filter((path) => path !== pack.path)),
              })),
              h('td', null, pack.name),
              h('td', null, String(pack.sessionCount || 0)),
              h('td', null, formatBytes(pack.bytes)),
              h('td', null, h('span', { className: 'wrel-badge', 'data-tone': pack.overlap && pack.overlap.existing ? 'warn' : 'ok' },
                pack.overlap && pack.overlap.existing ? ('部分已存在 ' + pack.overlap.existing + '/' + pack.overlap.total) : '可导入'))))))
        ) : null,
        h('div', { className: 'wrel-field', style: { marginTop: 12 } },
          h('label', null, '导入到（留空用原路径）'),
          h(DirPicker, { value: rootDir, onChange: setRootDir, placeholder: 'D:\\目标目录' })),
        h('div', { className: 'wrel-row', style: { marginBottom: 12 } },
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: includeFiles, onChange: (event) => setIncludeFiles(event.target.checked) }),
            h('span', null, '同时导入项目文件')),
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: overwriteFiles, onChange: (event) => setOverwriteFiles(event.target.checked) }),
            h('span', null, '目标目录非空时仍覆盖')),
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: rewritePaths, onChange: (event) => setRewritePaths(event.target.checked) }),
            h('span', null, '重写对话里的旧路径'))),
        h('div', { className: 'wrel-row' },
          h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy || selected.length === 0, onClick: check }, busy === 'check' ? '体检中…' : '导入前体检'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-primary': 'true', disabled: !!busy || selected.length === 0, onClick: run }, busy === 'run' ? '导入中…' : '开始导入')),
        preview ? h('div', { className: 'wrel-summary', style: { marginTop: 10 } },
          h('span', null, '会话 ', h('b', null, preview.sessions)),
          h('span', null, '附件引用 ', h('b', null, preview.attachments)),
          h('span', null, '缺失 ', h('b', null, preview.missing))) : null,
        preview && preview.warnings && preview.warnings.length
          ? h('p', { className: 'wrel-muted' }, preview.warnings.join(' ')) : null,
        comparable.length ? h('div', { className: 'wrel-scroll', style: { marginTop: 10 } },
          h('table', { className: 'wrel-table' },
            h('thead', null, h('tr', null, h('th', null, '会话'), h('th', null, '本机/包内'), h('th', null, '处理'))),
            h('tbody', null, comparable.map((item) => {
              const label = VERDICT_LABEL[item.action] || [item.action, ''];
              return h('tr', { key: item.sessionId },
                h('td', null, item.title),
                h('td', null, (item.localEvents || 0) + ' / ' + (item.packEvents || 0) + ' 条事件'),
                h('td', null, h('span', { className: 'wrel-badge', 'data-tone': label[1] }, label[0]), ' ',
                  h('select', {
                    className: 'wrel-select', style: { width: 'auto', display: 'inline-block', marginLeft: 6 },
                    value: decisions[item.sessionId] || 'append',
                    onChange: (event) => setDecisions((current) => ({ ...current, [item.sessionId]: event.target.value })),
                  }, Object.entries(DECISION_LABEL).map(([value, text]) => h('option', { key: value, value }, text)))));
            })))) : null,
        h(TaskProgress, { task }),
        results ? h('div', { className: 'wrel-ok', style: { marginTop: 10 } },
          '导入完成：导入 ' + (results.imported ?? 0) + ' · 更新 ' + (results.updated ?? 0) + ' · 分叉 ' + (results.diverged ?? 0)
          + ' · 跳过 ' + (results.skipped ?? 0) + ' · 重写路径 ' + (results.rewrittenPaths ?? 0)
          + '。请完全退出 DSH 再打开，侧栏与会话列表才会刷新。') : null,
        rolledBack ? h('p', { className: 'wrel-muted' }, '已撤销：移除会话 ' + rolledBack.sessions + ' 个、工作区 ' + rolledBack.workspaces + ' 个。') : null,
        results ? h('div', { className: 'wrel-row', style: { marginTop: 8 } },
          h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy, onClick: rollback }, busy === 'rollback' ? '撤销中…' : '撤销本次导入')) : null);
    }

    function SessionPathView() {
      const [data, setData] = useState(null);
      const [filter, setFilter] = useState('');
      const [form, setForm] = useState(null);
      const [busy, setBusy] = useState('');
      const [message, setMessage] = useState(null);
      const [error, setError] = useState(null);

      const load = useCallback(async () => {
        try { setData(await call('/sessions')); setError(null); }
        catch (e) { setError(e.message); }
      }, []);
      useEffect(() => { load(); }, []);

      async function applyForm() {
        if (!form || !String(form.newCwd || '').trim()) { setError('请填写新目录'); return; }
        setBusy('apply'); setError(null); setMessage(null);
        try {
          const common = { newCwd: String(form.newCwd).trim(), rewritePaths: form.rewritePaths };
          const result = form.sessionId
            ? await postJson('/sessions/apply', { ...common, sessionId: form.sessionId })
            : await postJson('/sessions/workspace-apply', { ...common, cwd: form.cwd, copyFiles: form.copyFiles });
          setMessage('已处理：会话 ' + (result.moved || 1) + ' 个，重写路径 ' + (result.rewritten || 0) + ' 处。请完全退出 DSH 再打开。');
          setForm(null);
          await load();
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      async function reconcile() {
        setBusy('reconcile'); setError(null); setMessage(null);
        try {
          const result = await postJson('/sessions/reconcile', {});
          setMessage('修复归属完成：挂回 ' + result.attached + ' 个会话。');
          await load();
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      const needle = filter.trim().toLowerCase();
      const groups = ((data && data.groups) || []).filter((group) => !needle
        || String(group.title || '').toLowerCase().includes(needle)
        || String(group.cwd || '').toLowerCase().includes(needle)
        || (group.sessions || []).some((session) => String(session.title || '').toLowerCase().includes(needle)));

      const groupNodes = [];
      if (data) {
        for (const group of groups) {
          const sessionRows = [];
          for (const session of group.sessions || []) {
            sessionRows.push(h('tr', { key: session.id },
              h('td', null, session.title || String(session.id).slice(0, 8)),
              h('td', null, String(session.events ?? '')),
              h('td', null, h('button', {
                className: 'wrel-btn', type: 'button', 'data-small': 'true',
                onClick: () => setForm({ sessionId: session.id, cwd: group.cwd, newCwd: '', copyFiles: false, rewritePaths: true }),
              }, '更换'))));
          }
          groupNodes.push(h('div', { key: group.cwd, className: 'wrel-card', style: { padding: '12px 14px', marginBottom: 10 } },
            h('div', { className: 'wrel-row', style: { justifyContent: 'space-between' } },
              h('div', null,
                h('b', null, group.title || '(无标题)'),
                h('div', { className: 'wrel-mono' }, group.cwd)),
              h('div', { className: 'wrel-row' },
                h('span', { className: 'wrel-muted' }, (group.sessions || []).length + ' 个会话'),
                h('button', {
                  className: 'wrel-btn', type: 'button', 'data-small': 'true',
                  onClick: () => setForm({ cwd: group.cwd, newCwd: '', copyFiles: true, rewritePaths: true }),
                }, '整体更换'))),
            h('div', { className: 'wrel-scroll', style: { maxHeight: 180 } },
              h('table', { className: 'wrel-table' },
                h('thead', null, h('tr', null, h('th', null, '会话'), h('th', null, '事件'), h('th', null, ''))),
                h('tbody', null, sessionRows)))));
        }
      }

      return h('div', null,
        h('p', { className: 'wrel-hint' }, '就地修改本机会话的工作目录：会话头、日志目录、投影缓存与工作区归属一起换到新路径。'),
        h('div', { className: 'wrel-row', style: { marginBottom: 10 } },
          h('input', { value: filter, placeholder: '按标题或路径筛选', onChange: (event) => setFilter(event.target.value), style: { flex: '1 1 240px' } }),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', disabled: !!busy, onClick: load }, '刷新'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', disabled: !!busy, onClick: reconcile }, busy === 'reconcile' ? '修复中…' : '修复归属')),
        error ? h('div', { className: 'wrel-error' }, error) : null,
        message ? h('div', { className: 'wrel-ok' }, message) : null,
        !data ? h('p', { className: 'wrel-muted' }, '正在读取会话…') : null,
        data && groups.length === 0 ? h('p', { className: 'wrel-muted' }, '没有匹配的会话。') : null,
        groupNodes,
        form ? h('div', { className: 'wrel-card', style: { marginTop: 8 } },
          h('h2', null, form.sessionId ? '更换单个会话的工作目录' : ('整体更换：' + (form.cwd || ''))),
          h('div', { className: 'wrel-field' },
            h('label', null, '新的工作目录'),
            h(DirPicker, { value: form.newCwd, onChange: (value) => setForm({ ...form, newCwd: value }) })),
          !form.sessionId ? h('label', { className: 'wrel-check' },
            h('input', { type: 'checkbox', checked: form.copyFiles, onChange: (event) => setForm({ ...form, copyFiles: event.target.checked }) }),
            h('span', null, '同时把项目文件复制到新路径')) : null,
          h('label', { className: 'wrel-check' },
            h('input', { type: 'checkbox', checked: form.rewritePaths, onChange: (event) => setForm({ ...form, rewritePaths: event.target.checked }) }),
            h('span', null, '同时改写对话里提到的旧路径')),
          h('div', { className: 'wrel-row' },
            h('button', { className: 'wrel-btn', type: 'button', 'data-primary': 'true', disabled: !!busy, onClick: applyForm }, busy === 'apply' ? '应用中…' : '应用修改'),
            h('button', { className: 'wrel-btn', type: 'button', onClick: () => setForm(null) }, '取消'),
            h('span', { className: 'wrel-muted' }, '改完需重启 DSH 生效'))) : null);
    }

    function MigratePanel() {
      const [sub, setSub] = useState('export');
      return h('div', { className: 'wrel-card' },
        h('h2', null, '跨机搬家'),
        h('p', { className: 'wrel-hint' }, '把工作区、项目成果与对话内容打包带走，在新电脑上还原。导出在旧电脑做，导入在新电脑做。'),
        h('div', { className: 'wrel-tabs', style: { margin: '8px 0 14px' } },
          h('button', { className: 'wrel-tab', type: 'button', 'data-active': sub === 'export', onClick: () => setSub('export') }, '导出（旧电脑）'),
          h('button', { className: 'wrel-tab', type: 'button', 'data-active': sub === 'import', onClick: () => setSub('import') }, '导入（新电脑）'),
          h('button', { className: 'wrel-tab', type: 'button', 'data-active': sub === 'path', onClick: () => setSub('path') }, '会话路径')),
        sub === 'export' ? h(ExportView) : null,
        sub === 'import' ? h(ImportView) : null,
        sub === 'path' ? h(SessionPathView) : null);
    }

    // 合入面板的统一入口：上游组件被构建层拦截后收在 window.__WREL_VENDOR_VIEWS__，
    // 这里按能力 id 取出来直接渲染在本页面标签内。
    function vendorView(cap) {
      const views = (typeof window !== 'undefined' && window.__WREL_VENDOR_VIEWS__) || null;
      if (!views) return h('p', { className: 'wrel-muted' }, '合入面板尚未加载。');
      const bucket = views.migrate;
      const key = 'migration';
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
            result && result.ok ? h('button', {
              className: 'wrel-btn', type: 'button', 'data-small': 'true',
              onClick: () => { try { window.location.reload(); } catch { /* ignore */ } },
            }, '重载页面') : null,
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
      const [updateInfo, setUpdateInfo] = useState(readUpdateCache);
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
        try {
          const info = await checkUpdate();
          writeUpdateCache(info);
          setUpdateInfo(info);
        } catch (e) {
          setUpdateInfo({ installed: '?', hasUpdate: false, error: e.message });
        } finally { setCheckingUpdate(false); }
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
        if (!readUpdateCache()) loadUpdate();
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
          tab === 'export' ? h(MigratePanel, null, null) : null,
          tab === 'export' && false ? h(CapabilityCard, {
            cap: activeCap,
            busy: Boolean(activeCap && capBusy === activeCap.id),
            message: capMsg,
            onInstall: doInstallCap,
            onOpen: openCap,
          }) : null));
    }

    function SettingsSection(props) {
      const [state, setState] = useState(null);
      const [updateInfo, setUpdateInfo] = useState(readUpdateCache);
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
          h('p', { className: 'wrel-hint' },
            updateInfo
              ? (needUpdate
                ? ('发现新版本 v' + updateInfo.latest + '（当前 v' + updateInfo.installed + '），更新后需重启 DSH。')
                : ('当前版本 v' + updateInfo.installed + '，已是最新。'))
              : '正在读取版本状态…'),
          h('div', { className: 'wrel-row' },
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-primary': 'true',
              onClick: () => { if (nav) nav.selectPanel('workspace-relocate'); else props?.close?.(); },
            }, '打开迁移页面'),
            h('button', {
              className: 'wrel-btn', type: 'button',
              onClick: () => checkUpdate().then(setUpdateInfo).catch(() => {}),
            }, '检查更新'),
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
      const SafePage = () => h(ErrorBoundary, null, h(Page));
      const SafeSettings = () => h(ErrorBoundary, null, h(SettingsSection));
      ctx.slots.inject('main', () => ctx.slots.register(
        { name: 'main', key: 'workspace-relocate', id: 'workspace-relocate-panel' },
        SafePage,
      ));
      ctx.slots.inject('settings.section', () => ctx.slots.register(
        { name: 'settings.section', id: 'workspace-relocate-settings', order: 240, title: '工作区迁移' },
        SafeSettings,
      ));
    }

    return {
      name: 'dsh-workspace-relocate',
      inject: ['slots'],
      apply,
    };
    })();

    // ---- 合入的 dsh-workspace-migrate（MIT, lij0000-arch/dsh-workspace-migrate） ----
    function vendorMigrate(require) {

    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback } = React

    const NS = 'dsh-migrate'
    const API = '/workspace-relocate/api/migrate'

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
    const API_PATHS = '/workspace-relocate/api/migrate-session-path'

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
