// 共享的小工具：日志、序列化、home 归一化、工具输出格式。
import { resolveCurrentHome } from '../engine.js';

export const toolOut = {
  schema: { type: 'string' },
  render: (_args, value) => [{ type: 'text', text: String(value) }],
};

export function stringify(value) {
  try { return JSON.stringify(value, null, 2); } catch { return String(value); }
}

export function makeLogger(ctx) {
  return (level, message) => {
    const line = `[dsh-workspace-relocate] ${message}`;
    try {
      const logger = ctx.logger;
      if (typeof logger === 'function') logger(level, line);
      else if (logger && typeof logger[level] === 'function') logger[level](line);
      else if (logger && typeof logger.info === 'function') logger.info(line);
    } catch {
      // 日志失败不影响功能
    }
  };
}

export function normalizeHome(value) {
  if (value && String(value).trim()) return String(value).trim();
  const resolved = resolveCurrentHome();
  if (resolved.home) return resolved.home;
  throw new Error('需要 home 参数（无法自动判定当前 home；候选：' + (resolved.candidates || []).join(' / ') + '）');
}
