// 自研同步引擎：冲突原件、设备回执、清理与只读统计。
import { existsSync, readdirSync, readFileSync, copyFileSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readEventLines, rewriteHeader, projectKey, readHeader } from '../../engine.js';

/** 列出冲突原件 */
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

/** 返回冲突两侧的行级对比 */
export function conflictDetail(home, id) {
  const row = listConflicts(home).find((item) => item.id === id);
  if (!row) throw new Error('找不到该冲突原件');
  const localFile = row.originalRel ? join(home, 'sessions', row.originalRel) : null;
  const toLines = (file) => {
    let lines = [];
    try { lines = readEventLines(file); } catch { return []; }
    return lines.slice(0, 2000).map((text, index) => ({ n: index + 1, text: text.length > 4000 ? text.slice(0, 4000) + '…' : text }));
  };
  return {
    id: row.id,
    originalRel: row.originalRel,
    at: row.at,
    kind: row.kind,
    remote: extractMessages(row.file),
    local: localFile && existsSync(localFile) ? extractMessages(localFile) : [],
    remoteLines: toLines(row.file),
    localLines: localFile && existsSync(localFile) ? toLines(localFile) : [],
  };
}

// 把冲突原件另建为一个新会话（改写 header 的 id 与标题，其余帧不动）。
/** 把冲突原件另建为一个会话 */
export function createConflictSession(home, id, options = {}) {
  const row = listConflicts(home).find((item) => item.id === id);
  if (!row) throw new Error('找不到该冲突原件');
  let cwdValue = options.cwd || null;
  if (!cwdValue) {
    try { cwdValue = readHeader(row.file).cwd || null; } catch { cwdValue = null; }
  }
  if (!cwdValue) throw new Error('冲突原件没有工作目录信息，无法另建会话');
  const newId = 'session-' + randomUUID();
  const destDir = join(home, 'sessions', projectKey(cwdValue), newId);
  mkdirSync(destDir, { recursive: true });
  const destFile = join(destDir, 'session.v4.jsonl.zstd');
  copyFileSync(row.file, destFile);
  const patched = rewriteHeader(destFile, (current) => ({
    ...current,
    id: newId,
    title: (current.title || '会话') + '（冲突副本）',
  }));
  return { newSessionId: newId, destFile, frames: patched.frames, cwd: cwdValue };
}
/** 用冲突原件覆盖本机会话 */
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

/** 清理过期冲突原件与同步前备份 */
export function cleanup(home, days = 30, protectedIds = []) {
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
      if (Array.isArray(protectedIds) && protectedIds.includes(entry.name)) continue;
      const full = join(backupsDir, entry.name);
      let mtime = 0;
      try { mtime = statSync(full).mtimeMs; } catch { mtime = 0; }
      if (mtime && mtime < cutoff) { rmSync(full, { recursive: true, force: true }); backups += 1; }
    }
  }
  return { removedConflicts: conflicts, removedBackups: backups, days };
}

/** 写入设备回执 */
export function writeReceipt(workDir, deviceId, payload) {
  if (!deviceId) return null;
  const dir = join(workDir, 'devices');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, deviceId + '.json');
  writeFileSync(file, JSON.stringify({ deviceId, at: new Date().toISOString(), ...payload }, null, 2) + '\n', 'utf8');
  return file;
}

/** 列出同步前备份 */
export function listBackups(home) {
  const dir = join(home, 'sync');
  if (!existsSync(dir)) return [];
  const rows = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith('backup-')) continue;
    const full = join(dir, entry.name);
    let files = 0;
    const walk = (current) => {
      for (const item of readdirSync(current, { withFileTypes: true })) {
        const child = join(current, item.name);
        if (item.isDirectory()) walk(child); else files += 1;
      }
    };
    try { walk(full); } catch { /* ignore */ }
    rows.push({ id: entry.name, at: entry.name.replace(/^backup-/, '').replace(/-/g, ':'), files });
  }
  return rows.sort((a, b) => String(b.id).localeCompare(String(a.id)));
}

/** 从备份还原本机数据 */
export function restoreBackup(home, id, log) {
  if (!/^backup-[A-Za-z0-9T:._-]+$/.test(String(id || ''))) throw new Error('备份名称不合法');
  const source = join(home, 'sync', id);
  if (!existsSync(source)) throw new Error('找不到该备份');
  const safety = join(home, 'sync', 'restore-' + Date.now());
  let restored = 0;
  const copyBack = (sub) => {
    const from = join(source, sub);
    if (!existsSync(from)) return;
    const to = join(home, sub);
    const walk = (dir, base) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        const rel = base ? base + '/' + entry.name : entry.name;
        if (entry.isDirectory()) { walk(full, rel); continue; }
        const target = join(to, rel);
        if (existsSync(target)) { mkdirSync(dirname(join(safety, sub, rel)), { recursive: true }); copyFileSync(target, join(safety, sub, rel)); }
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(full, target);
        restored += 1;
      }
    };
    walk(from, '');
  };
  copyBack('sessions');
  copyBack('storages');
  if (log) log('warn', '已从备份还原 ' + restored + ' 个文件（当前内容另存到 ' + safety + '）');
  return { restored, safety };
}

/** 读取设备回执（含过期标记） */
export function readReceipts(workDir, maxAgeDays = 30) {
  const dir = join(workDir, 'devices');
  if (!existsSync(dir)) return [];
  const rows = [];
  const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    try {
      const row = JSON.parse(readFileSync(join(dir, entry.name), 'utf8'));
      const at = Date.parse(row.at || '');
      row.expired = Number.isFinite(at) ? at < cutoff : true;
      rows.push(row);
    } catch { /* ignore */ }
  }
  return rows.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
}

/** 设置版本记录文件名 */
export const SETTINGS_VERSION_FILE = 'settings-version.json';

/** 读取设置版本记录 */
export function readSettingsVersion(workDir) {
  try { return JSON.parse(readFileSync(join(workDir, SETTINGS_VERSION_FILE), 'utf8')); }
  catch { return null; }
}

/** 写入设置版本记录 */
export function writeSettingsVersion(workDir, payload) {
  writeFileSync(join(workDir, SETTINGS_VERSION_FILE), JSON.stringify(payload, null, 2) + '\n', 'utf8');
}

/** 清除设置版本记录 */
export function clearSettingsVersion(workDir) {
  const file = join(workDir, SETTINGS_VERSION_FILE);
  if (existsSync(file)) rmSync(file, { force: true });
  return { cleared: true };
}

// 只读预览：本机快照与工作树基线相比的待同步量
/** 统计待同步内容 */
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


