// 由 scripts/build-client.mjs 生成；请修改 client.src.js 后重新构建。
window.__ModuleLoader__.load({
  id: 'dsh-workspace-relocate',
  factory(require) {
    const ownModule = (function () {

    const React = require('react');
    const { useState, useEffect, useCallback, useMemo, useRef } = React;
    const h = React.createElement;

    const API = '/workspace-relocate/api';

    // 本地缓存：先读缓存立即渲染，后台请求成功后再回写（避免每次打开都等接口）
    const CACHE_PREFIX = 'wrel.cache.';
    function readCache(key, fallback) {
      try {
        const raw = (typeof window !== 'undefined' && window.localStorage) ? window.localStorage.getItem(CACHE_PREFIX + key) : null;
        return raw ? JSON.parse(raw) : fallback;
      } catch { return fallback; }
    }
    function writeCache(key, value) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
        }
      } catch { /* 超出配额时忽略 */ }
    }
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
    let clientCtx = null;

    async function call(path, options, timeoutMs = 8000) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let response;
      try {
        response = await fetch(API + path, { ...(options || {}), signal: controller.signal });
      } catch (error) {
        const reason = error && error.name === 'AbortError' ? ('请求超时：' + path) : ((error && error.message) || '网络错误');
        throw new Error(reason);
      } finally {
        clearTimeout(timer);
      }
      let payload = null;
      try { payload = await response.json(); } catch { payload = null; }
      if (!response.ok || !payload || payload.ok === false) {
        throw new Error((payload && payload.error && (payload.error.message || payload.error)) || ('请求失败：' + response.status));
      }
      return payload.data;
    }
    const getStatus = (fresh) => call('/status' + (fresh ? '?fresh=1' : ''));
    const checkUpdate = () => call('/update-check');
    const postJson = (path, body) => call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 600000);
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
    // 统一的大小格式化：B / KB / MB / GB（KB、MB 保留 1 位，GB 保留 2 位）
    function formatSize(bytes) {
      const value = Number(bytes) || 0;
      if (value < 1024) return value + ' B';
      if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
      if (value < 1024 * 1024 * 1024) return (value / 1024 / 1024).toFixed(1) + ' MB';
      return (value / 1024 / 1024 / 1024).toFixed(2) + ' GB';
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
.wrel-step-active{color:var(--dsw-alias-brand-primary,#2f56d8);font-weight:600}
.wrel-step-done{color:var(--dsw-alias-text-2,#5c6670)}
.wrel-progress{height:6px;border-radius:999px;background:var(--dsw-alias-bg-3,#eef1f6);overflow:hidden;margin:8px 0 10px}
.wrel-progress-bar{height:100%;width:35%;border-radius:999px;background:var(--dsw-alias-brand-primary,#2f56d8);animation:wrel-progress-loop 1.4s ease-in-out infinite}
@keyframes wrel-progress-loop{0%{transform:translateX(-100%)}100%{transform:translateX(320%)}}.wrel-step-active{color:var(--dsw-alias-brand-primary,#2f56d8);font-weight:600}
.wrel-step-done{color:var(--dsw-alias-text-2,#5c6670)}
.wrel-progress{height:6px;border-radius:999px;background:var(--dsw-alias-bg-3,#eef1f6);overflow:hidden;margin:8px 0 10px}
.wrel-progress-bar{height:100%;width:35%;border-radius:999px;background:var(--dsw-alias-brand-primary,#2f56d8);animation:wrel-progress-loop 1.4s ease-in-out infinite}
@keyframes wrel-progress-loop{0%{transform:translateX(-100%)}100%{transform:translateX(320%)}}.wrel-step{flex:1;display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:10px;border:1px solid var(--dsw-alias-border-1,#e3e7ec);background:var(--dsw-alias-bg-2,#f6f8fa);color:var(--dsw-alias-text-2,#5c6670);font-size:13px}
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
.wrel-modal-mask{position:fixed;inset:0;background:rgba(15,23,42,.32);display:flex;align-items:center;justify-content:center;z-index:60}
.wrel-modal{width:min(860px,92vw);max-height:82vh;background:var(--dsw-alias-bg-1,#fff);border-radius:14px;box-shadow:0 18px 48px rgba(15,23,42,.24);display:flex;flex-direction:column;overflow:hidden}
.wrel-modal-head{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-1,#eef1f4)}
.wrel-modal-body{display:flex;min-height:0;flex:1}
.wrel-modal-side{width:168px;border-right:1px solid var(--dsw-alias-border-1,#eef1f4);padding:10px 8px;overflow-y:auto}
.wrel-side-item{display:block;width:100%;text-align:left;border:0;background:transparent;padding:7px 10px;border-radius:8px;font-size:13px;cursor:pointer;color:inherit;font-family:inherit}
.wrel-side-item:hover{background:var(--dsw-alias-bg-2,#f4f6f9);color:#2f56d8}
.wrel-modal-main{flex:1;min-width:0;padding:10px 12px;display:flex;flex-direction:column;min-height:0}
.wrel-modal-list{flex:1;overflow-y:auto;border:1px solid var(--dsw-alias-border-1,#eef1f4);border-radius:8px}
.wrel-modal-list .wrel-table{margin:0}
.wrel-crumbs{display:flex;align-items:center;flex-wrap:wrap;gap:2px;font-size:12px;overflow-x:auto;white-space:nowrap}
.wrel-crumb{border:0;background:transparent;padding:2px 4px;border-radius:6px;cursor:pointer;font-size:12px;color:#2f56d8;font-family:inherit}
.wrel-crumb:hover{background:var(--dsw-alias-bg-2,#f4f6f9)}
.wrel-modal-foot{display:flex;gap:10px;align-items:center;padding:12px 16px;border-top:1px solid var(--dsw-alias-border-1,#eef1f4)}.wrel-diff-pane{flex:1;min-width:0;max-height:56vh;overflow:auto;border:1px solid var(--dsw-alias-border-1,#eef1f4);border-radius:8px;padding:4px;font-family:ui-monospace,Consolas,monospace;font-size:11px;line-height:1.5}
.wrel-dir-row{cursor:pointer}
.wrel-dir-row:hover{background:var(--dsw-alias-bg-2,#f4f6f9)}
.wrel-dir-icon{opacity:.85}
.wrel-diff-line{display:flex;gap:6px;white-space:pre-wrap;word-break:break-word;padding:1px 4px;border-radius:4px}
.wrel-diff-n{min-width:34px;text-align:right;color:var(--dsw-alias-text-2,#9aa4b2)}
.wrel-diff-text{flex:1;min-width:0}
.wrel-diff-changed{background:#fff6e5;border-radius:6px;padding:4px 6px}
.wrel-status{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px 20px}
.wrel-status-item{display:flex;flex-direction:column;gap:3px;min-width:0}
.wrel-status-label{font-size:11px;letter-spacing:.02em;color:var(--dsw-alias-text-2,#8a94a6)}
.wrel-status-value{font-size:13px;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wrel-status-value.wrel-wrap-text{white-space:normal;word-break:break-all}
.wrel-wrap-text{white-space:normal;word-break:break-all}
.wrel-status-foot{margin-top:10px;padding-top:9px;border-top:1px dashed var(--dsw-alias-border-1,#e3e7ec);display:flex;flex-direction:column;gap:3px}
.wrel-form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:0 16px}
.wrel-checks{display:flex;flex-wrap:wrap;gap:10px 22px;margin:4px 0 14px;padding:10px 12px;border:1px solid var(--dsw-alias-border-1,#eef1f4);border-radius:10px;background:var(--dsw-alias-bg-2,#fafbfc)}
.wrel-checks .wrel-check{margin:0}
.wrel-section-title{font-size:13px;font-weight:600;margin:16px 0 8px;color:var(--dsw-alias-text-1,#1f2329)}.wrel-nav-icon{display:inline-flex;align-items:center;justify-content:center;width:100%;height:100%;cursor:pointer}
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
          ? h('div', null,
            h(DirPicker, {
              value,
              onChange: props.onChange,
              placeholder: 'C:\\Users\\<你>\\Documents\\deepseek-harness',
            }),
            h('div', { className: 'wrel-row', style: { marginTop: 4 } },
              h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: props.onSelect }, '改回推荐目录')))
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
    function ConflictModal(props) {
      const detail = props.detail;
      const leftRef = useRef(null);
      const rightRef = useRef(null);
      if (!detail) return null;
      const local = detail.localLines || [];
      const remote = detail.remoteLines || [];
      const total = Math.max(local.length, remote.length);
      const rows = [];
      for (let index = 0; index < total; index += 1) {
        const left = local[index];
        const right = remote[index];
        const same = Boolean(left && right && left.text === right.text);
        rows.push({ left, right, same });
      }
      const mirror = (from, to) => () => { if (to.current && from.current) to.current.scrollTop = from.current.scrollTop; };
      const pane = (side, ref, onScroll) => h('div', { className: 'wrel-diff-pane', ref, onScroll },
        rows.map((row, index) => {
          const line = side === 'left' ? row.left : row.right;
          return h('div', { key: index, className: 'wrel-diff-line' + (row.same ? '' : ' wrel-diff-changed') },
            h('span', { className: 'wrel-diff-n' }, line ? line.n : ''),
            h('span', { className: 'wrel-diff-text' }, line ? line.text : '（没有这一行）'));
        }));

      return h('div', { className: 'wrel-modal-mask', onClick: (event) => { if (event.target === event.currentTarget) props.onClose(); } },
        h('div', { className: 'wrel-modal', style: { width: 'min(1040px,96vw)' } },
          h('div', { className: 'wrel-modal-head' },
            h('b', null, '冲突对比：' + (detail.originalRel || detail.id)),
            h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: props.onClose }, '✕')),
          h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, padding: '8px 14px 0' } },
            h('div', { className: 'wrel-muted' }, '本机版本（' + local.length + ' 行）'),
            h('div', { className: 'wrel-muted' }, '远端版本（' + remote.length + ' 行）')),
          h('div', { className: 'wrel-modal-body', style: { padding: '6px 14px', maxHeight: '58vh' } },
            pane('left', leftRef, mirror(leftRef, rightRef)),
            pane('right', rightRef, mirror(rightRef, leftRef))),
          h('div', { className: 'wrel-modal-foot' },
            h('span', { className: 'wrel-muted' }, '行号对应原始日志行；黄色为差异行。关闭后可用「还原」或「另建会话」处理。'),
            h('button', { className: 'wrel-btn', type: 'button', onClick: props.onClose }, '关闭'))));
    }
    const SYNC_STAGES = ['校验仓库', '建立工作树', '拉取远端', '应用远端', '生成本机快照', '提交并推送'];
    // ============ 持续同步 ============
function SyncProgress(props) {
      const progress = props.progress;
      const lastRun = props.lastRun;
      const stage = progress && progress.stage;
      const currentIndex = stage ? SYNC_STAGES.indexOf(stage) : -1;
      const bytes = (progress && progress.bytes) || 0;
      const speed = (progress && progress.speedBps) || 0;
      const elapsed = (progress && progress.elapsedMs) || 0;
      return h('div', { className: 'wrel-card', style: { padding: '10px 12px', marginBottom: 12 } },
        h('div', { className: 'wrel-section-title', style: { marginTop: 0 } }, '同步进度'),
        h('div', { className: 'wrel-steps', style: { marginBottom: 8 } },
          SYNC_STAGES.map((name, index) => h('span', {
            key: name,
            className: 'wrel-step' + (index === currentIndex ? ' wrel-step-active' : '') + (currentIndex > index ? ' wrel-step-done' : ''),
          }, name))),
        progress ? h('div', { className: 'wrel-progress' }, h('div', { className: 'wrel-progress-bar' })) : null,
        h('div', { className: 'wrel-row' },
          h('span', { className: 'wrel-muted' }, progress ? ('进行中 · ' + (stage || '准备')) : '空闲（点「立即同步」开始）'),
          h('span', { className: 'wrel-mono' }, formatSize(bytes)),
          speed ? h('span', { className: 'wrel-mono' }, formatSize(speed) + '/s') : null,
          elapsed ? h('span', { className: 'wrel-mono' }, (elapsed / 1000).toFixed(1) + ' s') : null),
        lastRun
          ? h('div', { className: 'wrel-status-foot' },
            h('span', { className: 'wrel-muted' },
              '上次同步 ' + new Date(lastRun.at).toLocaleString()
              + (lastRun.durationMs ? ' · 用时 ' + (lastRun.durationMs / 1000).toFixed(1) + ' s' : '')),
            h('span', { className: 'wrel-muted' },
              '拉取 ' + ((lastRun.pulled && lastRun.pulled.sessions) || 0) + ' 个文件'
              + ' · 冲突 ' + ((lastRun.pulled && lastRun.pulled.conflicts) || 0)
              + ' · ' + (lastRun.pushed ? '已推送' : '无变更')
              + (lastRun.snapshot && lastRun.snapshot.bytes ? ' · 快照 ' + formatSize(lastRun.snapshot.bytes) : '')))
          : h('div', { className: 'wrel-status-foot' }, h('span', { className: 'wrel-muted' }, '尚未同步过。')));
    }

    function SyncConfig() {
      const [form, setForm] = useState(() => readCache('syncForm', null));
      const [startup, setStartup] = useState(null);
      const [busy, setBusy] = useState('');
      const [message, setMessage] = useState(null);
      const [conflicts, setConflicts] = useState([]);
      const [preview, setPreview] = useState(null);
      const [doctor, setDoctor] = useState(null);
      const [paths, setPaths] = useState({});
      const [workspaces, setWorkspaces] = useState([]);
      const [detail, setDetail] = useState(null);
      const [backups, setBackups] = useState([]);
      const [settingsVersion, setSettingsVersion] = useState(null);
      const [progress, setProgress] = useState(null);
      const [takeover, setTakeover] = useState(false);
      const [onboarding, setOnboarding] = useState(null);
      const [status, setStatus] = useState(() => readCache('syncStatus', null));

      const [loadError, setLoadError] = useState(null);

      // 次要信息并行加载，不阻塞首屏
      const loadSecondary = useCallback(async () => {
        const [conflictData, backupData, onboardData, versionData, inventory] = await Promise.all([
          call('/sync/conflicts').catch(() => ({ conflicts: [] })),
          call('/sync/backups').catch(() => ({ backups: [] })),
          call('/sync/onboarding').catch(() => null),
          call('/sync/settings/version').catch(() => ({ version: null })),
          call('/export/inventory').catch(() => null),
        ]);
        setConflicts(conflictData.conflicts || []);
        setBackups(backupData.backups || []);
        setOnboarding(onboardData);
        setSettingsVersion(versionData.version || null);
        if (versionData.version && Number(versionData.version.schema) > 1) setTakeover(true);
        if (inventory && inventory.workspaces) {
          setWorkspaces(inventory.workspaces);
          setPaths((current) => {
            const next = { ...current };
            for (const workspace of inventory.workspaces) if (!next[workspace.id]) next[workspace.id] = '';
            return next;
          });
        }
      }, []);

      const load = useCallback(async () => {
        setLoadError(null);
        try {
          const data = await call('/sync/status');
          const nextForm = {
            remote: data.remote || '',
            branch: data.branch || 'main',
            enabled: data.enabled === true,
            intervalSeconds: data.intervalSeconds || 300,
            workspaceSync: data.workspaceSync !== false,
            autoPullOnStart: data.autoPullOnStart !== false,
            autoPushOnExit: data.autoPushOnExit !== false,
            instructions: data.instructions === true,
            settings: Boolean(data.scope && data.scope.settings),
            projectConflictStrategy: data.projectConflictStrategy || 'keep-both',
            remoteMode: data.remoteMode || 'custom',
            proxy: data.proxy || '',
          };
          setForm(nextForm);
          writeCache('syncForm', nextForm);
          setStartup(data.startup || null);
          setMessage(null);
          setStatus(data);
          writeCache('syncStatus', data);
          loadSecondary();
        } catch (error) {
          setLoadError(error.message);
        }
      }, [loadSecondary]);

      useEffect(() => { load(); }, []);

      if (!form) {
        return h('div', null,
          h('p', { className: loadError ? 'wrel-error' : 'wrel-muted' },
            loadError ? ('读取同步配置失败：' + loadError) : '正在读取同步配置…'),
          loadError ? h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => load() }, '重试') : null);
      }
      const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

      async function save() {
        setBusy('save');
        try {
          await postJson('/sync/config', {
            patch: {
              remote: form.remote,
              branch: form.branch,
              enabled: form.enabled,
              autoPullOnStart: form.autoPullOnStart,
              autoPushOnExit: form.autoPushOnExit,
              instructions: form.instructions,
              projectConflictStrategy: form.projectConflictStrategy,
              remoteMode: form.remoteMode,
              proxy: form.proxy,
              scope: { settings: Boolean(form.settings), projects: Boolean(form.workspaceSync) },
            },
          });
          setMessage({ ok: true, text: '配置已保存。' });
          await load();
        } catch (error) { setMessage({ ok: false, text: '保存失败：' + error.message }); }
        finally { setBusy(''); }
      }
      async function runNow() {
        setBusy('run');
        setProgress(null);
        const timer = setInterval(async () => {
          try { const state = await call('/sync/status'); setProgress(state.progress || null); } catch { /* ignore */ }
        }, 800);
        try {
          const result = await postJson('/sync/run', { confirm: true });
          setMessage({ ok: true, text: (result && result.message) || '已开始同步。' });
        } catch (error) { setMessage({ ok: false, text: '同步失败：' + error.message }); }
        finally { clearInterval(timer); setBusy(''); setProgress(null); }
      }

      const lastRun = status && status.lastRun;
      const ghInfo = (status && status.gh) || (onboarding && onboarding.gh) || null;
      const modeLabel = form.enabled ? '自动' : '手动';
      const ghLabel = !ghInfo ? '检测中…' : (!ghInfo.installed ? '未安装' : (ghInfo.authed ? ('已登录 ' + (ghInfo.user || '')) : '未登录'));
      const lastLabel = lastRun
        ? ('上次同步 ' + new Date(lastRun.at).toLocaleString()
          + ' · 拉取 ' + ((lastRun.pulled && lastRun.pulled.sessions) || 0) + ' 个文件'
          + ' · 冲突 ' + ((lastRun.pulled && lastRun.pulled.conflicts) || 0)
          + ' · ' + (lastRun.pushed ? '已推送' : '无变更'))
        : (form.remote ? '尚未同步过：点「立即同步」执行第一次同步。' : '尚未配置仓库：可填自定义地址，或切到「GitHub 默认私有仓库」。');
      const receiptsLabel = (status && status.receipts && status.receipts.length)
        ? ('其他设备：' + status.receipts.slice(0, 3).map((receipt) =>
          String(receipt.deviceId).slice(0, 6) + (receipt.expired ? '（已过期）' : ' · ' + (receipt.at ? new Date(receipt.at).toLocaleString() : ''))).join('；'))
        : null;
      const statusItems = [
        { label: '模式', value: form.enabled ? '自动（启动/退出同步）' : '手动' },
        { label: '远端仓库', value: form.remote || '未配置', mono: Boolean(form.remote), warn: !form.remote, wrap: true },
        { label: '分支', value: form.branch || 'main', mono: true },
        { label: 'GitHub CLI', value: ghLabel, tone: ghInfo && ghInfo.authed ? 'ok' : 'warn' },
        { label: '冲突原件', value: String((status && status.conflicts) || 0) },
        { label: '本机设备', value: status && status.deviceId ? String(status.deviceId).slice(0, 8) : '尚未生成' },
      ];
      return h('div', null,
        h('div', { className: 'wrel-card', style: { padding: '12px 14px', marginBottom: 12 } },
          h('div', { className: 'wrel-section-title', style: { marginTop: 0 } }, '同步状态'),
          h('div', { className: 'wrel-status' },
            statusItems.map((item) => h('div', { key: item.label, className: 'wrel-status-item' },
              h('span', { className: 'wrel-status-label' }, item.label),
              h('span', {
                className: 'wrel-status-value' + (item.wrap ? ' wrel-wrap-text' : '') + (item.mono ? ' wrel-mono' : ''),
                title: item.value,
              },
                item.warn ? h('span', { className: 'wrel-badge', 'data-tone': 'warn' }, item.value)
                  : item.tone ? h('span', { className: 'wrel-badge', 'data-tone': item.tone }, item.value)
                    : item.value)))),
          h('div', { className: 'wrel-status-foot' },
            h('span', { className: 'wrel-muted' }, lastLabel),
            receiptsLabel ? h('span', { className: 'wrel-muted' }, receiptsLabel) : null)),

        h(SyncProgress, { progress, lastRun: status && status.lastRun }),
        h('div', { className: 'wrel-field' },
          h('label', null, '连接方式'),
          h('select', {
            className: 'wrel-select', value: form.remoteMode,
            onChange: (event) => set('remoteMode', event.target.value),
          },
            h('option', { value: 'auto-github' }, 'GitHub 默认私有仓库（dsh-sync）'),
            h('option', { value: 'custom' }, '自定义仓库地址（GitHub/Gitee/GitLab/自建）'))),
        onboarding && form.remoteMode === 'auto-github' ? h('div', { className: 'wrel-card', style: { padding: '10px 12px', marginBottom: 12 } },
          h('p', { className: 'wrel-muted' },
            !onboarding.gh.installed
              ? '未检测到 GitHub CLI（gh）。安装后可一键创建/复用 dsh-sync 私有仓库。'
              : onboarding.gh.authed
                ? ('GitHub CLI 已登录：' + (onboarding.gh.user || '未知账号'))
                : 'GitHub CLI 已安装但未登录，请先在终端执行下方命令。'),
          h('div', { className: 'wrel-row' },
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-primary': 'true', 'data-small': 'true',
              disabled: !(onboarding.gh.installed && onboarding.gh.authed),
              onClick: async () => {
                try {
                  const result = await postJson('/sync/github/connect', { confirm: true });
                  setMessage({ ok: true, text: '默认仓库已' + (result.created ? '创建' : '复用') + '：' + result.remote + '（请再点「保存配置」持久化）' });
                  set('remote', result.remote);
                  set('remoteMode', 'auto-github');
                  const data = await call('/sync/onboarding').catch(() => null);
                  setOnboarding(data);
                } catch (e) { setMessage({ ok: false, text: '连接失败：' + e.message }); }
              },
            }, '使用默认仓库并继续')),
          h('details', { style: { marginTop: 8 } },
            h('summary', { className: 'wrel-muted' }, '登录帮助 / 其他托管站'),
            h('pre', { className: 'wrel-mono', style: { whiteSpace: 'pre-wrap', margin: '6px 0' } },
              (onboarding.hints.github || []).join('\n') + '\n\n' + (onboarding.hints.other || []).join('\n')),
            h('ul', { className: 'wrel-muted' }, (onboarding.hints.notes || []).map((note) => h('li', { key: note }, note))))) : null,
        h('div', { className: 'wrel-form-grid' },
          h(Field, { label: '私有仓库地址（例如 git@github.com:you/dsh-sync.git）', value: form.remote, onChange: (value) => set('remote', value) }),
          h(Field, { label: '代理（留空自动读取系统代理）', value: form.proxy, onChange: (value) => set('proxy', value) })),
        h('div', { className: 'wrel-form-grid' },
          h(Field, { label: '分支', value: form.branch, onChange: (value) => set('branch', value) }),
          h(Field, { label: '自动同步间隔（秒）', value: String(form.intervalSeconds), onChange: (value) => set('intervalSeconds', Number(value) || 300) })),
        h('div', { className: 'wrel-section-title' }, '同步内容与触发'),
        h('div', { className: 'wrel-checks' },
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
            h('span', null, '退出时推送')),
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: form.instructions, onChange: (event) => set('instructions', event.target.checked) }),
            h('span', null, '同步指令与技能（AGENTS.md / skills）')),
          h('label', { className: 'wrel-check', style: { margin: 0 } },
            h('input', { type: 'checkbox', checked: form.settings, onChange: (event) => set('settings', event.target.checked) }),
            h('span', null, '同步设置白名单（实验性）'))),
        h('div', { className: 'wrel-row' },
          h('button', { className: 'wrel-btn', type: 'button', 'data-primary': 'true', disabled: !!busy, onClick: save }, busy === 'save' ? '保存中…' : '保存配置'),
          h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy, onClick: runNow }, busy === 'run' ? '同步中…' : '立即同步'),
          h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy, onClick: load }, '重新读取')),
        h('div', { className: 'wrel-section-title' }, '冲突处理'),
        h('div', { className: 'wrel-field' },
          h('label', null, '项目文件冲突处理'),
          h('select', {
            className: 'wrel-select', value: form.projectConflictStrategy,
            onChange: (event) => set('projectConflictStrategy', event.target.value),
          },
            h('option', { value: 'keep-both' }, '保留双方（远端保留，本地副本存 .conflicts）'),
            h('option', { value: 'keep-remote' }, '保留远端'),
            h('option', { value: 'keep-local' }, '保留本地（远端另存）'))),
        progress ? h('p', { className: 'wrel-muted' },
          '同步中：' + (progress.stage || '') + ' · ' + formatSize(progress.bytes)
          + (progress.speedBps ? (' · ' + formatSize(progress.speedBps) + '/s') : '')) : null,
        h('div', { className: 'wrel-row', style: { marginTop: 10 } },
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: async () => {
            try { setPreview(await call('/sync/preview')); } catch (e) { setMessage({ ok: false, text: '预览失败：' + e.message }); }
          } }, '同步预览'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: async () => {
            try { setDoctor(await call('/sync/doctor')); } catch (e) { setMessage({ ok: false, text: '诊断失败：' + e.message }); }
          } }, '诊断'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: async () => {
            try { const data = await call('/sync/conflicts'); setConflicts(data.conflicts || []); } catch (e) { setMessage({ ok: false, text: '读取冲突失败：' + e.message }); }
          } }, '冲突原件（' + conflicts.length + '）'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: async () => {
            try { const result = await postJson('/sync/cancel', {}); setMessage({ ok: true, text: '已请求取消：' + JSON.stringify(result) }); }
            catch (e) { setMessage({ ok: false, text: '取消失败：' + e.message }); }
          } }, '取消同步'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: async () => {
            if (!window.confirm('清理 30 天前的冲突原件与同步前备份？')) return;
            try {
              const result = await postJson('/sync/cleanup', { confirm: true, days: 30 });
              setMessage({ ok: true, text: '已清理冲突 ' + result.removedConflicts + ' 个、备份 ' + result.removedBackups + ' 个。' });
              setConflicts([]);
            } catch (e) { setMessage({ ok: false, text: '清理失败：' + e.message }); }
          } }, '清理 30 天前')),
        preview ? h('pre', { className: 'wrel-mono', style: { whiteSpace: 'pre-wrap', marginTop: 8 } }, JSON.stringify(preview, null, 2)) : null,
        doctor ? h('pre', { className: 'wrel-mono', style: { whiteSpace: 'pre-wrap', marginTop: 8 } }, JSON.stringify(doctor, null, 2)) : null,
        conflicts.length ? h('div', { style: { marginTop: 10 } },
          h('h2', null, '冲突原件'),
          h('ul', { className: 'wrel-list' }, conflicts.map((conflict) => h('li', { key: conflict.id },
            h('span', { className: 'wrel-mono' }, conflict.originalRel || conflict.id),
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-small': 'true',
              onClick: async () => {
                try { setDetail(await postJson('/sync/conflicts/detail', { id: conflict.id })); }
                catch (e) { setMessage({ ok: false, text: '读取对比失败：' + e.message }); }
              },
            }, '对比'),
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-small': 'true',
              onClick: async () => {
                if (!window.confirm('把冲突原件另建为一个新会话？可稍后重启在项目里查看。')) return;
                try {
                  const result = await postJson('/sync/conflicts/create-session', { confirm: true, id: conflict.id });
                  setMessage({ ok: true, text: '已另建会话 ' + result.newSessionId + '（重启后可在项目中查看）' });
                } catch (e) { setMessage({ ok: false, text: '另建失败：' + e.message }); }
              },
            }, '另建会话'),
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-small': 'true',
              onClick: async () => {
                if (!window.confirm('用冲突原件覆盖当前会话文件？原文件会先备份。')) return;
                try {
                  await postJson('/sync/conflicts/restore', { confirm: true, id: conflict.id });
                  setMessage({ ok: true, text: '已还原：' + (conflict.originalRel || conflict.id) });
                } catch (e) { setMessage({ ok: false, text: '还原失败：' + e.message }); }
              },
            }, '还原'))))) : null,
        backups.length ? h('div', { style: { marginTop: 14 } },
          h('h2', null, '同步前备份'),
          h('ul', { className: 'wrel-list' }, backups.map((backup) => h('li', { key: backup.id },
            h('span', { className: 'wrel-mono' }, backup.id + ' · ' + backup.files + ' 个文件'),
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-small': 'true',
              onClick: async () => {
                if (!window.confirm('用该备份覆盖本机会话与登记表？当前内容会另存。')) return;
                try {
                  const result = await postJson('/sync/backups/restore', { confirm: true, id: backup.id });
                  setMessage({ ok: true, text: '已还原 ' + result.restored + ' 个文件（当前内容另存：' + result.safety + '）' });
                } catch (e) { setMessage({ ok: false, text: '还原失败：' + e.message }); }
              },
            }, '还原'))))) : null,
        settingsVersion ? h('p', { className: 'wrel-muted', style: { marginTop: 8 } },
          '设置版本记录：schema ' + (settingsVersion.schema ?? '?') + ' · ' + (settingsVersion.at || ''),
          h('button', {
            className: 'wrel-btn', type: 'button', 'data-small': 'true', style: { marginLeft: 8 },
            onClick: async () => {
              try { await postJson('/sync/settings/clear', { confirm: true }); setSettingsVersion(null); setMessage({ ok: true, text: '设置版本记录已清除。' }); }
              catch (e) { setMessage({ ok: false, text: '清除失败：' + e.message }); }
            },
          }, '清除')) : null,
        workspaces.length ? h('div', { style: { marginTop: 14 } },
          h('h2', null, '项目文件的本机目录（路径映射）'),
          h('p', { className: 'wrel-hint' }, '留空表示使用登记路径；填写后该项目的文件同步到这里。'),
          workspaces.map((workspace) => h('div', { key: workspace.id, className: 'wrel-field' },
            h('label', null, workspace.title || workspace.id),
            h('input', {
              value: paths[workspace.id] || '',
              placeholder: workspace.path,
              spellCheck: false,
              onChange: (event) => setPaths((current) => ({ ...current, [workspace.id]: event.target.value })),
            }))),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: async () => {
            const mapping = {};
            for (const [id, value] of Object.entries(paths)) if (value && value.trim()) mapping[id] = value.trim();
            try {
              await postJson('/sync/config', { patch: { workspacePaths: mapping } });
              setMessage({ ok: true, text: '路径映射已保存。' });
            } catch (e) { setMessage({ ok: false, text: '保存失败：' + e.message }); }
          } }, '保存路径映射')) : null,
        message ? h('p', { className: message.ok ? 'wrel-ok' : 'wrel-error', style: { marginTop: 10 } }, message.text) : null,
        detail ? h(ConflictModal, { detail, onClose: () => setDetail(null) }) : null,
        takeover ? h('div', { className: 'wrel-modal-mask' },
          h('div', { className: 'wrel-modal', style: { width: 'min(620px,92vw)' } },
            h('div', { className: 'wrel-modal-head' }, h('b', null, '设置版本较新'), h('span')),
            h('div', { style: { padding: '14px 16px' } },
              h('p', null, '远端仓库的设置版本（schema ' + (settingsVersion && settingsVersion.schema) + '）高于本机，设置投影已暂停。'),
              h('p', { className: 'wrel-muted' }, '可以：清除版本记录并由本机接管（建议先确认另一台机器已停用设置同步），或关闭此提示保持只读。')),
            h('div', { className: 'wrel-modal-foot' },
              h('button', {
                className: 'wrel-btn', type: 'button', 'data-primary': 'true',
                onClick: async () => {
                  try { await postJson('/sync/settings/clear', { confirm: true }); setTakeover(false); setSettingsVersion(null); setMessage({ ok: true, text: '已清除版本记录，本机将接管设置投影。' }); }
                  catch (e) { setMessage({ ok: false, text: '清除失败：' + e.message }); }
                },
              }, '清除并接管'),
              h('button', { className: 'wrel-btn', type: 'button', onClick: () => setTakeover(false) }, '稍后')))) : null);
    }

    // 优先使用宿主的原生目录选择器（桌面端由 Electron 弹出 Windows 选择框）；
    // 不可用时回退到本插件内置的模态选择器。
    async function nativePickDirectory() {
      try {
        const picker = typeof globalThis !== 'undefined' ? globalThis.__DSH_DIRECTORY_PICKER__ : null;
        if (picker && typeof picker.pick === 'function') {
          const picked = await picker.pick();
          if (picked) return String(picked);
        }
      } catch { /* 继续尝试服务方式 */ }
      try {
        const service = clientCtx && typeof clientCtx.get === 'function' ? clientCtx.get('uiWorkspace') : null;
        if (service && typeof service.pickDirectory === 'function') {
          const picked = await service.pickDirectory();
          if (picked) return String(picked);
        }
      } catch { /* 回退内置选择器 */ }
      return null;
    }

    // 通用目录选择：输入框 + 「浏览…」打开「另存为」式的模态选择器。
    function DirPicker(props) {
      const [open, setOpen] = useState(false);
      return h('div', null,
        h('div', { className: 'wrel-row' },
          h('input', {
            value: props.value || '',
            placeholder: props.placeholder || '选择目录…',
            spellCheck: false,
            style: { flex: '1 1 320px' },
            onChange: (event) => props.onChange(event.target.value),
          }),
          h('button', {
            className: 'wrel-btn', type: 'button', 'data-small': 'true',
            onClick: async () => {
              const picked = await nativePickDirectory();
              if (picked) props.onChange(picked);
              else setOpen(true);
            },
          }, '浏览…')),
        open ? h(DirModal, {
          value: props.value || '',
          onPick: (path) => { props.onChange(path); setOpen(false); },
          onClose: () => setOpen(false),
        }) : null);
    }

    function dirTime(ms) {
      if (!ms) return '';
      try {
        const date = new Date(ms);
        const pad = (value) => String(value).padStart(2, '0');
        return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
      } catch { return ''; }
    }

    function DirModal(props) {
      const [places, setPlaces] = useState([]);
      const [data, setData] = useState(null);
      const [current, setCurrent] = useState(props.value || '');
      const [typed, setTyped] = useState(props.value || '');
      const [error, setError] = useState(null);
      const [loading, setLoading] = useState(false);

      const go = useCallback(async (path) => {
        setLoading(true); setError(null);
        try {
          const result = await call('/browse?path=' + encodeURIComponent(path || ''));
          setData(result);
          setCurrent(result.path || '');
          setTyped(result.path || '');
        } catch (e) { setError(e.message); }
        finally { setLoading(false); }
      }, []);

      useEffect(() => {
        call('/places').then((result) => setPlaces(result.places || [])).catch(() => {});
        go(props.value || '');
      }, []);

      const segments = String(current || '').split(/[\\/]+/).filter(Boolean);
      const crumbs = [h('button', { key: 'root', className: 'wrel-crumb', type: 'button', onClick: () => go('') }, '此电脑')];
      let acc = '';
      for (let index = 0; index < segments.length; index += 1) {
        const segment = segments[index];
        if (index === 0 && /^[A-Za-z]:$/.test(segment)) acc = segment + '\\';
        else acc = acc === '' ? segment : (acc.endsWith('\\') ? acc + segment : acc + '\\' + segment);
        crumbs.push(h('span', { key: 'sep' + index, className: 'wrel-muted' }, ' › '));
        crumbs.push(h('button', { key: 'seg' + index, className: 'wrel-crumb', type: 'button', onClick: () => go(acc) }, segment));
      }

      const rows = [];
      for (const entry of (data && data.entries) || []) {
        rows.push(h('tr', { key: entry.path, className: 'wrel-dir-row', onClick: () => go(entry.path) },
          h('td', null, h('span', { className: 'wrel-dir-icon' }, '📁'), ' ', entry.name),
          h('td', null, dirTime(entry.mtime))));
      }

      const sidePanel = h('div', { className: 'wrel-modal-side' },
        h('div', { className: 'wrel-muted', style: { marginBottom: 6 } }, '位置'),
        places.map((place) => h('button', {
          key: place.path, className: 'wrel-side-item', type: 'button', onClick: () => go(place.path),
        }, place.label)),
        h('button', { className: 'wrel-side-item', type: 'button', onClick: () => go('') }, '此电脑（盘符）'));

      const listPanel = h('div', { className: 'wrel-modal-list' },
        h('table', { className: 'wrel-table' },
          h('thead', null, h('tr', null, h('th', null, '名称'), h('th', null, '修改时间'))),
          h('tbody', null, rows.length ? rows : h('tr', null, h('td', { colSpan: 2, className: 'wrel-muted' }, loading ? '读取中…' : '没有子目录')))));

      const mainPanel = h('div', { className: 'wrel-modal-main' },
        h('div', { className: 'wrel-row', style: { marginBottom: 8 } },
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', disabled: !(data && data.parent), onClick: () => go(data.parent) }, '↑ 上一级'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', disabled: loading, onClick: () => go(current) }, '刷新'),
          h('div', { className: 'wrel-crumbs' }, crumbs)),
        error ? h('p', { className: 'wrel-error' }, error) : null,
        listPanel);

      const footPanel = h('div', { className: 'wrel-modal-foot' },
        h('input', {
          value: typed, spellCheck: false, style: { flex: '1 1 300px' },
          onChange: (event) => setTyped(event.target.value),
        }),
        h('button', { className: 'wrel-btn', type: 'button', 'data-primary': 'true', onClick: () => props.onPick(typed.trim() || current) }, '选择此目录'),
        h('button', { className: 'wrel-btn', type: 'button', onClick: props.onClose }, '取消'));

      const bodyPanel = h('div', { className: 'wrel-modal-body' }, sidePanel, mainPanel);
      const dialog = h('div', { className: 'wrel-modal', role: 'dialog', 'aria-label': '选择目录' },
        h('div', { className: 'wrel-modal-head' },
          h('b', null, '选择目录'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: props.onClose }, '✕')),
        bodyPanel,
        footPanel);

      return h('div', {
        className: 'wrel-modal-mask',
        onClick: (event) => { if (event.target === event.currentTarget) props.onClose(); },
      }, dialog);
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
      const [inv, setInv] = useState(() => readCache('exportInventory', null));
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

      const loadInventory = useCallback(async () => {
        setError(null);
        try {
          const data = await call('/export/inventory');
          setInv(data);
          writeCache('exportInventory', data);
          setSelected((data.workspaces || []).map((workspace) => workspace.id));
        } catch (e) { setError(e.message); }
      }, []);

      useEffect(() => {
        alive.current = true;
        loadInventory();
        return () => { alive.current = false; };
      }, [loadInventory]);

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
          h('p', { className: error ? 'wrel-error' : 'wrel-muted' }, error ? ('读取工作区失败：' + error) : '正在读取工作区…'),
          error ? h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: loadInventory }, '重试') : null);
      }

      const result = task && task.state === 'done' ? task.result : null;

      return h('div', null,
        h('p', { className: 'wrel-hint' }, '勾选要带走的工作区，导出为每项目一个 .dshmig（ZIP），连同项目文件一起打包。'),
        h('div', { className: 'wrel-row', style: { marginBottom: 8 } },
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => setSelected(workspaces.map((workspace) => workspace.id)) }, '全选'),
          h('button', { className: 'wrel-btn', type: 'button', 'data-small': 'true', onClick: () => setSelected([]) }, '清空'),
          h('span', { className: 'wrel-muted' }, '已选 ' + selected.length + ' 个工作区 · ' + formatSize(totalBytes))),
        h('div', { className: 'wrel-scroll' },
          h('table', { className: 'wrel-table' },
            h('thead', null, h('tr', null, h('th', null, ''), h('th', null, '工作区'), h('th', null, '路径'), h('th', null, '会话'), h('th', null, '体积'))),
            h('tbody', null, workspaces.map((workspace) => h('tr', { key: workspace.id },
              h('td', null, h('input', { type: 'checkbox', checked: selected.includes(workspace.id), onChange: (event) => toggle(workspace.id, event.target.checked) })),
              h('td', null, workspace.title || '(未命名)'),
              h('td', { className: 'wrel-mono' }, workspace.path),
              h('td', null, String(workspace.sessionCount || 0)),
              h('td', null, formatSize(workspace.bytes))))))),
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
          '导出完成：' + result.workspaces + ' 个工作区 · ' + result.sessions + ' 个会话 · ' + formatSize(result.bytes)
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
                    h('td', null, formatSize(bundle.bytes))))))),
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
              h('td', null, formatSize(pack.bytes)),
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
                h('span', { className: 'wrel-muted' },
                  '显示 ' + (group.sessions || []).length + (typeof group.registeredCount === 'number' ? (' / 登记 ' + group.registeredCount) : '') + ' 个会话'
                  + (group.hiddenCount ? ('（已隐藏 ' + group.hiddenCount + ' 个）') : '')),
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
        h('p', { className: 'wrel-muted' }, '列表口径与侧栏一致：不显示子代理会话、空会话与已归档会话；「登记」是工作区表里的会话总数。'),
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

    // ============ 跨机搬家 ============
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
        h('th', null, '会话（源）'),
        h('th', null, '大小'),
        h('th', null, '最后更新'),
        h('th', null, '内容（对比目标）')));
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

    // ============ 主页面（本地迁移） ============
function Page() {
      const [step, setStep] = useState(1);
      const [status, setStatus] = useState(() => readCache('status', null));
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
      const [message, setMessage] = useState(null);
      const [updateInfo, setUpdateInfo] = useState(readUpdateCache);
      const [checkingUpdate, setCheckingUpdate] = useState(false);
      const [fromManual, setFromManual] = useState(false);
      const [toManual, setToManual] = useState(false);
      const [targetManual, setTargetManual] = useState(false);
      const [roots, setRoots] = useState([]);
      const [tab, setTab] = useState('local');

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
        const info = await getStatus(true);
        setStatus(info);
        writeCache('status', info);
        setBackups(info.backups || []);
        setFrom((current) => current || ((info.homes.find((home) => home.hasStore && home.label !== 'current (DSH_HOME)') || info.homes.find((home) => home.hasStore) || {}).path || ''));
        setTo((current) => current || info.currentHome || '');
        return info;
      }, []);

      useEffect(() => {
        refreshStatus().catch((e) => setError(e.message));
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
          const key = workspace.key || workspace.title;
    const chosen = selection[key] || {};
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
          next[workspace.key || workspace.title] = Object.fromEntries(workspace.sessions.filter((s) => !s.action).map((s) => [s.sessionId, true]));
        }
        setSelection(next);
        setOpenWorkspaces([]);
      }
      function toggleSession(title, id) {
        setSelection((current) => {
          const existing = current[title] || {};
          return { ...current, [title]: { ...existing, [id]: existing[id] === false } };
        });
      }
      function setAllSessions(title, value) {
        setSelection((current) => {
          const workspace = plan.workspaces.find((w) => (w.key || w.title) === title);
          const list = workspace ? workspace.sessions.filter((s) => !s.action) : [];
          return { ...current, [title]: Object.fromEntries(list.map((s) => [s.sessionId, value])) };
        });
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
          const key = workspace.key || workspace.title;
    const chosen = selection[key] || {};
          const chosenCount = workspace.sessions.filter((s) => !s.action && chosen[s.sessionId] !== false).length;
          const open = openWorkspaces.includes(key);
          // 源 home 的会话大小合计（只统计勾选的会话）
          const chosenBytes = workspace.sessions.reduce((sum, session) => (
            !session.action && chosen[session.sessionId] !== false ? sum + (Number(session.sizeBytes) || 0) : sum
          ), 0);
          planRows.push(h('tr', { key: key + '-row' },
            h('td', null, h('input', {
              type: 'checkbox',
              checked,
              onChange: (event) => setExcluded((current) => event.target.checked
                ? current.filter((title) => title !== workspace.title)
                : [...current, workspace.title]),
            })),
            h('td', null, workspace.title),
            h('td', { className: 'wrel-mono wrel-wrap-text' }, workspace.sourcePath || ''),
            h('td', { className: 'wrel-mono wrel-wrap-text' }, workspace.targetPath),
            h('td', null, chosenCount + ' / ' + workspace.sessions.length + ' · ' + formatSize(chosenBytes)),
            h('td', null, workspace.sourceMissing
              ? h('span', { className: 'wrel-badge', 'data-tone': 'bad' }, '源目录缺失（仅会话）')
              : workspace.targetDirExists
                ? h('span', { className: 'wrel-badge', 'data-tone': 'warn' }, '将复用副本')
                : h('span', { className: 'wrel-badge', 'data-tone': 'ok' }, '复制目录')),
            h('td', null, h('button', {
              className: 'wrel-btn',
              type: 'button',
              'data-small': 'true',
              onClick: () => setOpenWorkspaces((current) => current.includes(key)
                ? current.filter((item) => item !== key)
                : [...current, key]),
            }, open ? '收起会话' : '选择会话'))));
          if (open) {
            planRows.push(h('tr', { key: key + '-sessions' },
              h('td', { colSpan: 7 }, h(SessionPicker, {
                workspace,
                chosen,
                onToggle: (id) => toggleSession(key, id),
                onAll: (value) => setAllSessions(key, value),
              }))));
          }
        }
      }

      const stepBar = h(Steps, { step });
      const banner = h(UpdateBanner, { info: updateInfo, onCheck: loadUpdate, checking: checkingUpdate });
      const errorBox = error ? h('div', { className: 'wrel-error' }, error) : null;
      const messageBox = message ? h('div', { className: 'wrel-ok' }, message) : null;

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
        }),
        h(HomeList, { homes: status && status.homes ? status.homes : [] }),
        h('div', { className: 'wrel-row', style: { marginTop: 12 } },
          h('button', { className: 'wrel-btn', type: 'button', disabled: !!busy, onClick: () => refreshStatus().catch((e) => setError(e.message)) }, '重新检测'),
          h('button', {
            className: 'wrel-btn', type: 'button', disabled: !!busy,
            onClick: async () => {
              if (!window.confirm('按会话 header 重建目标端登记表？会去重同名路径、把重复会话副本移入回收站，并清理幽灵会话。请先完全退出目标端 DSH。')) return;
              setBusy('repair'); setError(null); setMessage(null);
              try {
                const report = await postJson('/repair/registry', { home: to, confirm: true });
                setMessage('登记表已重建：' + report.workspaces + ' 个工作区 / ' + report.sessionsScanned + ' 个会话'
                  + (report.sessionsInvalid ? '（跳过 ' + report.sessionsInvalid + ' 个无效会话）' : '')
                  + (report.backupDir ? '；备份：' + report.backupDir : ''));
                await refreshStatus();
              } catch (e) { setError(e.message); }
              finally { setBusy(''); }
            },
          }, busy === 'repair' ? '修复中…' : '修复登记表'),
          h('button', {
            className: 'wrel-btn', type: 'button', disabled: !!busy,
            onClick: async () => {
              if (!window.confirm('把 storages 下的旧副本、旧备份与旧修复脚本移入回收站？不会删除 workspace.json。')) return;
              setBusy('cleanup'); setError(null); setMessage(null);
              try {
                const result = await postJson('/repair/cleanup', { home: to, confirm: true });
                setMessage(result.moved.length ? ('已移入回收站：' + result.moved.join('、') + '（' + result.target + '）') : '没有需要清理的影子文件。');
              } catch (e) { setError(e.message); }
              finally { setBusy(''); }
            },
          }, busy === 'cleanup' ? '清理中…' : '清理影子文件'),
          h('button', {
            className: 'wrel-btn', type: 'button', 'data-primary': 'true', disabled: !!busy || !from || !to || !targetRoot,
            onClick: runPlan,
          }, busy === 'plan' ? '预演中…' : '预演下一步')),
        status ? h('div', { className: 'wrel-muted', style: { marginTop: 12 } },
          '当前运行：' + ((status.runtime && status.runtime.app) || '未知') + '；检测到 ' + status.homes.filter((home) => home.hasStore).length + ' 个数据目录') : null);

      const stepTwo = plan ? h('div', { className: 'wrel-card' },
        h('h2', null, '预演与选择'),
        h('p', { className: 'wrel-hint' }, '按工作区或单个会话勾选要迁移的内容；取消勾选的不会被复制、登记或改写。'),
        h('p', { className: 'wrel-hint' },
          '源：', h('span', { className: 'wrel-mono' }, plan.from),
          ' → 目标：', h('span', { className: 'wrel-mono' }, plan.to),
          '（新工作区目录位于 ', h('span', { className: 'wrel-mono' }, plan.targetRoot), '，列表中的会话均来自源 home）'),
        plan.skippedMissing && plan.skippedMissing.length
          ? h('p', { className: 'wrel-hint' }, '已跳过源目录不存在的工作区：' + plan.skippedMissing.map((item) => item.title).join('、'))
          : null,
        plan.duplicates && plan.duplicates.length
          ? h('p', { className: 'wrel-hint' }, '同名工作区保留最早创建的一个：' + plan.duplicates.map((item) => item.title + '（保留 ' + item.kept + '）').join('；'))
          : null,
        h('div', { className: 'wrel-summary' },
          h('span', null, '工作区 ', h('b', null, selectedWorkspaces.length), ' / ' + plan.workspaces.length),
          h('span', null, '会话 ', h('b', null, selectedSessionIds.length)),
          h('span', null, '已选大小 ', h('b', null, formatSize(plan.workspaces.reduce((sum, workspace) => {
            const chosenMap = selection[workspace.key || workspace.title] || {};
            return sum + workspace.sessions.reduce((total, session) => (
              !session.action && chosenMap[session.sessionId] !== false ? total + (Number(session.sizeBytes) || 0) : total
            ), 0);
          }, 0)))),
          h('span', null, '目标根目录 ', h('span', { className: 'wrel-mono' }, plan.targetRoot))),
        h('div', { className: 'wrel-scroll' },
          h('table', { className: 'wrel-table' },
            h('thead', null, h('tr', null,
              h('th', null, ''),
              h('th', null, '工作区'),
              h('th', null, '源路径（源 home）'),
              h('th', null, '目标路径（目标 home）'),
              h('th', null, '会话 · 大小'),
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
            h('button', { className: 'wrel-btn', type: 'button', onClick: () => { setStep(1); setPlan(null); setResult(null); } }, '再做一次'),
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-primary': 'true', disabled: !!busy,
              onClick: async () => {
                if (!window.confirm('DSH 将退出并自动重启，未保存的输入会丢失。继续？')) return;
                setBusy('restart'); setError(null); setMessage(null);
                try {
                  await postJson('/restart', { confirm: true });
                  setMessage('DSH 将在大约 4 秒内自动重启，请稍候…');
                } catch (e) { setError(e.message); setBusy(''); }
              },
            }, busy === 'restart' ? '重启中…' : '重启 DSH')))
          : h('p', { className: 'wrel-muted' }, '尚未执行迁移。'),
        backups.length ? h('div', { style: { marginTop: 18 } },
          h('h2', null, '可回退的备份'),
          h('ul', { className: 'wrel-list' }, backups.map((backup) => h('li', { key: backup.id },
            h('span', { className: 'wrel-mono' }, backup.id + (backup.from ? '  ←  ' + backup.from : '')),
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-danger': 'true', disabled: !!busy,
              onClick: () => runRollback(backup.id),
            }, busy === 'rollback' ? '回退中…' : '回退'))))) : null);

      return h('div', { className: 'wrel-page' },
        h('style', null, CSS),
        h('div', { className: 'wrel-wrap' },
          h('div', { className: 'wrel-head' },
            h('h1', null, '数据迁移'),
            h('p', null, '一个入口做三类数据迁移：本机换路径、跨机一次性搬家、跨机持续同步。')),
          banner,
          h(Tabs, { tab, onChange: setTab }),
          errorBox,
          messageBox,
          tab === 'local' ? h('div', null,
            h('p', { className: 'wrel-hint' }, '若已启用「持续同步」，请先在「持续同步」页暂停自动同步，避免迁移与同步同时改写注册表。'),
            stepBar,
            step === 1 ? stepOne : null,
            step === 2 ? stepTwo : null,
            step === 3 ? stepThree : null) : null,
          tab === 'sync' ? h('div', { className: 'wrel-card' },
            h('h2', null, '跨机持续同步'),
            h('p', { className: 'wrel-hint' }, '会话、附件、设置与项目文件通过你自己的私有 Git 仓库在两台电脑之间双向同步；配置保存在本机，不需要打开其它页面。'),
            h(SyncConfig)) : null,
          tab === 'export' ? h(MigratePanel, null, null) : null));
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
      clientCtx = ctx;
      if (typeof ctx.inject === 'function') {
        ctx.inject(['layout'], (guarded) => {
          nav = guarded.layout;
          guarded.effect(() => () => { if (nav === guarded.layout) nav = null; });
        });
      }
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
        { name: 'sidebar.panellist', id: 'workspace-relocate', order: 470, label: '数据迁移' },
        NavIcon,
      ));
      const SafePage = () => h(ErrorBoundary, null, h(Page));
      ctx.slots.inject('main', () => ctx.slots.register(
        { name: 'main', key: 'workspace-relocate', id: 'workspace-relocate-panel' },
        SafePage,
      ));
    }

    return {
      name: 'dsh-workspace-relocate',
      inject: ['slots'],
      apply,
    };
    })();
    return ownModule;
  },
});
