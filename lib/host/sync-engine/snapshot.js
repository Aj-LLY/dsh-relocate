// 自研同步引擎：把本机数据快照写入工作树，以及把远端内容按规则应用回本机。
import { existsSync, mkdirSync, copyFileSync, cpSync, readdirSync, writeFileSync, readFileSync, chmodSync, rmSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { readEventLines, comparableLines, linePrefix, readHeader, sessionFileFor } from '../../engine.js';

const PROJECT_EXCLUDES = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', '.cache', 'dist', '.next']);

// 路径比较键：统一分隔符与大小写
function normalizePathKey(value) {
  return String(value || '').replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
}

// 登记表按路径去重：同一路径只保留一行，并合并会话 id
function dedupeRegistryByPath(json) {
  const global = (json && json.global) || {};
  const tables = (json && json.tables && json.tables.workspaces) || {};
  const ids = Array.isArray(global.workspaceIds) ? global.workspaceIds.slice() : [];
  const keepByPath = new Map();
  const nextIds = [];
  let removed = 0;
  for (const id of ids) {
    const row = tables[id];
    if (!row || !row.path) continue;
    const key = normalizePathKey(row.path);
    const existingId = keepByPath.get(key);
    if (!existingId) { keepByPath.set(key, id); nextIds.push(id); continue; }
    const keeper = tables[existingId];
    keeper.sessionIds = Array.from(new Set([...(keeper.sessionIds || []), ...(row.sessionIds || [])]));
    delete tables[id];
    removed += 1;
  }
  global.workspaceIds = nextIds;
  if (!tables[global.defaultWorkspaceId]) global.defaultWorkspaceId = nextIds[0] || null;
  json.global = global;
  if (json.tables) json.tables.workspaces = tables;
  return { json, removed };
}

function ensureDir(dir) { mkdirSync(dir, { recursive: true }); }

// Windows 上目标文件只读/被杀软或同步盘占用时会报 EPERM/EACCES/EBUSY。
// 先尝试去掉只读属性并重试一次；仍失败则返回 false，由调用方记为警告并跳过该文件。
function copyFileRobust(source, target) {
  ensureDir(dirname(target));
  try { copyFileSync(source, target); return { ok: true }; } catch (first) {
    try {
      if (existsSync(target)) {
        try { chmodSync(target, 0o666); } catch { /* ignore */ }
        try { rmSync(target, { force: true }); } catch { /* ignore */ }
      }
    } catch { /* ignore */ }
    try { copyFileSync(source, target); return { ok: true }; } catch (second) {
      return { ok: false, error: second, firstError: first };
    }
  }
}

function copyTreeFiltered(source, target, filter) {
  if (!existsSync(source)) return 0;
  cpSync(source, target, {
    recursive: true,
    filter: (src) => {
      const name = src.split(/[\\/]/).pop();
      return !PROJECT_EXCLUDES.has(name) && (filter ? filter(src) : true);
    },
  });
  return 1;
}

function countFiles(dir) {
  if (!existsSync(dir)) return 0;
  let total = 0;
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else total += 1;
    }
  };
  walk(dir);
  return total;
}

function readRegistry(home) {
  try { return JSON.parse(requireText(join(home, 'storages', 'workspace.json'))); }
  catch { return null; }
}

function requireText(file) {
  try { return readFileSync(file, 'utf8'); } catch { return ''; }
}

// 本机 -> 工作树
/** 把本机数据写入隔离工作树 */
// ============ 快照生成（本机 → 工作树） ============
export function snapshotToWorkTree({ home, config, workDir, log }) {
  const stats = { sessions: 0, attachments: 0, projects: 0, conflicts: 0, bytes: 0, warnings: [] };
  const sessionsDir = join(home, 'sessions');
  if (config.scope.sessions) {
    if (existsSync(sessionsDir)) {
      const target = join(workDir, 'sessions');
      ensureDir(target);
      const walk = (dir, base) => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name);
          const rel = base ? base + '/' + entry.name : entry.name;
          if (entry.isDirectory()) { walk(full, rel); continue; }
          let size = 0;
          try { size = statSync(full).size; } catch { size = 0; }
          if (size > 100 * 1024 * 1024) stats.warnings.push({ kind: 'large-session', file: rel, bytes: size });
          const dest = join(target, rel);
          ensureDir(dirname(dest));
          copyFileSync(full, dest);
          stats.bytes += size;
          stats.sessions += 1;
        }
      };
      walk(sessionsDir, '');
    }
    const registry = join(home, 'storages', 'workspace.json');
    if (existsSync(registry)) {
      const targetRegistry = join(workDir, 'storages', 'workspace.json');
      ensureDir(dirname(targetRegistry));
      const cleaned = dedupeRegistryByPath(JSON.parse(requireText(registry)));
      writeFileSync(targetRegistry, JSON.stringify(cleaned.json, null, 2) + '\n', 'utf8');
      if (cleaned.removed) stats.warnings.push({ kind: 'registry-deduped', removed: cleaned.removed });
    }
  }
  if (config.scope.attachments && existsSync(join(home, 'attachments'))) {
    const source = join(home, 'attachments');
    const target = join(workDir, 'attachments');
    ensureDir(target);
    const walk = (dir, base) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        const rel = base ? base + '/' + entry.name : entry.name;
        if (entry.isDirectory()) { walk(full, rel); continue; }
        let size = 0;
        try { size = statSync(full).size; } catch { size = 0; }
        if (size > 100 * 1024 * 1024) { stats.warnings.push({ kind: 'large-attachment', file: rel, bytes: size }); continue; }
        const dest = join(target, rel);
        const copied = copyFileRobust(full, dest);
        if (!copied.ok) { stats.warnings.push({ kind: 'copy-failed', scope: 'attachment', file: rel, error: String(copied.error && copied.error.message) }); continue; }
        stats.bytes += size;
        stats.attachments += 1;
      }
    };
    walk(source, '');
  }
  if (config.instructions) {
    if (existsSync(join(home, 'AGENTS.md'))) copyFileSync(join(home, 'AGENTS.md'), join(workDir, 'AGENTS.md'));
    const skillsDir = join(home, 'skills');
    if (existsSync(skillsDir)) {
      ensureDir(join(workDir, 'skills'));
      cpSync(skillsDir, join(workDir, 'skills'), { recursive: true });
    }
  }
  if (config.scope.settings) {
    // 设置投影：默认白名单 + 用户在 settingsPaths 里追加的相对路径
    const names = ['settings.json', 'profile-settings.json', ...(config.settingsPaths || [])];
    for (const name of names) {
      const source = join(home, name);
      if (!existsSync(source)) continue;
      const dest = join(workDir, 'settings', name.replace(/[\\/]+/g, '__'));
      ensureDir(dirname(dest));
      try {
        if (statSync(source).isDirectory()) cpSync(source, dest, { recursive: true });
        else copyFileSync(source, dest);
      } catch { /* 忽略单项失败 */ }
    }
  }
  if (config.scope.projects) {
    const registry = readRegistry(home);
    const rows = (registry && registry.tables && registry.tables.workspaces) || {};
    ensureDir(join(workDir, 'projects'));
    for (const [id, workspace] of Object.entries(rows)) {
      const localPath = (config.workspacePaths && config.workspacePaths[id]) || (workspace && workspace.path);
      if (!localPath || !existsSync(localPath)) continue;
      mergeProjectTree(localPath, join(workDir, 'projects', id), id, stats, log, config.projectConflictStrategy || 'keep-both');
      stats.projects += 1;
    }
  }
  return stats;
}

// 项目文件双向合并：本地缺 -> 补入；内容不同 -> 保留远端，本地写入冲突副本。
// ============ 项目文件合并 ============
function mergeProjectTree(localRoot, targetRoot, workspaceId, stats, log, strategy = 'keep-both') {
  const limit = 100 * 1024 * 1024;
  const visit = (dir, base) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (PROJECT_EXCLUDES.has(entry.name)) continue;
      const full = join(dir, entry.name);
      const rel = base ? base + '/' + entry.name : entry.name;
      if (entry.isDirectory()) { visit(full, rel); continue; }
      let size = 0;
      try { size = statSync(full).size; } catch { size = 0; }
      if (size > limit) { stats.warnings.push({ kind: 'large-file', file: rel, bytes: size }); continue; }
      const target = join(targetRoot, rel);
      if (!existsSync(target)) {
        ensureDir(dirname(target));
        copyFileSync(full, target);
        stats.bytes += size;
        continue;
      }
      let same = false;
      try { same = readFileSync(full).equals(readFileSync(target)); } catch { same = false; }
      if (same) continue;
      if (strategy === 'keep-remote') {
        stats.conflicts += 1;
        if (log) log('warn', `项目文件冲突，保留远端：${workspaceId}/${rel}`);
        continue;
      }
      if (strategy === 'keep-local') {
        const conflict = join(targetRoot, '.conflicts', rel + '.remote-' + Date.now());
        ensureDir(dirname(conflict));
        copyFileSync(target, conflict);
        copyFileSync(full, target);
        stats.conflicts += 1;
        if (log) log('warn', `项目文件冲突，保留本地（远端另存）：${workspaceId}/${rel}`);
        continue;
      }
      const conflict = join(targetRoot, '.conflicts', rel + '.' + Date.now());
      ensureDir(dirname(conflict));
      copyFileSync(full, conflict);
      stats.conflicts += 1;
      if (log) log('warn', `项目文件冲突已保留双方：${workspaceId}/${rel}`);
    }
  };
  ensureDir(targetRoot);
  visit(localRoot, '');
}

// 上传前的疑似密钥扫描（只提醒，不阻断）。
// ============ 上传前检查 ============
function scanSecrets(root, warnings) {
  const patterns = /(ghp_[A-Za-z0-9]{20,}|glpat-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{20,}|api[_-]?key\s*[:=]\s*["'][^"']{8,})/i;
  const maxBytes = 8 * 1024 * 1024;
  const visit = (dir) => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (PROJECT_EXCLUDES.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) { visit(full); continue; }
      let size = 0;
      try { size = statSync(full).size; } catch { continue; }
      if (size > maxBytes) continue;
      try {
        const text = readFileSync(full, 'utf8');
        if (patterns.test(text)) warnings.push({ kind: 'possible-secret', file: relative(root, full) });
      } catch { /* 二进制文件跳过 */ }
    }
  };
  visit(root);
}

// 远端 -> 本机（写前备份）
/** 把远端快照应用到本机（写前备份） */
// ============ 应用远端（工作树 → 本机） ============
export function applyToLocal({ home, config, workDir, backupDir, log }) {
  const stats = { sessions: 0, conflicts: 0, unreadable: 0, attachments: 0, projects: 0, workspaces: 0, bytes: 0, warnings: [] };
  ensureDir(backupDir);

  const remoteSessions = join(workDir, 'sessions');
  if (config.scope.sessions && existsSync(remoteSessions)) {
    const files = [];
    const walk = (current) => {
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const full = join(current, entry.name);
        if (entry.isDirectory()) walk(full);
        else files.push(full);
      }
    };
    walk(remoteSessions);
    for (const source of files) {
      const rel = relative(remoteSessions, source);
      // 目录必须与 header.cwd 推出的 projectKey 一致，否则复制后是 DSH 读不到的影子副本
      if (rel.split(/[\\/]/).pop() === 'session.v4.jsonl.zstd') {
        try {
          const header = readHeader(source);
          const sessionId = rel.split(/[\\/]/).slice(-2, -1)[0];
          const expectedRel = relative(join(home, 'sessions'), sessionFileFor(home, header.cwd, sessionId));
          if (normalizePathKey(expectedRel) !== normalizePathKey(rel)) {
            const historyDir = join(home, 'sync-conflicts', rel.replace(/[\\/]/g, '_') + '-location-' + Date.now());
            ensureDir(dirname(historyDir));
            copyFileSync(source, historyDir);
            writeFileSync(historyDir + '.json', JSON.stringify({ originalRel: rel, at: new Date().toISOString(), kind: 'noncanonical-location', cwd: header.cwd }, null, 2) + '\n', 'utf8');
            stats.warnings.push({ kind: 'noncanonical-location', file: rel });
            continue;
          }
        } catch { /* header 不可读时按原逻辑处理 */ }
      }
      const target = join(home, 'sessions', rel);
      const backup = join(backupDir, 'sessions', rel);
      ensureDir(dirname(target));
      // 非规范代际文件（session.v5.jsonl.zstd 等）：DSH 只认 session.v4.jsonl.zstd，
      // 直接复制会留下无法读取的杂文件，因此只作为历史版本另存。
      const fileName = rel.split(/[\\/]/).pop();
      const canonicalName = 'session.v4.jsonl.zstd';
      if (fileName !== canonicalName) {
        const localCanonical = join(home, 'sessions', rel.replace(/[\\/][^\\/]+$/, ''), canonicalName);
        const keepAsHistory = existsSync(localCanonical) || fileName !== 'session.jsonl';
        if (keepAsHistory) {
          const historyDir = join(home, 'sync-conflicts', rel.replace(/[\\/]/g, '_') + '-generation-' + Date.now());
          ensureDir(dirname(historyDir));
          copyFileSync(source, historyDir);
          writeFileSync(historyDir + '.json', JSON.stringify({ originalRel: rel, at: new Date().toISOString(), kind: 'noncanonical-generation' }, null, 2) + '\n', 'utf8');
          stats.warnings.push({ kind: 'noncanonical-generation', file: rel });
          continue;
        }
      }
      if (!existsSync(target)) {
        ensureDir(dirname(backup));
        const copied = copyFileRobust(source, target);
        if (!copied.ok) { stats.warnings.push({ kind: 'copy-failed', scope: 'apply-session', file: rel, error: String(copied.error && copied.error.message) }); continue; }
        stats.sessions += 1;
        continue;
      }
      // 代际与唯一性检查：同代际多文件视为歧义，跳过覆盖并保留双方
      const remoteGen = analyzeGenerations(dirname(source));
      const localGen = analyzeGenerations(dirname(target));
      if (remoteGen.ambiguous || (localGen.ambiguous && remoteGen.highest !== null && remoteGen.highest >= (localGen.highest ?? 0))) {
        const conflictDir = join(home, 'sync-conflicts', rel.replace(/[\\/]/g, '_') + '-ambiguous-' + Date.now());
        ensureDir(dirname(conflictDir));
        copyFileSync(source, conflictDir);
        writeFileSync(conflictDir + '.json', JSON.stringify({ originalRel: rel, at: new Date().toISOString(), kind: 'ambiguous-generation' }, null, 2) + '\n', 'utf8');
        stats.warnings.push({ kind: 'ambiguous-generation', file: rel });
        continue;
      }
      if (remoteGen.highest !== null && localGen.highest !== null && remoteGen.highest !== localGen.highest) {
        if (remoteGen.highest > localGen.highest) {
          ensureDir(dirname(backup));
          if (existsSync(target)) copyFileSync(target, backup);
          const copied = copyFileRobust(source, target);
          if (!copied.ok) { stats.warnings.push({ kind: 'copy-failed', scope: 'apply-session', file: rel, error: String(copied.error && copied.error.message) }); continue; }
          stats.sessions += 1;
        }
        stats.warnings.push({ kind: 'generation-jump', file: rel, from: localGen.highest, to: remoteGen.highest });
        continue;
      }
      const legacyIssues = legacyPackIssues(source);
      if (legacyIssues.length) stats.warnings.push({ kind: 'legacy-pack-span', file: rel, issues: legacyIssues });
      let equal = false;
      try { equal = readFileSync(source).equals(readFileSync(target)); } catch { equal = false; }
      if (equal) continue;
      const decision = compareSessionFiles(source, target);
      if (decision === 'remote-newer') {
        ensureDir(dirname(backup));
        copyFileSync(target, backup);
        const copiedNewer = copyFileRobust(source, target);
        if (!copiedNewer.ok) { stats.warnings.push({ kind: 'copy-failed', scope: 'apply-session', file: rel, error: String(copiedNewer.error && copiedNewer.error.message) }); continue; }
        stats.sessions += 1;
      } else if (decision === 'conflict' || decision === 'unreadable') {
        const base = join(home, 'sync-conflicts', rel.replace(/[\\/]/g, '_') + (decision === 'conflict' ? '-conflict-' : '-unreadable-') + Date.now());
        ensureDir(dirname(base));
        copyFileSync(source, base);
        writeFileSync(base + '.json', JSON.stringify({ originalRel: rel, at: new Date().toISOString(), kind: decision }, null, 2) + '\n', 'utf8');
        if (decision === 'conflict') { stats.conflicts += 1; log('warn', `会话冲突，远端版本已另存：${base}`); }
        else stats.unreadable += 1;
      }
    }
    // 工作区登记：按 id 并集合并
    const remoteRegistry = join(workDir, 'storages', 'workspace.json');
    if (existsSync(remoteRegistry)) {
      try {
        const local = JSON.parse(requireText(join(home, 'storages', 'workspace.json')) || 'null');
        const remote = JSON.parse(requireText(remoteRegistry) || 'null');
        if (local && remote) {
          const merged = mergeRegistry(local, remote, home);
          stats.workspaces = merged.mergedCount || 0;
          if (merged.changed) writeFileSync(join(home, 'storages', 'workspace.json'), JSON.stringify(merged.json, null, 2) + '\n', 'utf8');
        }
      } catch (error) {
        log('warn', '合并工作区登记失败：' + ((error && error.message) || error));
      }
    }
  }

  const remoteAttachments = join(workDir, 'attachments');
  if (config.scope.attachments && existsSync(remoteAttachments)) {
    const walkCopy = (current) => {
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const full = join(current, entry.name);
        if (entry.isDirectory()) { walkCopy(full); continue; }
        const target = join(home, 'attachments', relative(remoteAttachments, full));
        if (!existsSync(target)) { ensureDir(dirname(target)); const copied = copyFileRobust(full, target); if (copied.ok) stats.attachments += 1; else stats.warnings.push({ kind: 'copy-failed', scope: 'apply-attachment', file: relative(join(home, 'attachments'), full), error: String(copied.error && copied.error.message) }); }
      }
    };
    walkCopy(remoteAttachments);
  }

  if (config.scope.projects && existsSync(join(workDir, 'projects'))) {
    const registry = readRegistry(home);
    const rows = (registry && registry.tables && registry.tables.workspaces) || {};
    for (const [id, workspace] of Object.entries(rows)) {
      const source = join(workDir, 'projects', id);
      if (!existsSync(source)) continue;
      const target = (config.workspacePaths && config.workspacePaths[id]) || workspace.path;
      if (!target) continue;
      const key = String(target).toLowerCase();
      const homeKey = String(home).toLowerCase();
      if (key === homeKey || key.startsWith(homeKey + '\\') || homeKey.startsWith(key + '\\')) {
        stats.warnings = stats.warnings || [];
        stats.warnings.push({ kind: 'project-data-overlap', workspaceId: id, target });
        continue;
      }
      ensureDir(target);
      cpSync(source, target, {
        recursive: true,
        force: false,
        errorOnExist: false,
        filter: (src) => !PROJECT_EXCLUDES.has(src.split(/[\\/]/).pop()),
      });
      stats.projects += 1;
    }
  }
  return stats;
}

function generationOf(path) {
  const match = /session\.v(\d+)\.jsonl\.zstd$/i.exec(path);
  return match ? Number(match[1]) : 0;
}

// 会话目录内的日志代际：session.vN.jsonl.zstd 为第 N 代，session.jsonl 为第 0 代。
function analyzeGenerations(dir) {
  const files = [];
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const match = /^session(?:\.v(\d+))?\.jsonl(\.zstd)?$/i.exec(entry.name);
      if (!match) continue;
      files.push({ name: entry.name, gen: match[1] ? Number(match[1]) : 0, plain: !match[2] });
    }
  } catch { return { files: [], highest: null, ambiguous: false }; }
  if (!files.length) return { files, highest: null, ambiguous: false };
  const highest = files.reduce((max, file) => (file.gen > max ? file.gen : max), -1);
  const top = files.filter((file) => file.gen === highest);
  return { files, highest, ambiguous: top.length > 1 };
}

// 旧格式（v0/v1 打包）事件跨度检查：只做启发式提醒，不改写文件。
function legacyPackIssues(file) {
  if (!/\.jsonl$/i.test(file) || /\.zstd$/i.test(file)) return [];
  let lines = [];
  try { lines = readFileSync(file, 'utf8').split('\n').filter((line) => line.trim()); } catch { return []; }
  const issues = [];
  for (const line of lines) {
    try {
      const event = JSON.parse(line);
      const span = event && (event.span || event.pack || event.eventSpan);
      if (!span || typeof span !== 'object') continue;
      const from = Number(span.from ?? span.startIndex);
      const to = Number(span.to ?? span.endIndex);
      if (Number.isFinite(from) && Number.isFinite(to) && from > to) issues.push('span-order');
      if (Number.isFinite(from) && from < 0) issues.push('span-negative');
      if (Number.isFinite(to) && Number.isFinite(span.total) && to >= Number(span.total)) issues.push('span-overflow');
    } catch { /* 非 JSON 行跳过 */ }
  }
  return issues.slice(0, 5);
}

function readSessionLines(file) {
  if (/\.jsonl$/i.test(file) && !/\.zstd$/i.test(file)) {
    return readFileSync(file, 'utf8').split('\n').filter((line) => line.trim().length > 0);
  }
  return readEventLines(file);
}

// ============ 会话代际与比较 ============
function compareSessionFiles(remote, local) {
  // 代际优先：日志代际更高者视为更新
  const remoteGen = generationOf(remote);
  const localGen = generationOf(local);
  if (remoteGen !== localGen) return remoteGen > localGen ? 'remote-newer' : 'local-newer';
  try {
    const remoteLines = comparableLines(readSessionLines(remote));
    const localLines = comparableLines(readSessionLines(local));
    if (remoteLines.length === localLines.length && linePrefix(remoteLines, localLines)) return 'same';
    if (linePrefix(localLines, remoteLines)) return 'remote-newer';
    if (linePrefix(remoteLines, localLines)) return 'local-newer';
    return 'conflict';
  } catch {
    return 'unreadable';
  }
}

function mergeRegistry(local, remote, home) {
  let result = JSON.parse(JSON.stringify(local));
  result.global = result.global || {};
  result.tables = result.tables || {};
  result.tables.workspaces = result.tables.workspaces || {};
  const localIds = Array.isArray(result.global.workspaceIds) ? result.global.workspaceIds.map(String) : [];
  const remoteIds = (remote.global && Array.isArray(remote.global.workspaceIds)) ? remote.global.workspaceIds.map(String) : [];
  let changed = false;
  let mergedCount = 0;
  for (const id of remoteIds) {
    const remoteRow = remote.tables && remote.tables.workspaces ? remote.tables.workspaces[id] : null;
    if (!remoteRow) continue;
    const localRow = result.tables.workspaces[id];
    if (!localRow) {
      result.tables.workspaces[id] = remoteRow;
      localIds.push(id);
      mergedCount += 1;
      changed = true;
      continue;
    }
    const union = new Set([...(localRow.sessionIds || []).map(String), ...(remoteRow.sessionIds || []).map(String)]);
    if (union.size !== (localRow.sessionIds || []).length) {
      localRow.sessionIds = [...union];
      mergedCount += 1;
      changed = true;
    }
  }
  // 只保留磁盘上真实存在的会话，避免登记表引用被跳过的影子副本
  if (home) {
    for (const id of Object.keys(result.tables.workspaces)) {
      const row = result.tables.workspaces[id];
      if (!row || !row.path) continue;
      const before = (row.sessionIds || []).length;
      row.sessionIds = (row.sessionIds || []).filter((sid) => existsSync(sessionFileFor(home, row.path, String(sid))));
      if (row.sessionIds.length !== before) { changed = true; mergedCount += 1; }
    }
  }
  // 合并后按路径去重（远端可能带同一路径的多个 id）
  const deduped = dedupeRegistryByPath(result);
  result = deduped.json;
  if (deduped.removed) { changed = true; mergedCount += deduped.removed; }
  if (changed) result.global.workspaceIds = Array.isArray(result.global.workspaceIds) ? result.global.workspaceIds : localIds;
  return { json: result, changed, mergedCount };
}

export { countFiles };
