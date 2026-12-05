// 插件 HTTP 接口的请求守卫与 JSON 辅助。
// 只接受本站页面发起的同源 JSON 请求，避免其它网页驱动迁移。
import { appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** 请求体大小上限 */
export const MAX_BODY_BYTES = 1024 * 1024;

/** 发送统一响应信封 */
export function sendJson(res, code, payload) {
  if (!res || typeof res.writeHead !== 'function') return;
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

/** 同源与 JSON 类型校验 */
export function requestRejection(req) {
  const headers = req?.headers;
  if (!headers || typeof headers !== 'object') return null;
  const site = String(headers['sec-fetch-site'] || '').toLowerCase();
  if (site === 'cross-site') return 'cross-site';
  const origin = headers.origin;
  if (origin === 'null') return 'opaque-origin';
  if (origin) {
    let parsed;
    try { parsed = new URL(origin); } catch { return 'invalid-origin'; }
    const host = String(headers.host || '').toLowerCase();
    if (/^https?:$/.test(parsed.protocol) && host && parsed.host.toLowerCase() !== host) return 'cross-origin';
  }
  if (req.method && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const length = Number(headers['content-length'] || 0);
    if (length > MAX_BODY_BYTES) return 'too-large';
    if (length > 0 && !/^application\/json\s*(?:;|$)/i.test(String(headers['content-type'] || ''))) return 'content-type';
  }
  return null;
}

/** 读取并解析请求体 */
export function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) { reject(new Error('请求体过大')); req.destroy?.(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new Error('请求体不是合法 JSON')); }
    });
    req.on('error', reject);
  });
}

/** 包裹处理器并统一错误信封 */
export function guard(handler) {
  return async (req, res) => {
    const reason = requestRejection(req);
    if (reason) {
      sendJson(res, reason === 'too-large' ? 413 : reason === 'content-type' ? 415 : 403, {
        ok: false, error: { code: 'invalid_request', message: '请求来源或格式不被接受（' + reason + '）' },
      });
      return;
    }
    try { await handler(req, res); }
    catch (error) {
      try { appendFileSync(join(tmpdir(), 'wrel-api-error.log'), new Date().toISOString() + ' ' + (req && req.url) + '\n' + ((error && (error.stack || error.message)) || error) + '\n\n'); } catch { /* ignore */ }
      const code = (error && error.code) || 'engine_error';
      sendJson(res, code === 'not_found' ? 404 : code === 'invalid_request' ? 400 : 500, {
        ok: false, error: { code, message: (error && error.message) || String(error) },
      });
    }
  };
}
