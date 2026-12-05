// DSH 工作区/会话迁移引擎（纯 Node 实现，不依赖任何官方包）
//
// 核心事实（来自 @deepseek-ai/dsh-session-persistence-jsonl 源码）：
//   1. 会话归属判据：realpath(会话 header.cwd) === workspace.path
//   2. 会话文件位置：<home>/sessions/<projectKey(header.cwd)>/<session-id>/session.v4.jsonl.zstd
//      DSH 只按 header.cwd 推导的目录去找，不扫描其它目录。
//   3. 会话文件是多帧 zstd（每帧一批事件），header 单独占第一帧；改 cwd 只能替换第一帧。
//
// 因此"把工作区迁移到另一个 home 的新路径"必须同时做四件事：
//   复制工作区目录 → 复制/补齐会话 → 把会话目录搬到新 projectKey → 改写 header 的 cwd
// 最后改写目标 home 的 workspace.json。

import {
  existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync, copyFileSync,
  renameSync, rmSync, rmdirSync, statSync, cpSync, realpathSync,
} from 'node:fs';
import { join, dirname, basename, resolve, isAbsolute, relative } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { zstdDecompressSync, zstdCompressSync } from 'node:zlib';

/** 会话日志文件名常量 */
// ============ 常量 ============
export const SESSION_FILE = 'session.v4.jsonl.zstd';
/** 迁移备份目录名 */
export const BACKUP_DIR_NAME = 'workspace-relocate';
/** 默认目标根目录 */
export const DEFAULT_TARGET_ROOT = 'C:\\DSH-workspace';

// ---------------- DSH 编码规则（逐字复刻） ----------------
/** 把工作区路径编码为 DSH project-key 段 */
export function encodeSegment(raw) {
  if (raw.length === 0) throw new Error('cannot encode an empty path segment');
  if (raw === '.') return '~002E';
  if (raw === '..') return '~002E~002E';
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    const ch = String.fromCharCode(code);
    if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) out += ch;
    else out += '~' + code.toString(16).toUpperCase().padStart(4, '0');
  }
  return out;
}

/** 计算会话目录使用的 project-key */
export function projectKey(cwd) {
  if (!cwd) throw new Error('cannot encode an empty project path');
  let readable = '';
  let separatorRun = false;
  for (let i = 0; i < cwd.length; i++) {
    const code = cwd.charCodeAt(i);
    const ch = String.fromCharCode(code);
    if (ch === '/' || ch === '\\' || ch === ':') {
      if (!separatorRun) readable += '-';
      separatorRun = true;
    } else if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) {
      readable += ch;
      separatorRun = false;
    } else {
      readable += '~' + code.toString(16).toUpperCase().padStart(4, '0');
      separatorRun = false;
    }
  }
  return `--${(readable.replace(/^-+/, '') || 'root').slice(0, 251)}--`;
}

/** 计算会话目录路径 */
export function sessionDirFor(home, cwd, sessionId) {
  return join(home, 'sessions', projectKey(cwd), encodeSegment(sessionId));
}
/** 计算会话日志文件路径 */
export function sessionFileFor(home, cwd, sessionId) {
  return join(sessionDirFor(home, cwd, sessionId), SESSION_FILE);
}

// ---------------- 通用工具 ----------------
/** 路径规范化（统一大小写与分隔符） */
export function norm(p) {
  return String(p || '').replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
}
/** 生成可排序的时间戳字符串 */
export function timestamp() {
  const d = new Date();
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
/** 计算文件 SHA-256 */
export function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}
/** 递归遍历目录中的文件 */
export function walkFiles(root, out = []) {
  if (!existsSync(root)) return out;
  for (const e of readdirSync(root, { withFileTypes: true })) {
    const abs = join(root, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) walkFiles(abs, out);
    else if (e.isFile()) out.push(abs);
  }
  return out;
}
/** 生成目录清单（相对路径、大小、哈希） */
export function manifestOf(dir) {
  const map = new Map();
  for (const f of walkFiles(dir)) map.set(relative(dir, f), { size: statSync(f).size, hash: sha256(f) });
  return map;
}
/** 比较两份目录清单的差异 */
export function compareManifests(a, b) {
  const missing = [], extra = [], changed = [];
  for (const [k, v] of a) {
    const o = b.get(k);
    if (!o) missing.push(k);
    else if (o.hash !== v.hash || o.size !== v.size) changed.push(k);
  }
  for (const k of b.keys()) if (!a.has(k)) extra.push(k);
  return {
    ok: missing.length + extra.length + changed.length === 0,
    missing, extra, changed,
    sourceCount: a.size, copyCount: b.size,
    missingSample: missing.slice(0, 5), extraSample: extra.slice(0, 5), changedSample: changed.slice(0, 5),
  };
}

// ---------------- 会话文件 ----------------
function splitFrames(buf) {
  const frames = [];
  let off = 0;
  while (off < buf.length) {
    const len = frameLength(buf, off);
    frames.push(buf.subarray(off, off + len));
    off += len;
  }
  return frames;
}
function frameLength(buf, off) {
  if (buf.readUInt32LE(off) !== 0xfd2fb528) throw new Error('非 zstd 帧头，偏移 ' + off);
  let p = off + 4;
  const fhd = buf[p++];
  const fcsFlag = fhd >> 6;
  const single = (fhd >> 5) & 1;
  const checksum = (fhd >> 2) & 1;
  const dictFlag = fhd & 3;
  if (!single) p += 1;
  p += [0, 1, 2, 4][dictFlag];
  p += [single ? 1 : 0, 2, 4, 8][fcsFlag];
  for (;;) {
    if (p + 3 > buf.length) throw new Error('帧截断');
    const bh = buf[p] | (buf[p + 1] << 8) | (buf[p + 2] << 16);
    p += 3;
    const last = bh & 1;
    const type = (bh >> 1) & 3;
    const size = bh >>> 3;
    if (type === 1) p += 1;
    else if (type === 0 || type === 2) p += size;
    else throw new Error('保留块类型');
    if (last) break;
  }
  if (checksum) p += 4;
  return p - off;
}
/** 读取会话日志第一帧 header */
// ============ 会话日志读写 ============
export function readHeader(sessionFile) {
  const frames = splitFrames(readFileSync(sessionFile));
  if (!frames.length) throw new Error('空会话文件');
  return JSON.parse(zstdDecompressSync(frames[0]).toString('utf8').split('\n')[0]);
}
/** 读取会话日志的事件行 */
export function readEventLines(sessionFile) {
  const frames = splitFrames(readFileSync(sessionFile));
  const parts = frames.map((f) => zstdDecompressSync(f).toString('utf8'));
  const lines = parts.join('').split('\n');
  lines.shift();
  return lines.filter((l) => l.length > 0);
}
/** 提取用于比较的规范化行 */
export function comparableLines(lines) {
  const out = [];
  for (const raw of lines) {
    let ev = null;
    try { ev = JSON.parse(raw); } catch { out.push(raw); continue; }
    if (ev && ev.type === 'session/end-seed') continue;
    const mid = ev && ev.data && ev.data.message && ev.data.message.id;
    if (typeof mid === 'string' && mid.startsWith('interrupted-tool-result')) continue;
    out.push(raw);
  }
  return out;
}
/** 计算两行的公共前缀长度 */
export function linePrefix(short, long) {
  if (short.length > long.length) return false;
  for (let i = 0; i < short.length; i++) if (short[i] !== long[i]) return false;
  return true;
}
/** 只改写 header 的 cwd，其余帧字节保持不变 */
export function rewriteCwd(sessionFile, newCwd) {
  const original = readFileSync(sessionFile);
  const frames = splitFrames(original);
  const headText = zstdDecompressSync(frames[0]).toString('utf8');
  if ((headText.match(/\n/g) || []).length !== 1 || !headText.endsWith('\n')) throw new Error('第一帧不是独立 header 行，拒绝改写');
  const header = JSON.parse(headText.slice(0, -1));
  if (typeof header.cwd !== 'string') throw new Error('header 缺少 cwd');
  header.cwd = newCwd;
  const first = zstdCompressSync(Buffer.from(JSON.stringify(header) + '\n', 'utf8'));
  const out = Buffer.concat([first, ...frames.slice(1).map((f) => Buffer.from(f))]);
  const check = splitFrames(out);
  if (check.length !== frames.length) throw new Error('帧数不一致');
  for (let i = 1; i < frames.length; i++) {
    if (Buffer.compare(Buffer.from(frames[i]), Buffer.from(check[i])) !== 0) throw new Error('第 ' + i + ' 帧字节不一致');
  }
  if (JSON.parse(zstdDecompressSync(check[0]).toString('utf8').split('\n')[0]).cwd !== newCwd) throw new Error('回读 cwd 不符');
  const tmp = sessionFile + '.tmp-relocate';
  writeFileSync(tmp, out);
  renameSync(tmp, sessionFile);
  return { frames: frames.length, before: original.length, after: out.length };
}
// 通用 header 改写：只替换第一帧，其余帧字节保持不变（供「冲突另建会话」使用）。
/** 通用 header 改写（冲突另建会话使用） */
export function rewriteHeader(sessionFile, patch) {
  const original = readFileSync(sessionFile);
  const frames = splitFrames(original);
  const headText = zstdDecompressSync(frames[0]).toString('utf8');
  if ((headText.match(/\n/g) || []).length !== 1 || !headText.endsWith('\n')) throw new Error('第一帧不是独立 header 行，拒绝改写');
  const header = JSON.parse(headText.slice(0, -1));
  const next = patch({ ...header });
  const first = zstdCompressSync(Buffer.from(JSON.stringify(next) + '\n', 'utf8'));
  const out = Buffer.concat([first, ...frames.slice(1).map((f) => Buffer.from(f))]);
  const check = splitFrames(out);
  if (check.length !== frames.length) throw new Error('帧数不一致');
  for (let i = 1; i < frames.length; i += 1) {
    if (Buffer.compare(Buffer.from(frames[i]), Buffer.from(check[i])) !== 0) throw new Error('第 ' + i + ' 帧字节不一致');
  }
  const tmp = sessionFile + '.tmp-conflict';
  writeFileSync(tmp, out);
  renameSync(tmp, sessionFile);
  return { frames: frames.length, header: next };
}

/** 按会话 id 查找日志文件 */
export function findSessionFile(home, sessionId) {
  const root = join(home, 'sessions');
  if (!existsSync(root)) return null;
  for (const g of readdirSync(root, { withFileTypes: true })) {
    if (!g.isDirectory()) continue;
    const f = join(root, g.name, sessionId, SESSION_FILE);
    if (existsSync(f)) return f;
  }
  return null;
}

// ---------------- home 与注册表 ----------------
/** 枚举候选 DSH 数据目录 */
// ============ home 发现 ============
export function candidateHomes() {
  const out = [];
  const push = (p, label) => {
    if (!p) return;
    const v = resolve(p);
    if (out.some((x) => norm(x.path) === norm(v))) return;
    out.push({ path: v, label });
  };
  push(process.env.DSH_HOME, 'current (DSH_HOME)');
  push(join(homedir(), '.dsh'), 'official default');
  push(join(homedir(), '.dsh-community'), 'desktop community');
  return out;
}
/** 读取工作区登记表 */
export function readStore(home) {
  const f = join(home, 'storages', 'workspace.json');
  if (!existsSync(f)) return null;
  const raw = readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
  return { file: f, json: JSON.parse(raw) };
}
/** 列出已登记的工作区 */
export function listWorkspaces(home) {
  const store = readStore(home);
  if (!store) return null;
  const rows = [];
  for (const id of store.json.global.workspaceIds || []) {
    const w = store.json.tables.workspaces[id];
    if (!w) continue;
    rows.push({ id, title: w.title, path: w.path, sessionIds: (w.sessionIds || []).slice(), createdAt: w.createdAt || null, updatedAt: w.updatedAt || null });
  }
  return { store, rows };
}
function realOf(p) {
  return realpathSync.native ? realpathSync.native(p) : realpathSync(p);
}

// ---------------- 校验（等价 DSH 规则） ----------------
/** 按 DSH 归属规则校验 home */
// ============ 归属与校验 ============
export function verifyHome(home, limitSamples = 3) {
  const listed = listWorkspaces(home);
  if (!listed) return { home, ok: false, error: '找不到 ' + join(home, 'storages', 'workspace.json') };
  const workspaces = [];
  let problems = 0, total = 0;
  for (const w of listed.rows) {
    const row = { title: w.title, path: w.path, registered: w.sessionIds.length, ok: 0, cwdMismatch: 0, locatorMiss: 0, missingFile: 0, samples: [] };
    for (const sid of w.sessionIds) {
      total++;
      const any = findSessionFile(home, sid);
      if (!any) { row.missingFile++; problems++; continue; }
      let header;
      try { header = readHeader(any); } catch { row.missingFile++; problems++; continue; }
      let real = null;
      try { real = realOf(header.cwd); } catch { real = null; }
      const cwdOk = real !== null && norm(real) === norm(w.path);
      const located = existsSync(sessionFileFor(home, header.cwd, sid));
      if (cwdOk && located) { row.ok++; continue; }
      if (!cwdOk) {
        row.cwdMismatch++;
        if (row.samples.length < limitSamples) row.samples.push({ sessionId: sid, kind: 'cwd', realpath: real, expected: w.path });
      } else {
        row.locatorMiss++;
        if (row.samples.length < limitSamples) row.samples.push({ sessionId: sid, kind: 'dir', foundAt: any, dshLooksAt: sessionFileFor(home, header.cwd, sid) });
      }
      problems++;
    }
    workspaces.push(row);
  }
  return { home, ok: problems === 0, totalSessions: total, problems, workspaces };
}

// ---------------- 规划 ----------------
/** 预演本机迁移计划（不写盘） */
// ============ 迁移计划与执行 ============
export function planRelocate({ from, to, targetRoot = DEFAULT_TARGET_ROOT, titles, sessionIds } = {}) {
  if (!from || !to) throw new Error('需要 from 与 to 两个 home');
  if (norm(from) === norm(to)) throw new Error('from 与 to 不能相同');
  if (!isAbsolute(targetRoot)) throw new Error('targetRoot 必须是绝对路径');
  const src = listWorkspaces(from);
  const dst = listWorkspaces(to);
  if (!src) throw new Error('源 home 没有工作区注册表: ' + from);
  const dstByPath = new Map((dst ? dst.rows : []).map((w) => [norm(w.path), w]));
  const requested = titles && titles.length ? src.rows.filter((w) => titles.some((t) => norm(t) === norm(w.title))) : src.rows;

  // 以源 home 为准：目录不存在的登记行跳过；同名工作区只保留一个（存在优先、会话文件多优先）
  const skippedMissing = [];
  const duplicates = [];
  const keepByTitle = new Map();
  for (const row of requested) {
    const key = norm(row.title);
    const current = keepByTitle.get(key);
    if (!current) { keepByTitle.set(key, row); continue; }
    // 同名工作区：优先保留「最早创建」的那个（迁移产生的路径通常更晚）
    const currentTime = Date.parse(current.createdAt || '') || Number.MAX_SAFE_INTEGER;
    const nextTime = Date.parse(row.createdAt || '') || Number.MAX_SAFE_INTEGER;
    if (nextTime < currentTime) {
      duplicates.push({ title: current.title, kept: row.path, dropped: current.path });
      keepByTitle.set(key, row);
    } else {
      duplicates.push({ title: row.title, kept: current.path, dropped: row.path });
    }
  }
  const picked = [...keepByTitle.values()];

  const usedTargets = new Set();
  const workspaces = picked.map((w) => {
    let destDir = join(targetRoot, basename(w.path));
    let suffix = 1;
    while (usedTargets.has(norm(destDir))) { destDir = join(targetRoot, basename(w.path) + '-' + suffix); suffix += 1; }
    usedTargets.add(norm(destDir));
    const sessions = [];
    for (const sid of w.sessionIds) {
      if (Array.isArray(sessionIds) && sessionIds.length > 0 && !sessionIds.includes(sid)) continue;
      const srcFile = findSessionFile(from, sid);
      if (!srcFile) { sessions.push({ sessionId: sid, action: 'missing-in-source' }); continue; }
      let srcHeader = null;
      try { srcHeader = readHeader(srcFile); } catch (e) { sessions.push({ sessionId: sid, action: 'header-error', error: e.message }); continue; }
      const dstFile = findSessionFile(to, sid);
      let content = 'copy-source';
      if (dstFile) {
        try {
          const so = comparableLines(readEventLines(srcFile));
          const dO = comparableLines(readEventLines(dstFile));
          if (dO.length > so.length && linePrefix(so, dO)) content = 'keep-target-newer';
          else if (so.length > dO.length && linePrefix(dO, so)) content = 'copy-source-newer';
          else if (so.length === dO.length && linePrefix(dO, so)) content = 'same-events';
          else content = so.length > 400 ? 'prefer-source-on-conflict' : 'conflict-keep-target';
        } catch (e) { content = 'compare-error:' + e.message; }
      }
      let sizeBytes = 0;
      let updatedAt = null;
      try {
        const stat = statSync(srcFile);
        sizeBytes = stat.size;
        updatedAt = new Date(stat.mtimeMs).toISOString();
      } catch { /* ignore */ }
      sessions.push({
        sessionId: sid,
        oldCwd: srcHeader && srcHeader.cwd,
        newCwd: destDir,
        moveDir: !srcHeader || norm(srcHeader.cwd) !== norm(destDir),
        content,
        targetFileExists: Boolean(dstFile),
        sizeBytes,
        updatedAt,
      });
    }
    return {
      key: w.id,
      title: w.title,
      sourceWorkspaceId: w.id,
      sourcePath: w.path,
      sourceMissing: !existsSync(w.path),
      targetPath: destDir,
      targetDirExists: existsSync(destDir),
      alreadyRegistered: dstByPath.has(norm(destDir)),
      sessions,
    };
  });

  const counts = { workspaces: workspaces.length, sessions: 0, moveDir: 0, copiedFromSource: 0, preferred: 0, conflicts: 0, missing: 0 };
  for (const w of workspaces) {
    for (const s of w.sessions) {
      if (s.action === 'missing-in-source') { counts.missing++; continue; }
      countClean(counts, s);
    }
  }
  return { dryRun: true, from, to, targetRoot, workspaceCount: workspaces.length, counts, workspaces, skippedMissing, duplicates };
}

function countClean(counts, s) {
  counts.sessions++;
  if (s.moveDir) counts.moveDir++;
  if (s.content === 'copy-source' || s.content === 'copy-source-newer') counts.copiedFromSource++;
  if (s.content === 'prefer-source-on-conflict') counts.preferred++;
  if (s.content === 'conflict-keep-target') counts.conflicts++;
}

// ---------------- 执行 ----------------
/** 执行本机迁移 */
export function applyRelocate({ from, to, targetRoot = DEFAULT_TARGET_ROOT, titles, sessionIds, confirm, reuseCopies = true } = {}) {
  if (confirm !== true) throw new Error('需要 confirm: true 才会写入');
  const plan = planRelocate({ from, to, targetRoot, titles, sessionIds });
  const stamp = timestamp();
  const backupDir = join(to, BACKUP_DIR_NAME, stamp);
  mkdirSync(join(backupDir, 'sessions'), { recursive: true });
  const registryFile = join(to, 'storages', 'workspace.json');
  // 目标 home 必须已由 DSH 初始化：缺失登记表时 DSH 会在启动阶段尝试 workspace/create，
  // 而该网关服务在启动早期可能不可用（gateway/service-unavailable）。此时拒绝迁移。
  if (!existsSync(registryFile)) {
    throw new Error('目标 home 尚未初始化（缺少 storages/workspace.json）：请先启动一次目标端 DSH，确认工作区列表可打开后再迁移');
  }
  const dstStore = readStore(to);
  if (!dstStore || !dstStore.json || typeof dstStore.json !== 'object') throw new Error('目标 home 的工作区登记表无法解析');
  const dstGlobal = dstStore.json.global || (dstStore.json.global = {});
  if (!Array.isArray(dstGlobal.workspaceIds)) dstGlobal.workspaceIds = [];
  if (!Array.isArray(dstGlobal.archivedSessionIds)) dstGlobal.archivedSessionIds = [];
  if (!Array.isArray(dstGlobal.pinnedSessionIds)) dstGlobal.pinnedSessionIds = [];
  if (dstGlobal.initialized === undefined) dstGlobal.initialized = true;
  copyFileSync(registryFile, join(backupDir, 'workspace.json.bak'));

  const meta = { version: 1, stamp, from, to, targetRoot, createdAt: new Date().toISOString(), workspaces: [], moves: [], newSessions: [], backedUpSessions: [] };
  const result = { stamp, backupDir, workspaces: [], errors: [], sessions: { copied: 0, kept: 0, moved: 0, rewritten: 0, conflicts: 0, failed: 0 }, restartRequired: true, problems: 0 };

  // 源登记表的完整行（克隆新建行时保留扩展字段）
  const srcRows = (() => {
    const listed = listWorkspaces(from);
    if (!listed) return [];
    return listed.rows.map((row) => {
      const raw = listed.store.json.tables.workspaces[row.id] || {};
      return { id: row.id, json: raw };
    });
  })();
  const store = dstStore;

  for (const w of plan.workspaces) {
    const src = w.sourcePath, dest = w.targetPath;
    const sourceMissing = !existsSync(src);
    if (sourceMissing) {
      // 源项目目录已不存在，但会话仍在源 home：只迁移会话，不复制目录
      result.errors.push({ title: w.title, sessionId: null, error: '源目录不存在，已跳过项目文件复制（仅迁移会话）' });
    }
    let copyAction = sourceMissing ? 'missing-source-dir' : 'pending';
    if (!sourceMissing) {
    if (existsSync(dest)) {
      if (!reuseCopies) throw new Error('目标目录已存在: ' + dest);
      const cmp = compareManifests(manifestOf(src), manifestOf(dest));
      if (!cmp.ok) throw new Error(`目标目录已存在但内容不一致: ${dest}（缺失 ${cmp.missing.length} / 多出 ${cmp.extra.length} / 不符 ${cmp.changed.length}）`);
      copyAction = 'reused-identical';
    } else {
      cpSync(src, dest, { recursive: true, preserveTimestamps: true, errorOnExist: false, force: true });
      const cmp = compareManifests(manifestOf(src), manifestOf(dest));
      if (!cmp.ok) throw new Error(`复制校验失败: ${dest}（缺失 ${cmp.missing.length} / 多出 ${cmp.extra.length} / 不符 ${cmp.changed.length}）`);
      copyAction = 'copied';
    }
    }
    if (sourceMissing) mkdirSync(dest, { recursive: true });
    const newCwd = realOf(dest);
    meta.workspaces.push({ title: w.title, source: src, target: dest, newCwd, copyAction });

    for (const s of w.sessions) {
      if (s.action === 'missing-in-source') { result.sessions.failed++; continue; }
      try {
        let targetFile = findSessionFile(to, s.sessionId);
        const sourceFile = findSessionFile(from, s.sessionId);
        if (!sourceFile) throw new Error('源会话文件不存在');

        if (!targetFile) {
          // 先按源 header 的 projectKey 落到目标 home，再统一搬/改
          const srcHeader = readHeader(sourceFile);
          const stagingDir = sessionDirFor(to, srcHeader.cwd, s.sessionId);
          mkdirSync(stagingDir, { recursive: true });
          targetFile = join(stagingDir, SESSION_FILE);
          copyFileSync(sourceFile, targetFile);
          meta.newSessions.push({ sessionId: s.sessionId, dir: stagingDir });
          result.sessions.copied++;
        } else if (s.content === 'copy-source-newer' || s.content === 'prefer-source-on-conflict') {
          copyFileSync(targetFile, join(backupDir, 'sessions', s.sessionId + '.zstd'));
          meta.backedUpSessions.push(s.sessionId);
          copyFileSync(sourceFile, targetFile);
          result.sessions.copied++;
        } else {
          result.sessions.kept++;
        }
        if (s.content === 'prefer-source-on-conflict') result.sessions.conflicts++;

        const currentDir = dirname(targetFile);
        const destDir = sessionDirFor(to, newCwd, s.sessionId);
        if (norm(currentDir) !== norm(destDir)) {
          if (existsSync(destDir)) {
            const a = comparableLines(readEventLines(targetFile));
            const b = comparableLines(readEventLines(join(destDir, SESSION_FILE)));
            if (!(linePrefix(a, b) || linePrefix(b, a))) throw new Error('目标会话目录已存在且内容不同: ' + destDir);
            const keep = a.length >= b.length ? targetFile : join(destDir, SESSION_FILE);
            copyFileSync(keep, join(destDir, SESSION_FILE));
            rmSync(currentDir, { recursive: true, force: true });
          } else {
            mkdirSync(dirname(destDir), { recursive: true });
            renameSync(currentDir, destDir);
          }
          meta.moves.push({ sessionId: s.sessionId, fromDir: currentDir, toDir: destDir, oldCwd: s.oldCwd, newCwd });
          result.sessions.moved++;
          targetFile = join(destDir, SESSION_FILE);
        }

        const header = readHeader(targetFile);
        if (norm(header.cwd) !== norm(newCwd)) {
          rewriteCwd(targetFile, newCwd);
          result.sessions.rewritten++;
        }
        if (!existsSync(sessionFileFor(to, newCwd, s.sessionId))) throw new Error('迁移后 DSH 定位失败');
      } catch (e) {
            result.sessions.failed++;
        result.problems++;
        result.errors.push({ title: w.title, sessionId: s.sessionId, error: e.message });
      }
    }

    // 注册表：按路径匹配；新建时克隆源行（保留 id 之外的扩展字段），不重新拼装最小对象
    const srcRow = (srcRows || []).find((row) => norm(row.id) === norm(w.sourceWorkspaceId)) || null;
    const existing = store.json.global.workspaceIds
      .map((id) => ({ id, w: store.json.tables.workspaces[id] }))
      .find((x) => x.w && norm(x.w.path) === norm(newCwd));
    const sessionIds = [];
    for (const s of w.sessions) if (s.sessionId && !s.action) sessionIds.push(s.sessionId);
    if (existing) {
      const merged = Array.from(new Set([...sessionIds, ...(existing.w.sessionIds || [])]));
      store.json.tables.workspaces[existing.id] = { ...existing.w, path: newCwd, sessionIds: merged, updatedAt: new Date().toISOString() };
    } else {
      const id = newId();
      const base = srcRow && srcRow.json ? { ...srcRow.json } : {};
      store.json.tables.workspaces[id] = {
        ...base,
        path: newCwd,
        title: w.title,
        sessionIds,
        createdAt: base.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      store.json.global.workspaceIds = [id, ...store.json.global.workspaceIds];
      if (!store.json.global.defaultWorkspaceId) store.json.global.defaultWorkspaceId = id;
    }
    result.workspaces.push({ title: w.title, source: src, target: dest, newCwd, copyAction, registered: existing ? 'merged' : 'created' });
  }

  // 原子写注册表：临时文件 → 校验 JSON → rename；失败时恢复备份
  const registryTmp = registryFile + '.tmp-' + stamp;
  try {
    writeFileSync(registryTmp, JSON.stringify(store.json, null, 2) + '\n', 'utf8');
    JSON.parse(readFileSync(registryTmp, 'utf8'));
    renameSync(registryTmp, registryFile);
  } catch (error) {
    try { rmSync(registryTmp, { force: true }); } catch { /* ignore */ }
    try { copyFileSync(join(backupDir, 'workspace.json.bak'), registryFile); } catch { /* ignore */ }
    throw new Error('写入工作区登记表失败，已恢复备份：' + ((error && error.message) || error));
  }

  // 迁移后完整性校验：每个所选会话都必须能被 DSH 定位
  const missingLocators = [];
  for (const w of plan.workspaces) {
    for (const s of w.sessions) {
      if (!s.sessionId || s.action === 'missing-in-source') continue;
      if (!existsSync(sessionFileFor(to, realOf(w.targetPath), s.sessionId))) {
        missingLocators.push({ title: w.title, sessionId: s.sessionId });
      }
    }
  }
  result.integrity = {
    registry: 'atomic-write-ok',
    rows: dstStore.json.global.workspaceIds.length,
    missingLocators,
    ok: missingLocators.length === 0,
  };
  if (missingLocators.length) {
    try { copyFileSync(join(backupDir, 'workspace.json.bak'), registryFile); } catch { /* ignore */ }
    throw new Error('迁移后完整性校验失败：' + missingLocators.length + ' 个会话无法被 DSH 定位，已恢复登记表备份');
  }

  writeFileSync(join(backupDir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');
  const verify = verifyHome(to);
  result.problems = Math.max(result.problems, verify.problems);
  result.verify = { ok: verify.ok, totalSessions: verify.totalSessions, problems: verify.problems };
  result.backupDir = backupDir;
  return result;
}

/** 列出同步前备份 */
export function listBackups(home) {
  const root = join(home, BACKUP_DIR_NAME);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => {
      const dir = join(root, e.name);
      const metaFile = join(dir, 'meta.json');
      let meta = null;
      try { meta = JSON.parse(readFileSync(metaFile, 'utf8')); } catch { meta = null; }
      return { id: e.name, dir, meta };
    })
    .sort((a, b) => (a.id < b.id ? 1 : -1));
}

/** 按备份回退迁移 */
export function rollbackRelocate({ home, backupId, confirm } = {}) {
  if (confirm !== true) throw new Error('需要 confirm: true 才会写入');
  if (!home) throw new Error('需要 home');
  const backups = listBackups(home);
  const pick = backupId ? backups.find((b) => b.id === backupId) : backups[0];
  if (!pick) throw new Error('没有可用备份');
  const metaFile = join(pick.dir, 'meta.json');
  const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : null;
  if (!meta) throw new Error('备份缺少 meta.json，无法安全回退: ' + pick.dir);

  const out = { backupId: pick.id, restoredRegistry: false, dirsMovedBack: 0, filesRestored: 0, newSessionsRemoved: 0, errors: [] };
  const registryBak = join(pick.dir, 'workspace.json.bak');
  if (existsSync(registryBak)) {
    copyFileSync(registryBak, join(home, 'storages', 'workspace.json'));
    out.restoredRegistry = true;
  }
  for (const m of meta.moves || []) {
    try {
      if (existsSync(m.toDir) && !existsSync(m.fromDir)) {
        mkdirSync(dirname(m.fromDir), { recursive: true });
        renameSync(m.toDir, m.fromDir);
        out.dirsMovedBack++;
      }
      const parent = dirname(m.toDir);
      if (existsSync(parent) && readdirSync(parent).length === 0) rmSync(parent, { recursive: true, force: true });
    } catch (e) { out.errors.push('move ' + m.sessionId + ': ' + e.message); }
  }
  for (const sid of meta.backedUpSessions || []) {
    try {
      const bak = join(pick.dir, 'sessions', sid + '.zstd');
      if (!existsSync(bak)) continue;
      const target = findSessionFile(home, sid);
      if (target) { copyFileSync(bak, target); out.filesRestored++; }
    } catch (e) { out.errors.push('restore ' + sid + ': ' + e.message); }
  }
  for (const n of meta.newSessions || []) {
    try {
      if (existsSync(n.dir)) { rmSync(n.dir, { recursive: true, force: true }); out.newSessionsRemoved++; }
      const parent = dirname(n.dir);
      if (existsSync(parent) && readdirSync(parent).length === 0) rmSync(parent, { recursive: true, force: true });
    } catch (e) { out.errors.push('remove ' + n.sessionId + ': ' + e.message); }
  }
  const verify = verifyHome(home);
  out.verify = { ok: verify.ok, totalSessions: verify.totalSessions, problems: verify.problems };
  return out;
}

/** 解析当前 DSH home */
export function resolveCurrentHome() {
  const fromEnv = process.env.DSH_HOME;
  if (fromEnv && fromEnv.trim()) return { home: resolve(fromEnv.trim()), source: 'DSH_HOME' };
  const profileDir = process.env.DSH_PROFILE_DIR;
  if (profileDir && profileDir.trim()) {
    // <home>/profiles/<name>
    const home = dirname(dirname(resolve(profileDir.trim())));
    if (existsSync(join(home, 'storages', 'workspace.json'))) return { home, source: 'DSH_PROFILE_DIR' };
  }
  const withStore = candidateHomes().filter((h) => existsSync(join(h.path, 'storages', 'workspace.json')));
  if (withStore.length === 1) return { home: withStore[0].path, source: 'single-candidate' };
  return { home: null, source: 'unknown', candidates: withStore.map((h) => h.path) };
}

// 识别一个数据目录属于哪款软件：社区版桌面客户端会在 home 写 community-home.json，
// 官方客户端使用默认 ~/.dsh。两个目录长得像，必须靠这些特征区分。
/** 概括 home 信息（工作区、会话、大小） */
export function describeHome(homePath) {
  const info = {
    path: homePath,
    app: 'DSH 数据目录',
    appId: 'generic',
    appVersion: null,
    hasStore: false,
    workspaceCount: 0,
    sessionCount: 0,
    lastUsedAt: null,
  };
  try {
    const marker = join(homePath, 'community-home.json');
    if (existsSync(marker)) {
      const parsed = JSON.parse(readFileSync(marker, 'utf8').replace(/^\uFEFF/, ''));
      info.app = 'DeepSeek Harness Desktop（社区版）';
      info.appId = 'desktop-community';
      info.appVersion = parsed.desktopVersion || null;
    } else if (basename(resolve(homePath)).toLowerCase() === '.dsh') {
      info.app = 'DeepSeek Harness（官方）';
      info.appId = 'official';
    }
  } catch { /* 标记文件损坏时保持默认 */ }
  const store = readStore(homePath);
  if (store) {
    info.hasStore = true;
    info.workspaceCount = (store.json.global.workspaceIds || []).length;
    info.sessionCount = (store.json.global.workspaceIds || []).reduce((sum, id) => {
      const record = store.json.tables.workspaces[id];
      return sum + ((record && record.sessionIds) ? record.sessionIds.length : 0);
    }, 0);
    try { info.lastUsedAt = new Date(statSync(store.file).mtimeMs).toISOString(); } catch { /* ignore */ }
  }
  return info;
}

// 当前正在跑的是哪个客户端（宿主进程的可执行文件）。
/** 读取软件身份标识 */
export function runtimeIdentity() {
  const exe = process.execPath || '';
  const name = basename(exe || '');
  let app = name || 'DSH';
  if (/DeepSeek Harness Desktop/i.test(name)) app = 'DeepSeek Harness Desktop（社区版）';
  else if (/DeepSeek Harness/i.test(name)) app = 'DeepSeek Harness（官方）';
  return { app, executable: exe };
}

// 目标根目录的建议值：软件默认工作区目录（default-workspace 的父目录）与已有工作区所在目录。
/** 计算目标端默认工作区根目录 */
export function workspaceRoots(home) {
  const roots = [];
  const add = (kind, path, label) => {
    if (!path) return;
    if (roots.some((r) => norm(r.path) === norm(path))) return;
    roots.push({ kind, path, label });
  };
  const listed = listWorkspaces(home);
  const rows = listed ? listed.rows : [];
  const first = rows.find((w) => w.title === 'default-workspace') || rows[0];
  if (first && first.path) add('software-default', dirname(first.path), '软件默认工作区目录');
  for (const w of rows) add('existing-root', dirname(w.path), '已有工作区所在目录');
  if (!roots.length) add('software-default', join(homedir(), 'Documents', 'deepseek-harness'), '软件默认工作区目录');
  return roots;
}

// 「另存为」式目录选择用的快速位置。
/** 生成目录选择器的快捷位置 */
export function homePlaces() {
  const home = homedir();
  const candidates = [
    { label: '桌面', path: join(home, 'Desktop') },
    { label: '文档', path: join(home, 'Documents') },
    { label: '下载', path: join(home, 'Downloads') },
    { label: '用户目录', path: home },
    { label: 'DSH 迁移包', path: join(home, '.dsh', 'migrations') },
    { label: 'DSH 数据目录', path: join(home, '.dsh') },
    { label: 'DSH 工作区', path: 'C:\\DSH-workspace' },
  ];
  return candidates.filter((place) => { try { return statSync(place.path).isDirectory(); } catch { return false; } });
}

// 目录浏览：不给参数时列出盘符；给路径时列出其子目录。
/** 列出目录内容（含是否目录与修改时间） */
export function listDirectories(target) {
  const wanted = target && String(target).trim() ? resolve(String(target).trim()) : null;
  if (!wanted) {
    const drives = [];
    for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
      const root = letter + ':\\';
      if (existsSync(root)) drives.push({ name: root, path: root });
    }
    return { path: '', parent: null, entries: drives, isDriveList: true };
  }
  if (!existsSync(wanted)) throw new Error('目录不存在: ' + wanted);
  const stat = statSync(wanted);
  if (!stat.isDirectory()) throw new Error('不是目录: ' + wanted);
  const entries = [];
  for (const entry of readdirSync(wanted, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = join(wanted, entry.name);
    let mtime = null;
    try { mtime = statSync(full).mtimeMs; } catch { mtime = null; }
    entries.push({ name: entry.name, path: full, isDir: true, mtime });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  const parent = dirname(wanted);
  return {
    path: wanted,
    parent: norm(parent) === norm(wanted) ? null : parent,
    entries: entries.slice(0, 300),
    truncated: entries.length > 300,
    total: entries.length,
  };
}

/** 汇总本机所有 home 的信息 */
export function discover() {
  const homes = candidateHomes().map((h) => {
    const described = describeHome(h.path);
    const listed = listWorkspaces(h.path);
    if (!listed) return { ...h, ...described };
    const verify = verifyHome(h.path);
    return {
      ...h,
      ...described,
      problems: verify.problems,
      workspaces: listed.rows.map((w) => ({
        title: w.title,
        path: w.path,
        sessions: w.sessionIds.length,
        pathExists: existsSync(w.path),
      })),
    };
  });
  const resolved = resolveCurrentHome();
  return { homes, runtime: runtimeIdentity(), resolvedCurrentHome: resolved, currentHome: resolved.home, targetRootDefault: DEFAULT_TARGET_ROOT, env: { DSH_HOME: process.env.DSH_HOME || null, DSH_PROFILE_DIR: process.env.DSH_PROFILE_DIR || null, DSH_PROFILE: process.env.DSH_PROFILE || null } };
}

function newId() {
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${hex()}${hex()}-${hex()}-${hex()}-${hex()}-${hex()}${hex()}${hex()}`;
}

// ---------------- 登记表修复 ----------------
/**
 * 按会话 header 重建工作区登记表。
 * 扫描 <home>/sessions 下所有会话日志，读取 header 的 cwd，按路径分组回写 registry。
 * 默认保留已有行与全局字段；dryRun 只返回报告不写盘。
 */
export function rebuildRegistry({ home, confirm, dryRun = false, pruneMissing = false } = {}) {
  if (!home) throw new Error('需要 home');
  if (!dryRun && confirm !== true) throw new Error('需要 confirm: true 才会写入');
  const sessionsRoot = join(home, 'sessions');
  if (!existsSync(sessionsRoot)) throw new Error('找不到会话目录: ' + sessionsRoot);

  const scanned = [];
  const invalid = [];
  const walk = (dir) => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      if (entry.name !== SESSION_FILE) continue;
      try {
        const header = readHeader(full);
        const sessionId = basename(dirname(full));
        if (!header || typeof header.cwd !== 'string' || !header.cwd) { invalid.push({ sessionId, file: full, reason: 'header 缺少 cwd' }); continue; }
        scanned.push({ sessionId, cwd: header.cwd, title: header.title || null, file: full, mtime: statSync(full).mtimeMs });
      } catch (error) {
        invalid.push({ sessionId: basename(dirname(full)), file: full, reason: (error && error.message) || String(error) });
      }
    }
  };
  walk(sessionsRoot);

  // 目录布局修复：同一会话只保留「目录与 header.cwd 一致」的规范副本，
  // 其余重复副本移入回收站；缺失规范位置时把现有文件搬到规范位置。
  const layout = { relocated: 0, merged: 0, duplicates: 0, invalid: 0 };
  const trashDir = join(home, 'trash', 'relocate-layout-' + timestamp());
  const byId = new Map();
  for (const row of scanned) {
    if (!byId.has(row.sessionId)) byId.set(row.sessionId, []);
    byId.get(row.sessionId).push(row);
  }
  const canonical = [];
  for (const [sessionId, rows] of byId) {
    const expected = sessionFileFor(home, rows[0].cwd, sessionId);
    let keep = rows.find((row) => row.file.toLowerCase() === expected.toLowerCase()) || null;
    if (!keep) {
      // 选事件最长的一份作为规范内容
      keep = rows[0];
      let best = -1;
      for (const row of rows) {
        let length = 0;
        try { length = comparableLines(readEventLines(row.file)).length; } catch { length = 0; }
        if (length > best) { best = length; keep = row; }
      }
      if (!dryRun) {
        mkdirSync(dirname(expected), { recursive: true });
        if (existsSync(expected)) {
          // 已有文件：保留更长的一份
          let existingLength = 0;
          try { existingLength = comparableLines(readEventLines(expected)).length; } catch { existingLength = 0; }
          if (best >= existingLength) {
            copyFileSync(keep.file, expected);
            layout.merged += 1;
          }
        } else {
          try { renameSync(keep.file, expected); layout.relocated += 1; }
          catch { try { copyFileSync(keep.file, expected); layout.relocated += 1; } catch { layout.invalid += 1; } }
        }
      } else {
        layout.relocated += 1;
      }
      keep = { ...keep, file: expected };
    }
    canonical.push(keep);
    for (const other of rows) {
      if (other.file.toLowerCase() === keep.file.toLowerCase()) continue;
      layout.duplicates += 1;
      if (dryRun) continue;
      try {
        const target = join(trashDir, sessionId, basename(dirname(other.file)) + '-' + Date.now());
        mkdirSync(dirname(target), { recursive: true });
        renameSync(other.file, target);
        try { rmSync(dirname(other.file), { recursive: true, force: true }); } catch { /* 非空保留 */ }
      } catch { layout.invalid += 1; }
    }
  }
  if (!dryRun) {
    const pruneEmpty = (dir) => {
      let entries = [];
      try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const entry of entries) if (entry.isDirectory()) pruneEmpty(join(dir, entry.name));
      try { if (!readdirSync(dir).length && dir !== join(home, 'sessions')) rmdirSync(dir); } catch { /* ignore */ }
    };
    pruneEmpty(join(home, 'sessions'));
  }
  scanned.length = 0;
  for (const row of canonical) if (existsSync(row.file)) scanned.push(row);
  // 按路径分组；同一路径下会话按最后修改时间倒序
  const groups = new Map();
  for (const row of scanned) {
    const key = norm(row.cwd);
    if (!groups.has(key)) groups.set(key, { path: row.cwd, sessions: [] });
    groups.get(key).sessions.push(row);
  }
  for (const group of groups.values()) group.sessions.sort((a, b) => b.mtime - a.mtime);

  const store = readStore(home);
  const json = store ? store.json : { global: {}, tables: { workspaces: {} } };
  json.global = json.global || {};
  json.tables = json.tables || { workspaces: {} };
  json.tables.workspaces = json.tables.workspaces || {};
  const global = json.global;
  if (!Array.isArray(global.workspaceIds)) global.workspaceIds = [];
  if (!Array.isArray(global.archivedSessionIds)) global.archivedSessionIds = [];
  if (!Array.isArray(global.pinnedSessionIds)) global.pinnedSessionIds = [];
  if (global.initialized === undefined) global.initialized = true;

  const byPath = new Map();
  for (const id of global.workspaceIds) {
    const row = json.tables.workspaces[id];
    if (row && row.path) byPath.set(norm(row.path), id);
  }

  let created = 0;
  let updated = 0;
  let attached = 0;
  const attachedIds = new Set();
  for (const group of groups.values()) {
    const ids = group.sessions.map((s) => s.sessionId);
    const existingId = byPath.get(norm(group.path));
    if (existingId) {
      const row = json.tables.workspaces[existingId];
      const previous = new Set(row.sessionIds || []);
      attached += ids.filter((id) => !previous.has(id)).length;
      // 以磁盘为准重建会话列表，避免保留已不存在的历史 id
      row.sessionIds = ids;
      row.updatedAt = new Date().toISOString();
      updated += 1;
    } else {
      const id = newId();
      json.tables.workspaces[id] = {
        path: group.path,
        title: (group.sessions.find((s) => s.title) || {}).title || basename(group.path),
        sessionIds: ids,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      global.workspaceIds = [id, ...global.workspaceIds];
      byPath.set(norm(group.path), id);
      created += 1;
      attached += ids.length;
    }
    for (const id of ids) attachedIds.add(id);
  }
  // 未参与重建的行：清掉已不存在于该路径下的会话 id（避免留下幽灵会话）
  const rebuiltPaths = new Set(groups.keys());
  for (const rowId of global.workspaceIds) {
    const row = json.tables.workspaces[rowId];
    if (!row || !row.path) continue;
    if (rebuiltPaths.has(norm(row.path))) continue;
    row.sessionIds = (row.sessionIds || []).filter((sid) => existsSync(sessionFileFor(home, row.path, String(sid))));
  }

  // 去重：同一路径只保留一行（优先保留路径存在的行，其次合并会话）
  const keepByPath = new Map();
  const deduped = [];
  const nextIds = [];
  for (const id of global.workspaceIds) {
    const row = json.tables.workspaces[id];
    if (!row || !row.path) { deduped.push({ id, reason: 'invalid-row' }); continue; }
    const key = norm(row.path);
    const existingId = keepByPath.get(key);
    if (!existingId) {
      keepByPath.set(key, id);
      nextIds.push(id);
      continue;
    }
    const keeper = json.tables.workspaces[existingId];
    keeper.sessionIds = Array.from(new Set([...(keeper.sessionIds || []), ...(row.sessionIds || [])]));
    keeper.updatedAt = new Date().toISOString();
    deduped.push({ id, reason: 'duplicate-path', kept: existingId });
  }
  for (const item of deduped) delete json.tables.workspaces[item.id];
  global.workspaceIds = nextIds;

  // 可选剪枝：删除目标路径已不存在的行（默认保留，避免误删历史）
  const pruned = [];
  if (pruneMissing) {
    const kept = [];
    for (const id of global.workspaceIds) {
      const row = json.tables.workspaces[id];
      if (!row || !row.path || !existsSync(row.path)) { pruned.push({ id, path: row && row.path }); delete json.tables.workspaces[id]; continue; }
      kept.push(id);
    }
    global.workspaceIds = kept;
  }
  if (!global.defaultWorkspaceId || !json.tables.workspaces[global.defaultWorkspaceId]) {
    global.defaultWorkspaceId = global.workspaceIds[0] || null;
  }
  // 去重/剪枝后重建路径索引，供写后校验使用
  byPath.clear();
  for (const id of global.workspaceIds) {
    const row = json.tables.workspaces[id];
    if (row && row.path) byPath.set(norm(row.path), id);
  }

  const report = {
    dryRun,
    home,
    sessionsScanned: scanned.length,
    sessionsInvalid: invalid.length,
    workspaces: groups.size,
    createdWorkspaces: created,
    updatedWorkspaces: updated,
    attachedSessions: attached,
    dedupedRows: deduped.length,
    relocatedSessions: layout.relocated,
    mergedSessions: layout.merged,
    duplicateSessions: layout.duplicates,
    layoutInvalid: layout.invalid,
    prunedRows: pruned.length,
    invalid: invalid.slice(0, 20),
  };

  if (dryRun) return report;

  const stamp = timestamp();
  const backupDir = join(home, BACKUP_DIR_NAME, 'rebuild-' + stamp);
  mkdirSync(backupDir, { recursive: true });
  const registryFile = join(home, 'storages', 'workspace.json');
  if (existsSync(registryFile)) copyFileSync(registryFile, join(backupDir, 'workspace.json.bak'));

  // 原子写 + 回读校验；失败恢复备份
  const tmp = registryFile + '.tmp-' + stamp;
  try {
    writeFileSync(tmp, JSON.stringify(json, null, 2) + '\n', 'utf8');
    JSON.parse(readFileSync(tmp, 'utf8'));
    renameSync(tmp, registryFile);
  } catch (error) {
    try { rmSync(tmp, { force: true }); } catch { /* ignore */ }
    if (existsSync(join(backupDir, 'workspace.json.bak'))) copyFileSync(join(backupDir, 'workspace.json.bak'), registryFile);
    throw new Error('写入登记表失败，已恢复备份：' + ((error && error.message) || error));
  }

  // 只校验本次从磁盘重建的分组
  const missingLocators = [];
  for (const group of groups.values()) {
    for (const row of group.sessions) {
      if (!existsSync(sessionFileFor(home, group.path, row.sessionId))) missingLocators.push(row.sessionId);
    }
  }
  if (missingLocators.length) {
    if (existsSync(join(backupDir, 'workspace.json.bak'))) copyFileSync(join(backupDir, 'workspace.json.bak'), registryFile);
    throw new Error('重建后校验失败：' + missingLocators.length + ' 个会话无法定位，已恢复备份');
  }

  report.backupDir = backupDir;
  report.registryFile = registryFile;
  report.ok = true;
  return report;
}

// ---------------- 影子文件清理 ----------------
/**
 * 把 storages 下的历史残留（手工副本、旧备份、旧修复脚本）移入回收目录，不删除。
 * 纯文件操作，不修改 workspace.json。
 */
export function quarantineShadows({ home, confirm } = {}) {
  if (!home) throw new Error('需要 home');
  if (confirm !== true) throw new Error('需要 confirm: true 才会移动');
  const storages = join(home, 'storages');
  if (!existsSync(storages)) throw new Error('找不到 storages 目录: ' + storages);
  const patterns = [
    /^workspace - 副本.*\.json$/i,
    /^workspace\.json\.bak-/i,
    /^dsh-migrate-.*\.(mjs|sh|bat)$/i,
    /^dsh-migrate-.*\.log$/i,
  ];
  const stamp = timestamp();
  const target = join(home, 'trash', 'relocate-cleanup-' + stamp);
  const moved = [];
  for (const entry of readdirSync(storages, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (!patterns.some((pattern) => pattern.test(entry.name))) continue;
    mkdirSync(target, { recursive: true });
    renameSync(join(storages, entry.name), join(target, entry.name));
    moved.push(entry.name);
  }
  return { moved, target: moved.length ? target : null };
}