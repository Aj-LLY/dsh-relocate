// 自研同步引擎：Git 命令封装（不依赖 shell，失败返回结构化结果）。
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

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

export function ensureWorkTree(workDir, remote, branch) {
  mkdirSync(workDir, { recursive: true });
  if (!existsSync(join(workDir, '.git'))) {
    const init = git(['init', '-q'], { cwd: workDir });
    if (init.code !== 0) throw new Error('git init 失败：' + init.err);
    const add = git(['remote', 'add', 'origin', remote], { cwd: workDir });
    if (add.code !== 0) throw new Error('添加远端失败：' + add.err);
  } else {
    git(['remote', 'set-url', 'origin', remote], { cwd: workDir });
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

// 私有仓库校验：匿名读取必须失败（HTTPS 地址）。
export function verifyPrivate(remote) {
  if (!/^https?:\/\//i.test(remote)) return { ok: true, checked: false };
  const anonymous = git(['ls-remote', '--heads', remote], {
    timeout: 20000,
    env: { GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: 'echo', GIT_CONFIG_NOSYSTEM: '1' },
  });
  if (anonymous.code === 0 && anonymous.out.trim()) {
    return { ok: false, checked: true, error: '仓库可匿名读取，疑似公开仓库，已停止上传' };
  }
  return { ok: true, checked: true };
}
