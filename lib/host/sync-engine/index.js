// 自研同步引擎入口：配置、状态、运行一次完整同步（拉取→合并→提交→推送）。
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { readConfig, writeConfig, readState, writeState, normalize } from './config.js';
import { ensureWorkTreeAsync, fetchRemoteAsync, checkoutRemoteAsync, commitAllAsync, pushBranchAsync, verifyPrivateAsync, commitAllSync, pushBranchSync, validateRemote, proxyEnv } from './git.js';
import { ghStatus, connectGitHub, onboardingHints } from './onboarding.js';
import { snapshotToWorkTree, applyToLocal } from './snapshot.js';
import { listConflicts, restoreConflict, conflictDetail, createConflictSession, cleanup, writeReceipt, readReceipts, pendingSummary, listBackups, restoreBackup, readSettingsVersion, writeSettingsVersion, clearSettingsVersion, SETTINGS_VERSION_FILE } from './maintenance.js';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';

/** 创建自研同步引擎 */
export function createSyncEngine({ home, log }) {
  const workDir = join(home, 'sync', 'work');

  const ensureDeviceId = () => {
    const state = readState(home);
    if (state.deviceId) return state.deviceId;
    const deviceId = randomUUID();
    writeState(home, { ...state, deviceId });
    return deviceId;
  };

  const status = () => {
    const config = readConfig(home);
    const state = readState(home);
    return {
      deviceId: state.deviceId || null,
      conflicts: listConflicts(home).length,
      receipts: existsSync(join(workDir, 'devices')) ? readReceipts(workDir) : [],
      backups: listBackups(home).length,
      mode: config.enabled ? 'auto' : 'manual',
      enabled: config.enabled,
      remote: config.remote,
      branch: config.branch,
      scope: config.scope,
      instructions: config.instructions,
      autoPullOnStart: config.autoPullOnStart,
      autoPushOnExit: config.autoPushOnExit,
      proxy: config.proxy,
      remoteMode: config.remoteMode,
      hints: onboardingHints(),
      workspacePaths: config.workspacePaths,
      lastRun: state.lastRun || null,
      progress: inFlight ? (state.progress || null) : null,
      workDir,
    };
  };

  const configure = (patch) => {
    const current = readConfig(home);
    const merged = normalize({
      ...current,
      ...(patch && typeof patch === 'object' ? patch : {}),
      scope: { ...current.scope, ...((patch && patch.scope) || {}) },
      workspacePaths: { ...current.workspacePaths, ...((patch && patch.workspacePaths) || {}) },
    });
    writeConfig(home, merged);
    return status();
  };

  let cancelRequested = false;
  let inFlight = false;
  let attachHook = null;
  const setProgress = (stage, extra = {}) => {
    const state = readState(home);
    const startedAt = stage === '校验仓库' || !state.progress || !state.progress.startedAt ? Date.now() : state.progress.startedAt;
    const bytes = Number(extra.bytes) || 0;
    const elapsed = Date.now() - startedAt;
    writeState(home, {
      ...state,
      progress: {
        stage,
        bytes,
        startedAt,
        elapsedMs: elapsed,
        speedBps: elapsed > 0 ? Math.round((bytes * 1000) / elapsed) : 0,
        at: new Date().toISOString(),
      },
    });
  };

  const run = async () => {
    if (inFlight) throw new Error('已有同步在进行中');
    inFlight = true;
    cancelRequested = false;
    try {
      return await runOnce();
    } catch (error) {
      try { const state = readState(home); writeState(home, { ...state, progress: null }); } catch { /* ignore */ }
      throw error;
    } finally {
      inFlight = false;
    }
  };

  const runOnce = async () => {
    const config = readConfig(home);
    const remoteCheck = validateRemote(config.remote);
    if (!remoteCheck.ok) {
      const error = new Error(remoteCheck.error);
      error.code = 'invalid_request';
      throw error;
    }
    const startedAt = Date.now();
    setProgress('校验仓库');
    const privateCheck = await verifyPrivateAsync(config.remote, config.proxy);
    if (!privateCheck.ok) {
      const error = new Error(privateCheck.error);
      error.code = 'conflict';
      throw error;
    }

    if (cancelRequested) throw new Error('同步已取消');
    setProgress('建立工作树');
    const netEnv = proxyEnv(config.proxy);
    await ensureWorkTreeAsync(workDir, config.remote, config.branch, netEnv);
    setProgress('拉取远端');
    const fetched = await fetchRemoteAsync(workDir, config.branch, netEnv);
    if (!fetched.ok) throw new Error('拉取远端失败：' + fetched.error);

    let pulled = { sessions: 0, conflicts: 0, unreadable: 0, attachments: 0, projects: 0, workspaces: 0 };
    if (fetched.hasRemote) {
      await checkoutRemoteAsync(workDir, config.branch);
      if (cancelRequested) throw new Error('同步已取消');
      const backupDir = join(home, 'sync', 'backup-' + new Date().toISOString().replace(/[:.]/g, '-'));
      pulled = applyToLocal({ home, config, workDir, backupDir, log });
    }

    if (cancelRequested) throw new Error('同步已取消');
    setProgress('生成本机快照');
    const snapshot = snapshotToWorkTree({ home, config, workDir, log });
    if (config.scope.settings) {
      const remoteVersion = readSettingsVersion(workDir);
      if (remoteVersion && Number(remoteVersion.schema) > 1) {
        snapshot.warnings = snapshot.warnings || [];
        snapshot.warnings.push({ kind: 'settings-version-newer', remote: remoteVersion });
      }
      writeSettingsVersion(workDir, { schema: 1, host: process.version, at: new Date().toISOString() });
    }
    if (cancelRequested) throw new Error('同步已取消');
    setProgress('提交并推送', { bytes: snapshot.bytes || 0 });
    const deviceId = ensureDeviceId();
    writeReceipt(workDir, deviceId, { pulled, snapshot, platform: process.platform });
    const committed = await commitAllAsync(workDir, 'sync ' + new Date().toISOString());
    if (committed.committed) await pushBranchAsync(workDir, config.branch, netEnv);

    const lastRun = {
      durationMs: Date.now() - startedAt,
      at: new Date().toISOString(),
      ms: Date.now() - startedAt,
      pulled,
      snapshot,
      pushed: committed.committed,
      remote: config.remote,
      branch: config.branch,
    };
    writeState(home, { lastRun });
    return lastRun;
  };

  // 退出阶段：进程即将结束，只用同步 git 提交并推送，且带硬超时
  const syncOnExit = () => {
    try {
      const config = readConfig(home);
      if (!config.enabled || !config.remote || !config.autoPushOnExit) return null;
      if (!existsSync(join(workDir, '.git'))) return null;
      const committed = commitAllSync(workDir, 'sync on exit ' + new Date().toISOString());
      if (committed.committed) pushBranchSync(workDir, config.branch);
      return committed;
    } catch (error) {
      if (log) log('warn', '退出同步失败：' + ((error && error.message) || error));
      return null;
    }
  };
  const preview = () => {
    const config = readConfig(home);
    return { pending: pendingSummary(home, workDir), remote: config.remote, branch: config.branch };
  };

  const doctor = () => {
    const config = readConfig(home);
    const state = readState(home);
    const gitProbe = spawnSync('git', ['--version'], { encoding: 'utf8', windowsHide: true });
    return {
      git: String(gitProbe.stdout || '').trim() || 'missing',
      node: process.version,
      workTreeInitialized: existsSync(join(workDir, '.git')),
      configFile: join(home, 'workspace-relocate-sync.json'),
      remote: config.remote || null,
      branch: config.branch,
      lastRun: state.lastRun || null,
      conflicts: listConflicts(home).length,
    };
  };

  const conflicts = () => ({ conflicts: listConflicts(home) });
  const conflict = (id) => conflictDetail(home, id);
  const createSession = (id) => {
    const result = createConflictSession(home, id);
    if (attachHook) { try { attachHook(result.cwd, result.newSessionId); } catch { /* ignore */ } }
    return result;
  };
  const setAttach = (fn) => { attachHook = fn; };
  const restore = (id) => restoreConflict(home, id, log);
  const clean = (days) => cleanup(home, days, (readState(home).protectedBackups || []));

  return {
    status, configure, run, preview, doctor, conflicts, conflict, createSession, setAttach, restore, clean, workDir,
    cancel: () => { cancelRequested = true; return { cancelling: true }; },
    isBusy: () => inFlight,
    syncOnExit,
    connectGitHub: () => {
      const result = connectGitHub(readConfig(home).proxy, log);
      configure({ remote: result.remote, remoteMode: 'auto-github' });
      return result;
    },
    onboarding: () => {
      const config = readConfig(home);
      return { gh: ghStatus(config.proxy), proxy: config.proxy, remoteMode: config.remoteMode, hints: onboardingHints() };
    },
    backups: () => ({ backups: listBackups(home) }),
    restoreBackup: (id) => restoreBackup(home, id, log),
    settingsVersion: () => ({ version: readSettingsVersion(workDir), file: SETTINGS_VERSION_FILE }),
    clearSettingsVersion: () => clearSettingsVersion(workDir),
  };
}
