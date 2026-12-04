// 自研同步引擎入口：配置、状态、运行一次完整同步（拉取→合并→提交→推送）。
import { join } from 'node:path';
import { readConfig, writeConfig, readState, writeState, normalize } from './config.js';
import { ensureWorkTree, fetchRemote, checkoutRemote, commitAll, pushBranch, verifyPrivate } from './git.js';
import { snapshotToWorkTree, applyToLocal } from './snapshot.js';

export function createSyncEngine({ home, log }) {
  const workDir = join(home, 'sync', 'work');

  const status = () => {
    const config = readConfig(home);
    const state = readState(home);
    return {
      mode: config.enabled ? 'auto' : 'manual',
      enabled: config.enabled,
      remote: config.remote,
      branch: config.branch,
      scope: config.scope,
      instructions: config.instructions,
      workspacePaths: config.workspacePaths,
      lastRun: state.lastRun || null,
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

  const run = () => {
    const config = readConfig(home);
    if (!config.remote) {
      const error = new Error('尚未配置同步仓库地址');
      error.code = 'invalid_request';
      throw error;
    }
    const startedAt = Date.now();
    const privateCheck = verifyPrivate(config.remote);
    if (!privateCheck.ok) {
      const error = new Error(privateCheck.error);
      error.code = 'conflict';
      throw error;
    }

    ensureWorkTree(workDir, config.remote, config.branch);
    const fetched = fetchRemote(workDir, config.branch);
    if (!fetched.ok) throw new Error('拉取远端失败：' + fetched.error);

    let pulled = { sessions: 0, conflicts: 0, unreadable: 0, attachments: 0, projects: 0, workspaces: 0 };
    if (fetched.hasRemote) {
      checkoutRemote(workDir, config.branch);
      const backupDir = join(home, 'sync', 'backup-' + new Date().toISOString().replace(/[:.]/g, '-'));
      pulled = applyToLocal({ home, config, workDir, backupDir, log });
    }

    const snapshot = snapshotToWorkTree({ home, config, workDir });
    const committed = commitAll(workDir, 'sync ' + new Date().toISOString());
    if (committed.committed) pushBranch(workDir, config.branch);

    const lastRun = {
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

  return { status, configure, run, workDir };
}
