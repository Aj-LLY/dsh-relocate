// 本插件的 API 契约：上游引擎只作为内部实现，对外只有这里的结构。
import { createRpc } from './rpc.js';
import { createMigrateAdapter } from './migrate.js';
import { createSyncAdapter } from './sync.js';

let rpc = null;
let migrate = null;
let sync = null;

/** 内部 RPC 单例 */
export function upstreamRpc() {
  if (!rpc) rpc = createRpc();
  return rpc;
}

/** 持续同步适配器单例 */
export function syncAdapter() {
  if (!sync) sync = createSyncAdapter();
  return sync;
}

/** 跨机搬家适配器单例 */
export function migrateAdapter() {
  if (!migrate) migrate = createMigrateAdapter(upstreamRpc());
  return migrate;
}
