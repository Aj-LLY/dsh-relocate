// 版本检查与一键更新：读取 GitHub 上的最新 tag，必要时执行 dsh plugin add 替换插件包。
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

/** GitHub 仓库标识 */
export const REPO = 'Aj-LLY/dsh-relocate';
/** GitHub 仓库地址 */
export const REPO_URL = 'https://github.com/' + REPO + '.git';

/** 读取已安装插件版本 */
export function installedVersion() {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
    return pkg.version || '0.0.0';
  } catch { return '0.0.0'; }
}

// 宿主进程不读系统代理；取出 WinINET 代理供 git 使用。
/** 读取 Windows 系统代理 */
export function systemProxyEnv() {
  const env = { ...process.env };
  try {
    const out = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'], { encoding: 'utf8', timeout: 4000, windowsHide: true });
    const enabled = /ProxyEnable\s+REG_DWORD\s+0x0*1/i.test(out);
    const match = /ProxyServer\s+REG_SZ\s+(\S+)/i.exec(out);
    if (enabled && match) {
      const server = match[1].trim();
      const value = /^[a-z]+:\/\//i.test(server) ? server : 'http://' + server;
      env.HTTPS_PROXY = value;
      env.HTTP_PROXY = value;
      env.ALL_PROXY = value;
      env.NO_PROXY = 'localhost,127.0.0.1';
    }
  } catch { /* 无代理时直连 */ }
  return env;
}

/** 解析版本号 */
export function parseVersion(text) {
  return String(text || '').replace(/^v/i, '').split(/[.-]/).slice(0, 3).map((part) => parseInt(part, 10) || 0);
}

/** 比较两个版本 */
export function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  }
  return 0;
}

/** 检查是否有新版本 */
export function checkUpdate() {
  const installed = installedVersion();
  const profile = process.env.DSH_PROFILE || 'desktop';
  const result = {
    installed,
    latest: null,
    hasUpdate: false,
    updateCommand: 'dsh plugin --profile ' + profile + ' add github:' + REPO,
    restartRequired: true,
    checkedAt: new Date().toISOString(),
    error: null,
  };
  try {
    const out = execFileSync('git', ['ls-remote', '--tags', '--refs', REPO_URL], {
      encoding: 'utf8', timeout: 12000, windowsHide: true, env: systemProxyEnv(),
    });
    const versions = out.split('\n')
      .map((line) => /refs\/tags\/v?(\d+\.\d+\.\d+)$/.exec(line.trim()))
      .filter(Boolean)
      .map((match) => match[1]);
    if (versions.length) {
      versions.sort((a, b) => compareVersions(a, b));
      result.latest = versions[versions.length - 1];
      result.hasUpdate = compareVersions(result.latest, installed) > 0;
    }
  } catch (error) {
    result.error = '无法读取远端版本（' + ((error && error.message) || error) + '）';
  }
  return result;
}

// 一键更新：执行 dsh plugin add 替换 profile 里的插件包（不卸载）。
/** 执行插件更新 */
export function runUpdate() {
  const profile = process.env.DSH_PROFILE || 'desktop';
  const command = 'dsh plugin --profile ' + profile + ' add github:' + REPO;
  const result = { updated: false, command, restartRequired: true, installed: installedVersion(), output: '', error: null };
  try {
    const output = execFileSync('cmd', ['/c', 'dsh', 'plugin', '--profile', profile, 'add', 'github:' + REPO], {
      encoding: 'utf8', timeout: 300000, windowsHide: true, env: systemProxyEnv(),
    });
    result.output = String(output || '').split('\n').slice(-6).join('\n').trim();
    result.installed = installedVersion();
    result.updated = true;
  } catch (error) {
    result.error = ((error && error.message) || '更新失败').trim();
    result.output = ((error && error.stdout ? String(error.stdout) : '') + (error && error.stderr ? String(error.stderr) : '')).split('\n').slice(-8).join('\n').trim();
  }
  return result;
}
