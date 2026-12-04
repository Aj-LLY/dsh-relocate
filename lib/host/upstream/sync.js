// 持续同步的适配层：契约请求 → 本插件自研引擎（不再调用上游 chatsync）。
import { join } from 'node:path';
import { homedir } from 'node:os';
import { resolveCurrentHome } from '../../engine.js';
import { createSyncEngine } from '../sync-engine/index.js';

let engine = null;
let engineHome = null;

function getEngine() {
  const resolved = resolveCurrentHome();
  const home = resolved.home || join(homedir(), '.dsh');
  if (!engine || engineHome !== home) {
    engine = createSyncEngine({
      home,
      log: (level, message) => {
        try {
          if (level === 'warn' || level === 'error') console.warn('[sync-engine] ' + message);
          else console.log('[sync-engine] ' + message);
        } catch { /* ignore */ }
      },
    });
    engineHome = home;
  }
  return engine;
}

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

export function createSyncAdapter() {
  return {
    async status() {
      const state = getEngine().status();
      return {
        mode: state.mode,
        enabled: state.enabled,
        remote: state.remote,
        branch: state.branch,
        intervalSeconds: 0,
        workspaceSync: state.scope.projects,
        autoPullOnStart: state.enabled,
        autoPushOnExit: state.enabled,
        scope: state.scope,
        startup: null,
        gh: state.gh,
        hints: state.hints,
        proxy: state.proxy,
        remoteMode: state.remoteMode,
        deviceId: state.deviceId,
        conflicts: state.conflicts,
        receipts: state.receipts,
        backups: state.backups,
        lastResult: state.lastRun
          ? { ok: true, at: state.lastRun.at, message: '拉取 ' + state.lastRun.pulled.sessions + ' 个文件，冲突 ' + state.lastRun.pulled.conflicts }
          : null,
        lastRun: state.lastRun,
      };
    },

    async config(patch) {
      if (!patch || typeof patch !== 'object') throw fail('invalid_request', '缺少配置内容');
      const state = getEngine().configure(patch);
      return { config: state };
    },

    async run() {
      let result;
      try { result = getEngine().run(); }
      catch (error) {
        const code = error && error.code === 'invalid_request' ? 'invalid_request'
          : error && error.code === 'conflict' ? 'conflict' : 'engine_error';
        throw fail(code, (error && error.message) || String(error));
      }
      const pulled = result.pulled || {};
      return {
        started: true,
        message: '同步完成：拉取会话文件 ' + (pulled.sessions || 0) + '，冲突 ' + (pulled.conflicts || 0) + '，推送 ' + (result.pushed ? '已提交' : '无变更') + '（' + ((result.snapshot && result.snapshot.bytes) || 0) + ' 字节）',
        lastRun: result,
      };
    },

    async offline() {
      getEngine().configure({ enabled: false });
      return { offline: true };
    },

    async preview() { return getEngine().preview(); },
    async doctor() { return getEngine().doctor(); },
    async conflicts() { return getEngine().conflicts(); },
    async createConflictSession(id) {
      if (!id) throw fail('invalid_request', '缺少冲突原件 id');
      return getEngine().createSession(String(id));
    },
    setAttach(fn) { getEngine().setAttach(fn); },
    async conflict(id) {
      if (!id) throw fail('invalid_request', '缺少冲突原件 id');
      return getEngine().conflict(String(id));
    },
    async cancel() { return getEngine().cancel(); },
    async onboarding() { return getEngine().onboarding(); },
    async connectGitHub() {
      try { return getEngine().connectGitHub(); }
      catch (error) {
        const code = error && error.code ? error.code : 'engine_error';
        throw fail(code, (error && error.message) || String(error));
      }
    },
    isBusy() { try { return getEngine().isBusy(); } catch { return false; } },
    async backups() { return getEngine().backups(); },
    async restoreBackup(id) {
      if (!id) throw fail('invalid_request', '缺少备份 id');
      return getEngine().restoreBackup(String(id));
    },
    async settingsVersion() { return getEngine().settingsVersion(); },
    async clearSettingsVersion() { return getEngine().clearSettingsVersion(); },
    // 退出时同步调用（run 本身是同步实现）
    runSyncOnExit() {
      try {
        const state = getEngine().status();
        if (!state.enabled || !state.remote || state.autoPushOnExit === false) return;
        getEngine().run();
      } catch { /* 退出阶段不抛错 */ }
    },
    async restore(id) {
      if (!id) throw fail('invalid_request', '缺少冲突原件 id');
      return getEngine().restore(String(id));
    },
    async cleanup(days) { return getEngine().clean(days); },
  };
}
