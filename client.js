// dsh-workspace-relocate 浏览器端界面：侧栏「迁移」入口 + 主区迁移页面 + 设置分节入口。
// 由 dsh 的模块加载器装载；只使用宿主提供的 react，不加载其它内部包。
window.__ModuleLoader__.load({
  id: 'dsh-workspace-relocate',
  factory: (require) => {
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
    const planRelocate = (body) => call('/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const applyRelocate = (body) => call('/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const verifyHome = (home) => call('/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ home }) });
    const listBackups = (home) => call('/backups' + (home ? '?home=' + encodeURIComponent(home) : ''));
    const rollback = (body) => call('/rollback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

    const CSS = `
.wrel-wrap{max-width:940px;margin:0 auto;padding:28px 24px 56px;color:var(--dsw-alias-text-1,#1f2329);font-size:14px;line-height:1.6}
.wrel-head h1{font-size:22px;margin:0 0 6px;font-weight:600}
.wrel-head p{margin:0;color:var(--dsw-alias-text-2,#5c6670);font-size:13px}
.wrel-steps{display:flex;gap:10px;margin:22px 0 26px}
.wrel-step{flex:1;display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:10px;border:1px solid var(--dsw-alias-border-1,#e3e7ec);background:var(--dsw-alias-bg-2,#f6f8fa);color:var(--dsw-alias-text-2,#5c6670);font-size:13px}
.wrel-step[data-active="true"]{background:#4d6bfe;border-color:#4d6bfe;color:#fff;font-weight:600}
.wrel-step[data-done="true"]{border-color:#8bb2ff;color:#2f56d8}
.wrel-card{border:1px solid var(--dsw-alias-border-1,#e3e7ec);border-radius:12px;padding:20px 22px;margin-bottom:16px;background:var(--dsw-alias-bg-1,#fff)}
.wrel-card h2{font-size:15px;margin:0 0 4px;font-weight:600}
.wrel-hint{margin:0 0 16px;color:var(--dsw-alias-text-2,#5c6670);font-size:13px}
.wrel-field{margin-bottom:14px}
.wrel-field label{display:block;font-size:13px;margin-bottom:5px;color:var(--dsw-alias-text-2,#5c6670)}
.wrel-field input{width:100%;box-sizing:border-box;padding:9px 11px;border-radius:8px;border:1px solid var(--dsw-alias-border-1,#d9dee5);background:var(--dsw-alias-bg-1,#fff);color:inherit;font-size:13px;font-family:inherit}
.wrel-field input:focus{outline:2px solid #4d6bfe33;border-color:#4d6bfe}
.wrel-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.wrel-btn{border:1px solid var(--dsw-alias-border-1,#d9dee5);background:var(--dsw-alias-bg-1,#fff);color:inherit;padding:8px 16px;border-radius:8px;font-size:13px;cursor:pointer;font-family:inherit}
.wrel-btn:hover:not(:disabled){border-color:#4d6bfe;color:#2f56d8}
.wrel-btn[data-primary="true"]{background:#4d6bfe;border-color:#4d6bfe;color:#fff}
.wrel-btn[data-primary="true"]:hover:not(:disabled){background:#3f5be0;color:#fff}
.wrel-btn[data-danger="true"]{border-color:#e5484d;color:#e5484d}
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
.wrel-check{display:flex;align-items:flex-start;gap:8px;font-size:13px;margin:10px 0 16px}
.wrel-check input{margin-top:3px}
.wrel-summary{display:flex;gap:18px;flex-wrap:wrap;margin:8px 0 14px;font-size:13px}
.wrel-summary b{font-size:16px}
.wrel-list{list-style:none;margin:0;padding:0}
.wrel-list li{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--dsw-alias-border-1,#eef1f4);font-size:13px}
.wrel-muted{color:var(--dsw-alias-text-2,#5c6670);font-size:12px}
.wrel-nav-icon{display:inline-flex;align-items:center;justify-content:center;width:100%;height:100%;cursor:pointer}
`;

    function Steps({ step }) {
      const labels = ['1. 选择目录', '2. 预演确认', '3. 执行与校验'];
      return h('div', { className: 'wrel-steps' },
        labels.map((label, index) => h('div', {
          key: label,
          className: 'wrel-step',
          'data-active': index + 1 === step,
          'data-done': index + 1 < step,
        }, label)));
    }

    function Field({ label, value, onChange, placeholder, list }) {
      return h('div', { className: 'wrel-field' },
        h('label', null, label),
        h('input', {
          value: value || '',
          placeholder: placeholder || '',
          list: list || undefined,
          onChange: (event) => onChange(event.target.value),
          spellCheck: false,
        }));
    }

    function Page() {
      const [step, setStep] = useState(1);
      const [status, setStatus] = useState(null);
      const [from, setFrom] = useState('');
      const [to, setTo] = useState('');
      const [targetRoot, setTargetRoot] = useState('C:\\DSH-workspace');
      const [plan, setPlan] = useState(null);
      const [excluded, setExcluded] = useState([]);
      const [confirmed, setConfirmed] = useState(false);
      const [closedClients, setClosedClients] = useState(false);
      const [result, setResult] = useState(null);
      const [verified, setVerified] = useState(null);
      const [backups, setBackups] = useState([]);
      const [busy, setBusy] = useState('');
      const [error, setError] = useState(null);

      const refreshStatus = useCallback(async () => {
        const info = await getStatus();
        setStatus(info);
        setBackups(info.backups || []);
        if (!from && info.homes.length) {
          const source = info.homes.find((home) => home.hasStore && home.label !== 'current (DSH_HOME)') || info.homes.find((home) => home.hasStore);
          if (source) setFrom(source.path);
        }
        if (!to && info.currentHome) setTo(info.currentHome);
        return info;
      }, [from, to]);

      useEffect(() => { refreshStatus().catch((e) => setError(e.message)); }, []);

      const selectedTitles = useMemo(() => {
        if (!plan) return [];
        return plan.workspaces.map((w) => w.title).filter((title) => !excluded.includes(title));
      }, [plan, excluded]);

      async function runPlan() {
        setError(null); setBusy('plan');
        try {
          const data = await planRelocate({ from, to, targetRoot, titles: undefined });
          setPlan(data);
          setExcluded([]);
          setConfirmed(false);
          setStep(2);
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      async function runApply() {
        setError(null); setBusy('apply');
        try {
          const data = await applyRelocate({ from, to, targetRoot, titles: selectedTitles, confirm: true });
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
          setError(null);
          const info = await getStatus().catch(() => null);
          if (info) { setStatus(info); setBackups(info.backups || []); }
          window.alert('回退完成：搬回目录 ' + data.dirsMovedBack + '，还原文件 ' + data.filesRestored + '，问题数 ' + (data.verify && data.verify.problems));
          setStep(1);
        } catch (e) { setError(e.message); }
        finally { setBusy(''); }
      }

      const homeOptions = (status && status.homes ? status.homes : []).map((home) => home.path);

      return h('div', { className: 'wrel-wrap' },
        h('style', null, CSS),
        h('div', { className: 'wrel-head' },
          h('h1', null, '工作区迁移'),
          h('p', null, '把工作区与会话复制到另一个 DSH 数据目录的新路径。源目录只读；目标写入前会备份，可回退。')),
        h(Steps, { step }),
        error ? h('div', { className: 'wrel-error' }, error) : null,

        step === 1 ? h('div', { className: 'wrel-card' },
          h('h2', null, '选择源与目标'),
          h('p', { className: 'wrel-hint' }, '两侧都必须是 DSH 数据目录（含 storages/workspace.json）。目标根目录用来放复制出来的工作区文件。'),
          h('datalist', { id: 'wrel-homes' }, homeOptions.map((path) => h('option', { key: path, value: path }))),
          h(Field, { label: '源 home（要从这里迁出）', value: from, onChange: setFrom, list: 'wrel-homes' }),
          h(Field, { label: '目标 home（迁移到这里）', value: to, onChange: setTo, list: 'wrel-homes' }),
          h(Field, { label: '目标根目录', value: targetRoot, onChange: setTargetRoot }),
          h('div', { className: 'wrel-row' },
            h('button', { className: 'wrel-btn', type: 'button', onClick: () => refreshStatus().catch((e) => setError(e.message)), disabled: !!busy }, '重新检测'),
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-primary': 'true', disabled: !!busy || !from || !to,
              onClick: runPlan,
            }, busy === 'plan' ? '预演中…' : '预演下一步')),
          status ? h('div', { className: 'wrel-muted', style: { marginTop: 14 } },
            '检测到 ' + status.homes.filter((home) => home.hasStore).length + ' 个 DSH 数据目录；当前 home：' + (status.currentHome || '未知')) : null)
          : null,

        step === 2 && plan ? h('div', { className: 'wrel-card' },
          h('h2', null, '预演结果'),
          h('p', { className: 'wrel-hint' }, '勾选要迁移的工作区。取消勾选的不会被复制或登记。'),
          h('div', { className: 'wrel-summary' },
            h('span', null, '工作区 ', h('b', null, selectedTitles.length), ' / ' + plan.workspaces.length),
            h('span', null, '会话 ', h('b', null, selectedTitles.reduce((sum, title) => sum + ((plan.workspaces.find((w) => w.title === title) || {}).sessions || []).length, 0))),
            h('span', null, '目标根目录 ', h('span', { className: 'wrel-mono' }, plan.targetRoot))),
          h('table', { className: 'wrel-table' },
            h('thead', null, h('tr', null,
              h('th', null, ''),
              h('th', null, '工作区'),
              h('th', null, '源路径'),
              h('th', null, '目标路径'),
              h('th', null, '会话'),
              h('th', null, '状态'))),
            h('tbody', null, plan.workspaces.map((workspace) => {
              const checked = !excluded.includes(workspace.title);
              const conflicts = workspace.sessions.filter((s) => s.content === 'conflict-keep-target' || s.content === 'prefer-source-on-conflict').length;
              return h('tr', { key: workspace.title },
                h('td', null, h('input', {
                  type: 'checkbox', checked,
                  onChange: (event) => setExcluded((current) => event.target.checked
                    ? current.filter((title) => title !== workspace.title)
                    : [...current, workspace.title]),
                })),
                h('td', null, workspace.title),
                h('td', { className: 'wrel-mono' }, workspace.sourcePath),
                h('td', { className: 'wrel-mono' }, workspace.targetPath),
                h('td', null, String(workspace.sessions.length)),
                h('td', null,
                  workspace.targetDirExists ? h('span', { className: 'wrel-badge', 'data-tone': 'warn' }, '将复用副本') : h('span', { className: 'wrel-badge', 'data-tone': 'ok' }, '复制'),
                  conflicts ? h('span', { className: 'wrel-badge', 'data-tone': 'warn', style: { marginLeft: 6 } }, conflicts + ' 个内容冲突') : null));
            }))),
          h('label', { className: 'wrel-check' },
            h('input', { type: 'checkbox', checked: closedClients, onChange: (e) => setClosedClients(e.target.checked) }),
            h('span', null, '我已关闭其它 DSH 客户端（避免它们覆盖目标 home 的注册表）')),
          h('label', { className: 'wrel-check' },
            h('input', { type: 'checkbox', checked: confirmed, onChange: (e) => setConfirmed(e.target.checked) }),
            h('span', null, '我理解：会在目标 home 写入工作区登记、会话目录与备份')),
          h('div', { className: 'wrel-row' },
            h('button', { className: 'wrel-btn', type: 'button', onClick: () => { setStep(1); }, disabled: !!busy }, '上一步'),
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-primary': 'true',
              disabled: !!busy || !confirmed || !closedClients || selectedTitles.length === 0,
              onClick: runApply,
            }, busy === 'apply' ? '迁移中…' : '开始迁移')))
          : null,

        step === 3 ? h('div', { className: 'wrel-card' },
          h('h2', null, '执行结果'),
          result ? h('div', null,
            h('div', { className: verified ? (verified.problems === 0 ? 'wrel-ok' : 'wrel-error') : null || 'wrel-muted' },
              verified ? ('DSH 归属校验：' + verified.totalSessions + ' 个会话，问题 ' + verified.problems + ' 个' + (verified.problems === 0 ? ' ✓' : ' ✗')) : null),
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
              h('button', { className: 'wrel-btn', type: 'button', onClick: () => runVerify(to), disabled: !!busy }, busy === 'verify' ? '校验中…' : '重新校验'),
              h('button', { className: 'wrel-btn', type: 'button', onClick: () => { setStep(1); setPlan(null); setResult(null); } }, '再做一次')))
            : h('p', { className: 'wrel-muted' }, '尚未执行迁移。'),
          backups.length ? h('div', { style: { marginTop: 18 } },
            h('h2', null, '可回退的备份'),
            h('ul', { className: 'wrel-list' }, backups.map((backup) => h('li', { key: backup.id },
              h('span', { className: 'wrel-mono' }, backup.id + (backup.from ? '  ←  ' + backup.from : '')),
              h('button', {
                className: 'wrel-btn', type: 'button', 'data-danger': 'true',
                disabled: !!busy, onClick: () => runRollback(backup.id),
              }, busy === 'rollback' ? '回退中…' : '回退'))))) : null)
          : null,
      );
    }

    function SettingsSection(props) {
      const [state, setState] = useState(null);
      useEffect(() => { getStatus().then(setState).catch(() => setState(null)); }, []);
      return h('div', { className: 'wrel-wrap', style: { padding: 0, maxWidth: 'none' } },
        h('style', null, CSS),
        h('div', { className: 'wrel-card', style: { marginBottom: 0 } },
          h('h2', null, '工作区迁移'),
          h('p', { className: 'wrel-hint' },
            state ? ('检测到 ' + state.homes.filter((home) => home.hasStore).length + ' 个数据目录，当前 home：' + (state.currentHome || '未知') + '。')
              : '正在读取 DSH 数据目录…'),
          h('div', { className: 'wrel-row' },
            h('button', {
              className: 'wrel-btn', type: 'button', 'data-primary': 'true',
              onClick: () => { if (nav) nav.selectPanel('workspace-relocate'); else props?.close?.(); },
            }, '打开迁移页面'),
            state && state.backups && state.backups.length
              ? h('span', { className: 'wrel-badge' }, '有 ' + state.backups.length + ' 个可回退备份')
              : null)));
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
        { name: 'sidebar.panellist', id: 'workspace-relocate', order: 470, label: '迁移' },
        NavIcon,
      ));
      ctx.slots.inject('main', () => ctx.slots.register(
        { name: 'main', key: 'workspace-relocate', id: 'workspace-relocate-panel' },
        Page,
      ));
      ctx.slots.inject('settings.section', () => ctx.slots.register(
        { name: 'settings.section', id: 'workspace-relocate-settings', order: 240, title: '迁移' },
        SettingsSection,
      ));
    }

    return {
      name: 'dsh-workspace-relocate',
      inject: ['slots'],
      apply,
    };
  },
});
