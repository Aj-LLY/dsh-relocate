// 本插件的 API 契约：上游引擎只作为内部实现，对外只有这里的结构。
import { createRpc } from './rpc.js';
import { createMigrateAdapter } from './migrate.js';

let rpc = null;
let migrate = null;

export function upstreamRpc() {
  if (!rpc) rpc = createRpc();
  return rpc;
}

export function migrateAdapter() {
  if (!migrate) migrate = createMigrateAdapter(upstreamRpc());
  return migrate;
}
