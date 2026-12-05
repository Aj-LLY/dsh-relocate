// 首次连接：GitHub 默认私有仓库（gh CLI）与登录帮助。
import { gh } from './git.js';

function firstLine(text) {
  return String(text || '').split('\n').map((line) => line.trim()).filter(Boolean)[0] || '';
}

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

/** 检测 GitHub CLI 安装与登录状态 */
export function ghStatus(proxy) {
  const version = gh(['--version'], { proxy });
  if (version.code !== 0) {
    return { installed: false, authed: false, user: null, error: firstLine(version.err) || '未检测到 gh' };
  }
  const auth = gh(['auth', 'status', '--hostname', 'github.com'], { proxy });
  let user = null;
  if (auth.code === 0) {
    const api = gh(['api', 'user', '--jq', '.login'], { proxy });
    if (api.code === 0) user = String(api.out || '').trim() || null;
  }
  return {
    installed: true,
    authed: auth.code === 0,
    user,
    error: auth.code === 0 ? null : firstLine(auth.err),
  };
}

/** 返回登录帮助命令 */
export function onboardingHints() {
  return {
    github: [
      'gh auth login --hostname github.com --git-protocol https --web',
      'gh repo view <账号>/dsh-sync',
    ],
    other: [
      'git ls-remote https://gitee.com/用户名/dsh-sync.git',
      'ssh-keygen -t ed25519 -C "dsh-sync"',
    ],
    notes: [
      '默认仓库只用于 GitHub；其他托管站请填 HTTPS 或 SSH 地址',
      '首次同步会创建或复用 <账号>/dsh-sync 私有仓库',
      '每台电脑都要登录一次，同步时不会弹出登录窗口',
    ],
  };
}

// 创建或复用当前账号的 dsh-sync 私有仓库，返回可用的 remote 地址。
/** 创建或复用默认私有仓库 */
export function connectGitHub(proxy, log) {
  const status = ghStatus(proxy);
  if (!status.installed) {
    throw fail('unsupported', '未安装 GitHub CLI（gh），请安装后重试，或改用「使用其他仓库」填写地址');
  }
  if (!status.authed) {
    throw fail('invalid_request', '尚未登录 GitHub CLI，请先在终端运行：gh auth login --hostname github.com --git-protocol https --web');
  }
  if (!status.user) {
    throw fail('unsupported', '无法读取 GitHub 账号，请确认 gh 登录状态后重试');
  }
  const repo = status.user + '/dsh-sync';
  let created = false;
  let view = gh(['repo', 'view', repo, '--json', 'url'], { proxy });
  if (view.code !== 0) {
    const create = gh(['repo', 'create', 'dsh-sync', '--private'], { proxy });
    if (create.code !== 0) {
      throw fail('engine_error', '创建默认私有仓库失败：' + (firstLine(create.err) || '未知错误'));
    }
    created = true;
    view = gh(['repo', 'view', repo, '--json', 'url'], { proxy });
  }
  let url = '';
  try { url = JSON.parse(view.out).url; } catch { url = ''; }
  if (!url) url = 'https://github.com/' + repo;
  const remote = url.replace(/\.git$/i, '') + '.git';
  if (log) log('info', `默认仓库${created ? '已创建' : '已复用'}：${remote}`);
  return { remote, repo, created, user: status.user };
}
