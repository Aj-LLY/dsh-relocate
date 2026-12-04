// 持续同步的适配层：上游 chatsync 引擎只做内部实现，对外是插件契约。
const BASE = '/dsh-sync/api';

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

export function createSyncAdapter(rpc) {
  const get = (path) => rpc.dispatch('GET', BASE + path);
  const post = (path, body) => rpc.dispatch('POST', BASE + path, body);

  return {
    async status() {
      const configRaw = await get('/config');
      const config = (configRaw && configRaw.config) || {};
      let startup = null;
      try {
        const startupRaw = await get('/startup');
        if (startupRaw && startupRaw.startup) {
          startup = { phase: startupRaw.startup.phase || 'ready', message: startupRaw.startup.message || '' };
        }
      } catch { startup = null; }
      return {
        mode: config.mode || 'manual',
        enabled: config.enabled !== false,
        remote: config.remote || '',
        branch: config.branch || 'main',
        intervalSeconds: Number(config.intervalSeconds) || 300,
        workspaceSync: config.workspaceSync !== false,
        autoPullOnStart: config.autoPullOnStart !== false,
        autoPushOnExit: config.autoPushOnExit !== false,
        startup,
        lastResult: null,
      };
    },

    async config(patch) {
      if (!patch || typeof patch !== 'object') throw fail('invalid_request', '缺少配置内容');
      const raw = await post('/config', patch);
      return { config: (raw && raw.config) || {} };
    },

    async run() {
      const raw = await post('/run', {});
      return { started: true, message: (raw && raw.message) || '已开始同步。' };
    },

    async offline() {
      await post('/startup', { action: 'offline' });
      return { offline: true };
    },
  };
}
