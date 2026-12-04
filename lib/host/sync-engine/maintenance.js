// 自研同步引擎：冲突原件、设备回执、清理与只读统计。
import { existsSync, readdirSync, readFileSync, copyFileSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { readEventLines } from '../../engine.js';

export function listConflicts(home) {
  const dir = join(home, 'sync-conflicts');
  if (!existsSync(dir)) return [];
  const rows = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith('.json')) continue;
    const file = join(dir, entry.name);
    let meta = null;
    try { meta = JSON.parse(readFileSync(file + '.json', 'utf8')); } catch { meta = null; }
    let size = 0;
    try { size = statSync(file).size; } catch { size = 0; }
    rows.push({ id: entry.name, file, size, originalRel: meta && meta.originalRel, at: meta && meta.at, kind: meta && meta.kind });
  }
  return rows.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
}

// 冲突对比：把本机与远端版本解析成可读的消息列表。
function extractMessages(file) {
  let lines = [];
  try { lines = readEventLines(file); } catch { return []; }
  const messages = [];
  for (const line of lines) {
    let event = null;
    try { event = JSON.parse(line); } catch { continue; }
    const role = event && (event.role || (event.message && event.message.role));
    const content = event && (event.content || (event.message && event.message.content));
    if (!role || !content) continue;
    let text = '';
    if (typeof content === 'string') text = content;
    else if (Array.isArray(content)) text = content.filter((part) => part && part.type === 'text').map((part) => part.text).join('\n');
    if (text) messages.push({ role, text });
  }
  return messages;
}

export function conflictDetail(home, id) {
  const row = listConflicts(home).find((item) => item.id === id);
  if (!row) throw new Error('找不到该冲突原件');
  const localFile = row.originalRel ? join(home, 'sessions', row.originalRel) : null;
  return {
    id: row.id,
    originalRel: row.originalRel,
    at: row.at,
    kind: row.kind,
    remote: extractMessages(row.file),
    local: localFile && existsSync(localFile) ? extractMessages(localFile) : [],
  };
}

export function restoreConflict(home, id, log) {
  const rows = listConflicts(home);
  const row = rows.find((item) => item.id === id);
  if (!row) throw new Error('找不到该冲突原件');
  if (!row.originalRel) throw new Error('该冲突原件缺少定位信息（旧版本留下的），请手工处理：' + row.file);
  const target = join(home, 'sessions', row.originalRel);
  const backup = join(home, 'sync-conflicts', 'restored-' + Date.now(), row.originalRel);
  if (existsSync(target)) {
    mkdirSync(dirname(backup), { recursive: true });
    copyFileSync(target, backup);
  }
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(row.file, target);
  if (log) log('warn', '已还原冲突原件到 ' + target + '（原文件已备份到 ' + backup + '）');
  return { restored: row.originalRel, backup };
}

export function cleanup(home, days = 30) {
  const cutoff = Date.now() - Math.max(1, Number(days) || 30) * 24 * 60 * 60 * 1000;
  let conflicts = 0;
  let backups = 0;
  const conflictsDir = join(home, 'sync-conflicts');
  if (existsSync(conflictsDir)) {
    for (const entry of readdirSync(conflictsDir, { withFileTypes: true })) {
      if (!entry.isFile() && !entry.isDirectory()) continue;
      const full = join(conflictsDir, entry.name);
      let mtime = 0;
      try { mtime = statSync(full).mtimeMs; } catch { mtime = 0; }
      if (mtime && mtime < cutoff) { rmSync(full, { recursive: true, force: true }); conflicts += 1; }
    }
  }
  const backupsDir = join(home, 'sync');
  if (existsSync(backupsDir)) {
    for (const entry of readdirSync(backupsDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !entry.name.startsWith('backup-')) continue;
      const full = join(backupsDir, entry.name);
      let mtime = 0;
      try { mtime = statSync(full).mtimeMs; } catch { mtime = 0; }
      if (mtime && mtime < cutoff) { rmSync(full, { recursive: true, force: true }); backups += 1; }
    }
  }
  return { removedConflicts: conflicts, removedBackups: backups, days };
}

export function writeReceipt(workDir, deviceId, payload) {
  if (!deviceId) return null;
  const dir = join(workDir, 'devices');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, deviceId + '.json');
  writeFileSync(file, JSON.stringify({ deviceId, at: new Date().toISOString(), ...payload }, null, 2) + '\n', 'utf8');
  return file;
}

export function readReceipts(workDir) {
  const dir = join(workDir, 'devices');
  if (!existsSync(dir)) return [];
  const rows = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    try { rows.push(JSON.parse(readFileSync(join(dir, entry.name), 'utf8'))); } catch { /* ignore */ }
  }
  return rows.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
}

// 只读预览：本机快照与工作树基线相比的待同步量
export function pendingSummary(home, workDir) {
  const result = { sessions: { added: 0, changed: 0, removed: 0 }, registryChanged: false, attachments: { added: 0 } };
  const localSessions = join(home, 'sessions');
  const baseSessions = join(workDir, 'sessions');
  const walk = (root) => {
    const map = new Map();
    if (!existsSync(root)) return map;
    const visit = (current) => {
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const full = join(current, entry.name);
        if (entry.isDirectory()) visit(full);
        else map.set(full.slice(root.length + 1), statSync(full).size);
      }
    };
    visit(root);
    return map;
  };
  const local = walk(localSessions);
  const base = walk(baseSessions);
  for (const [rel, size] of local) {
    if (!base.has(rel)) result.sessions.added += 1;
    else if (base.get(rel) !== size) result.sessions.changed += 1;
  }
  for (const rel of base.keys()) if (!local.has(rel)) result.sessions.removed += 1;
  const registry = join(home, 'storages', 'workspace.json');
  const baseRegistry = join(workDir, 'storages', 'workspace.json');
  if (existsSync(registry)) {
    let a = '';
    let b = '';
    try { a = readFileSync(registry, 'utf8'); } catch { a = ''; }
    try { b = readFileSync(baseRegistry, 'utf8'); } catch { b = ''; }
    result.registryChanged = a !== b;
  }
  const attach = join(home, 'attachments');
  if (existsSync(attach)) {
    const remote = walk(join(workDir, 'attachments'));
    for (const rel of walk(attach).keys()) if (!remote.has(rel)) result.attachments.added += 1;
  }
  return result;
}


