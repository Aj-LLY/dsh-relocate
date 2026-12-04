// 自研同步引擎：Git 命令封装（不依赖 shell，失败返回结构化结果）。
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function proxyEnv(proxy) {
  const env = { ...process.env };
  let value = String(proxy || '').trim();
  if (!value || /^auto$/i.test(value)) {
    value = '';
    try {
      const out = require_reg_proxy();
      if (out) value = out;
    } catch { value = ''; }
  }
  if (value) {
    const url = /^[a-z]+:\/\//i.test(value) ? value : 'http://' + value;
    env.HTTPS_PROXY = url;
    env.HTTP_PROXY = url;
    env.ALL_PROXY = url;
    env.NO_PROXY = 'localhost,127.0.0.1';
  }
  return env;
}

function require_reg_proxy() {
  const result = spawnSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], { encoding: 'utf8', windowsHide: true });
  const text = String(result.stdout || '');
  const enabled = /ProxyEnable\s+REG_DWORD\s+0x0*1/i.test(text);
  const match = /ProxyServer\s+REG_SZ\s+(\S+)/i.exec(text);
  return enabled && match ? match[1] : '';
}

export function gh(args, options = {}) {
  const result = spawnSync('gh', args, {
    encoding: 'utf8',
    timeout: options.timeout || 60000,
    windowsHide: true,
    env: { ...proxyEnv(options.proxy), GH_PROMPT_DISABLED: '1' },
  });
  return {
    code: typeof result.status === 'number' ? result.status : -1,
    out: String(result.stdout || ''),
    err: String(result.stderr || ''),
  };
}

export function git(args, options = {}) {
  const result = spawnSync('git', args, {
    cwd: options.cwd,
    encoding: 'utf8',
    timeout: options.timeout || 180000,
    windowsHide: true,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      GIT_ASKPASS: 'echo',
      ...(options.env || {}),
    },
  });
  return {
    code: typeof result.status === 'number' ? result.status : -1,
    out: String(result.stdout || ''),
    err: String(result.stderr || ''),
  };
}

export function ensureWorkTree(workDir, remote, branch, env) {
  mkdirSync(workDir, { recursive: true });
  if (!existsSync(join(workDir, '.git'))) {
    const init = git(['init', '-q'], { cwd: workDir });
    if (init.code !== 0) throw new Error('git init 失败：' + init.err);
    const add = git(['remote', 'add', 'origin', remote], { cwd: workDir, env });
    if (add.code !== 0) throw new Error('添加远端失败：' + add.err);
  } else {
    git(['remote', 'set-url', 'origin', remote], { cwd: workDir, env });
  }
  git(['checkout', '-q', '-B', branch], { cwd: workDir });
  return workDir;
}

export function fetchRemote(workDir, branch) {
  const result = git(['fetch', '--prune', 'origin', branch], { cwd: workDir });
  if (result.code === 0) return { ok: true, hasRemote: true };
  // 远端还没有这个分支（首次同步）
  if (/couldn't find remote ref|remote branch .* not found/i.test(result.err)) return { ok: true, hasRemote: false };
  return { ok: false, hasRemote: false, error: result.err.trim() };
}

export function checkoutRemote(workDir, branch) {
  const result = git(['checkout', '-q', '-B', 'sync-pull', 'FETCH_HEAD'], { cwd: workDir });
  if (result.code !== 0) throw new Error('checkout 远端分支失败：' + result.err);
  return 'sync-pull';
}

export function commitAll(workDir, message) {
  git(['add', '-A'], { cwd: workDir });
  const status = git(['status', '--porcelain'], { cwd: workDir });
  if (!status.out.trim()) return { committed: false };
  const commit = git(['-c', 'user.name=dsh-workspace-relocate', '-c', 'user.email=relocate@local', 'commit', '-q', '-m', message], { cwd: workDir });
  if (commit.code !== 0) throw new Error('git commit 失败：' + commit.err);
  return { committed: true };
}

export function pushBranch(workDir, branch) {
  const result = git(['push', '-q', 'origin', 'HEAD:' + branch], { cwd: workDir, timeout: 300000 });
  if (result.code !== 0) throw new Error('git push 失败：' + result.err);
  return true;
}

// 地址校验：拒绝明文 http、带凭据的地址与无法识别的格式。
export function validateRemote(remote) {
  const value = String(remote || '').trim();
  if (!value) return { ok: false, error: '未配置仓库地址' };
  if (/^http:\/\//i.test(value)) return { ok: false, error: '明文 http 地址不安全，请改用 https 或 SSH' };
  if (/^https?:\/\/[^/\s]*@/i.test(value)) return { ok: false, error: '地址里包含用户名或令牌，请移除凭据后重试' };
  if (/(ghp_[A-Za-z0-9]{20,}|glpat-[A-Za-z0-9-]{10,}|x-access-token:)/i.test(value)) return { ok: false, error: '地址里包含令牌，请移除后重试' };
  const known = /^(https|ssh|git|file):\/\//i.test(value)
    || /^[A-Za-z]:[\\/]/.test(value)
    || /^[\\/]/.test(value)
    || /^[\w.-]+@[\w.-]+[:/]/.test(value);
  if (!known) return { ok: false, error: '无法识别的仓库地址格式（支持 https、ssh、git@host:path 与本地路径）' };
  return { ok: true };
}

// 私有仓库校验（fail-closed）：
//   - 匿名可读 → 公开仓库，拒绝；
//   - 认证失败(401/403) → 私有，放行；
//   - 网络/证书/超时等其它错误 → 无法证明私有，拒绝；
//   - SSH / 本地路径 → 跳过（返回 checked:false）。
export function verifyPrivate(remote, proxy) {
  const url = String(remote || '');
  if (!/^https?:\/\//i.test(url)) return { ok: true, checked: false, reason: '非 HTTPS 地址，跳过匿名校验' };
  const anonymous = git(['ls-remote', '--heads', url], {
    timeout: 15000,
    env: { ...proxyEnv(proxy), GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: 'echo', GIT_CONFIG_NOSYSTEM: '1' },
  });
  if (anonymous.code === 0 && anonymous.out.trim()) {
    return { ok: false, checked: true, error: '仓库可匿名读取，疑似公开仓库，已停止上传' };
  }
  if (/authentication failed|could not read username|terminal prompts disabled|\b401\b|\b403\b|access denied|permission denied/i.test(anonymous.err)) {
    return { ok: true, checked: true };
  }
  const first = String(anonymous.err || '').split('\n').map((line) => line.trim()).filter(Boolean)[0] || '未知错误';
  return { ok: false, checked: true, error: '无法确认仓库私有状态，已停止上传：' + first };
}
