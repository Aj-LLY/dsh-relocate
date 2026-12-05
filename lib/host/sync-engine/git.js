// 自研同步引擎：Git 命令封装。
// - 网络与长任务一律异步（避免阻塞宿主事件循环，导致 /status 等接口超时）；
// - 全部命令禁用交互式登录提示，并设置硬超时；
// - 退出阶段的同步使用同步版本（进程即将结束，无法 await）。
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BASE_ENV = {
  GIT_TERMINAL_PROMPT: '0',
  GIT_ASKPASS: 'echo',
  GCM_INTERACTIVE: 'never',
  SSH_ASKPASS: 'echo',
  GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o ConnectTimeout=10',
};

/** 构造带代理配置的环境变量 */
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

function envFor(options = {}) {
  return { ...BASE_ENV, ...(options.env || {}) };
}

// ---------- 异步执行（网络/长任务） ----------
/** 异步执行 git（带硬超时与禁交互） */
export function gitAsync(args, options = {}) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    let out = '';
    let err = '';
    let settled = false;
    const finish = (code, extra) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, out, err: err + (extra || '') });
    };
    let child;
    try {
      child = spawn('git', args, { cwd: options.cwd, env: envFor(options), windowsHide: true });
    } catch (error) {
      resolve({ code: -1, out: '', err: String(error) });
      return;
    }
    const timer = setTimeout(() => {
      try { child.kill('SIGTERM'); } catch { /* ignore */ }
      finish(-1, '\n[超时 ' + (options.timeout || 60000) + 'ms，已终止]');
    }, options.timeout || 60000);
    child.stdout.on('data', (chunk) => { out += String(chunk); });
    child.stderr.on('data', (chunk) => { err += String(chunk); });
    child.on('error', (error) => finish(-1, String(error)));
    child.on('close', (code) => finish(typeof code === 'number' ? code : -1));
  });
}

/** 初始化或更新隔离工作树 */
export async function ensureWorkTreeAsync(workDir, remote, branch, env) {
  mkdirSync(workDir, { recursive: true });
  if (!existsSync(join(workDir, '.git'))) {
    const init = await gitAsync(['init', '-q'], { cwd: workDir, timeout: 30000 });
    if (init.code !== 0) throw new Error('git init 失败：' + init.err);
    const add = await gitAsync(['remote', 'add', 'origin', remote], { cwd: workDir, env });
    if (add.code !== 0) throw new Error('添加远端失败：' + add.err);
  } else {
    await gitAsync(['remote', 'set-url', 'origin', remote], { cwd: workDir, env });
  }
  await gitAsync(['checkout', '-q', '-B', branch], { cwd: workDir, timeout: 30000 });
  return workDir;
}

/** 拉取远端分支 */
export async function fetchRemoteAsync(workDir, branch, env) {
  const result = await gitAsync(['fetch', '--prune', 'origin', branch], { cwd: workDir, env, timeout: 60000 });
  if (result.code === 0) return { ok: true, hasRemote: true };
  if (/couldn't find remote ref|remote branch .* not found/i.test(result.err)) return { ok: true, hasRemote: false };
  return { ok: false, hasRemote: false, error: result.err.trim() };
}

/** 检出远端分支 */
export async function checkoutRemoteAsync(workDir, branch) {
  const result = await gitAsync(['checkout', '-q', '-B', 'sync-pull', 'FETCH_HEAD'], { cwd: workDir, timeout: 60000 });
  if (result.code !== 0) throw new Error('checkout 远端分支失败：' + result.err);
  return 'sync-pull';
}

/** 提交全部变更 */
export async function commitAllAsync(workDir, message) {
  await gitAsync(['add', '-A'], { cwd: workDir, timeout: 120000 });
  const status = await gitAsync(['status', '--porcelain'], { cwd: workDir, timeout: 30000 });
  if (!status.out.trim()) return { committed: false };
  const commit = await gitAsync(['-c', 'user.name=dsh-workspace-relocate', '-c', 'user.email=relocate@local', 'commit', '-q', '-m', message], { cwd: workDir, timeout: 60000 });
  if (commit.code !== 0) throw new Error('git commit 失败：' + commit.err);
  return { committed: true };
}

/** 推送当前分支 */
export async function pushBranchAsync(workDir, branch, env) {
  const result = await gitAsync(['push', '-q', 'origin', 'HEAD:' + branch], { cwd: workDir, env, timeout: 120000 });
  if (result.code !== 0) throw new Error('git push 失败：' + result.err.trim().slice(0, 300));
  return true;
}

/** 私有仓库校验（fail-closed） */
export async function verifyPrivateAsync(remote, proxy) {
  const url = String(remote || '');
  if (!/^https?:\/\//i.test(url)) return { ok: true, checked: false, reason: '非 HTTPS 地址，跳过匿名校验' };
  const anonymous = await gitAsync(['ls-remote', '--heads', url], {
    timeout: 15000,
    env: { ...proxyEnv(proxy), GIT_CONFIG_NOSYSTEM: '1' },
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

// ---------- 同步执行（退出阶段专用） ----------
/** 同步执行 git（退出阶段专用） */
export function git(args, options = {}) {
  const result = spawnSync('git', args, {
    cwd: options.cwd,
    encoding: 'utf8',
    timeout: options.timeout || 60000,
    windowsHide: true,
    env: envFor(options),
  });
  return {
    code: typeof result.status === 'number' ? result.status : -1,
    out: String(result.stdout || ''),
    err: String(result.stderr || ''),
  };
}

/** 执行 GitHub CLI */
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

/** 同步提交全部变更（退出阶段） */
export function commitAllSync(workDir, message) {
  git(['add', '-A'], { cwd: workDir, timeout: 30000 });
  const status = git(['status', '--porcelain'], { cwd: workDir, timeout: 10000 });
  if (!status.out.trim()) return { committed: false };
  git(['-c', 'user.name=dsh-workspace-relocate', '-c', 'user.email=relocate@local', 'commit', '-q', '-m', message], { cwd: workDir, timeout: 30000 });
  return { committed: true };
}

/** 同步推送（退出阶段） */
export function pushBranchSync(workDir, branch) {
  const result = git(['push', '-q', 'origin', 'HEAD:' + branch], { cwd: workDir, timeout: 15000 });
  if (result.code !== 0) throw new Error('git push 失败：' + result.err.trim().slice(0, 200));
  return true;
}

// 地址校验：拒绝明文 http、带凭据的地址与无法识别的格式。
/** 校验仓库地址格式与凭据 */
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
