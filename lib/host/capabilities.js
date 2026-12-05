// 合入能力的探测与安装：用于「独立安装的上游」让位判断，以及缺失能力的一键安装。
import { readFileSync, copyFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { systemProxyEnv } from './update.js';

/** 可安装能力清单 */
export const CAPABILITIES = [
  {
    id: 'workspace-migrate',
    package: 'dsh-workspace-migrate',
    title: '跨机搬家（一次性）',
    summary: '把工作区、对话与项目文件打包成 .dshmig，在另一台电脑导入；导入时用官方服务重建会话。适合换电脑/搬家。',
    entryHint: '设置 → 迁移到另一台电脑',
    panelKey: null,
    installSpec: 'dsh-workspace-migrate',
    needs: '离线可用',
  },
  {
    id: 'chatsync',
    package: '@dpskk2/dsh-chatsync',
    title: '跨机持续同步',
    summary: '把会话、附件、设置与项目文件同步到你自己的私有 Git 仓库，两台电脑双向同步并处理冲突。适合长期两台机器来回用。',
    entryHint: '侧栏 → 同步',
    panelKey: 'dsh-sync',
    installSpec: '@dpskk2/dsh-chatsync',
    needs: '需要 Git 与 GitHub CLI（或其它托管站的私有仓库）',
  },
];

function packageDir(packageName) {
  const profileDir = process.env.DSH_PROFILE_DIR;
  if (!profileDir) return null;
  return join(profileDir, 'node_modules', ...packageName.split('/'));
}

/** 读取某个包的已安装版本 */
export function installedVersionOf(packageName) {
  try {
    const dir = packageDir(packageName);
    if (!dir) return null;
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8').replace(/^\uFEFF/, ''));
    return pkg.version || '0.0.0';
  } catch { return null; }
}

/** 检测能力是否可用 */
export function detectCapabilities() {
  return CAPABILITIES.map((cap) => {
    const version = installedVersionOf(cap.package);
    return {
      id: cap.id,
      package: cap.package,
      title: cap.title,
      summary: cap.summary,
      entryHint: cap.entryHint,
      panelKey: cap.panelKey,
      needs: cap.needs,
      installSpec: cap.installSpec,
      installed: version !== null,
      version,
    };
  });
}

// 装完把包名写进 profile 的 dsh.profile.bundles（等价于插件管理器的"选中"步骤）。
/** 确保 bundle 已被选中 */
export function ensureBundleSelected(packageName) {
  const profileDir = process.env.DSH_PROFILE_DIR;
  if (!profileDir) return false;
  try {
    const file = join(profileDir, 'package.json');
    const json = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    json.dsh = json.dsh || {};
    json.dsh.profile = json.dsh.profile || {};
    const bundles = Array.isArray(json.dsh.profile.bundles) ? json.dsh.profile.bundles : [];
    if (bundles.includes(packageName)) return false;
    copyFileSync(file, file + '.bak-relocate');
    json.dsh.profile.bundles = [packageName, ...bundles];
    writeFileSync(file, JSON.stringify(json, null, 2) + '\n', 'utf8');
    return true;
  } catch { return false; }
}

/** 安装能力包 */
export function installCapability(id) {
  const cap = CAPABILITIES.find((entry) => entry.id === id);
  if (!cap) throw new Error('未知能力: ' + id);
  const profile = process.env.DSH_PROFILE || 'desktop';
  const result = { id, package: cap.package, installed: false, version: null, bundleSelected: false, restartRequired: true, output: '', error: null };
  try {
    const output = execFileSync('cmd', ['/c', 'dsh', 'plugin', '--profile', profile, 'add', cap.installSpec], {
      encoding: 'utf8', timeout: 300000, windowsHide: true, env: systemProxyEnv(),
    });
    result.output = String(output || '').split('\n').slice(-6).join('\n').trim();
  } catch (error) {
    result.error = ((error && error.message) || '安装失败').trim();
    result.output = ((error && error.stdout ? String(error.stdout) : '') + (error && error.stderr ? String(error.stderr) : '')).split('\n').slice(-8).join('\n').trim();
    return result;
  }
  result.version = installedVersionOf(cap.package);
  result.installed = result.version !== null;
  result.bundleSelected = ensureBundleSelected(cap.package);
  return result;
}
