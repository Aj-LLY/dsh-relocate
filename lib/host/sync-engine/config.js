// 自研同步引擎：配置读写与默认值。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const DEFAULT_CONFIG = {
  remote: '',
  branch: 'main',
  enabled: false,
  instructions: false,
  autoPullOnStart: true,
  autoPushOnExit: true,
  proxy: '',
  scope: { sessions: true, attachments: true, settings: false, projects: false },
  settingsPaths: [],
  projectConflictStrategy: 'keep-both',
  proxy: '',
  remoteMode: 'custom',
  workspacePaths: {},
};

export function configPath(home) {
  return join(home, 'workspace-relocate-sync.json');
}

export function statePath(home) {
  return join(home, 'workspace-relocate-sync.state.json');
}

export function readConfig(home) {
  try {
    const raw = JSON.parse(readFileSync(configPath(home), 'utf8').replace(/^\uFEFF/, ''));
    return normalize(raw);
  } catch {
    // 首次使用：从旧的 ChatSync 配置沿用远程地址与分支（只读，不写回）
    try {
      const legacy = JSON.parse(readFileSync(join(home, 'dsh-sync.json'), 'utf8').replace(/^\uFEFF/, ''));
      return normalize({ remote: legacy.remote, branch: legacy.branch, enabled: legacy.enabled === true });
    } catch { /* 无旧配置 */ }
    return { ...DEFAULT_CONFIG, scope: { ...DEFAULT_CONFIG.scope }, workspacePaths: {} };
  }
}

export function writeConfig(home, config) {
  const file = configPath(home);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(normalize(config), null, 2) + '\n', 'utf8');
  return normalize(config);
}

export function readState(home) {
  try { return JSON.parse(readFileSync(statePath(home), 'utf8').replace(/^\uFEFF/, '')); }
  catch { return { lastRun: null }; }
}

export function writeState(home, state) {
  writeFileSync(statePath(home), JSON.stringify(state, null, 2) + '\n', 'utf8');
  return state;
}

export function normalize(input) {
  const raw = input && typeof input === 'object' ? input : {};
  const scope = raw.scope && typeof raw.scope === 'object' ? raw.scope : {};
  const workspacePaths = raw.workspacePaths && typeof raw.workspacePaths === 'object' ? raw.workspacePaths : {};
  const settingsPaths = Array.isArray(raw.settingsPaths) ? raw.settingsPaths.map(String).filter(Boolean) : [];
  return {
    remote: typeof raw.remote === 'string' ? raw.remote.trim() : '',
    branch: typeof raw.branch === 'string' && raw.branch.trim() ? raw.branch.trim() : 'main',
    enabled: raw.enabled === true,
    instructions: raw.instructions === true,
    autoPullOnStart: raw.autoPullOnStart !== false,
    autoPushOnExit: raw.autoPushOnExit !== false,
    proxy: typeof raw.proxy === 'string' ? raw.proxy.trim() : '',
    scope: {
      sessions: scope.sessions !== false,
      attachments: scope.attachments !== false,
      settings: scope.settings === true,
      projects: scope.projects === true,
    },
    workspacePaths,
    settingsPaths,
    projectConflictStrategy: ['keep-both', 'keep-remote', 'keep-local'].includes(raw.projectConflictStrategy) ? raw.projectConflictStrategy : 'keep-both',
    proxy: typeof raw.proxy === 'string' ? raw.proxy.trim() : '',
    remoteMode: raw.remoteMode === 'auto-github' ? 'auto-github' : 'custom',
  };
}

export function homeExists(home) {
  return existsSync(join(home, 'storages', 'workspace.json'));
}
