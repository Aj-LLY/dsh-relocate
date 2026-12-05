// 内部 RPC：截获上游引擎注册的路由，只在进程内分派，不对外暴露任何上游路径。
import { Readable } from 'node:stream';

/** 创建进程内 RPC（构造合成请求/响应） */
export function createRpc() {
  const routes = [];
  return {
    routes,
    // 交给上游的 webServer 替身：只记录，不注册到真实服务器。
    server: {
      register(route) {
        routes.push(route);
        return () => {
          const index = routes.indexOf(route);
          if (index >= 0) routes.splice(index, 1);
        };
      },
    },
    // 以最小 Node 请求/响应对象在进程内调用上游 handler。
    async dispatch(method, path, body, headers = {}) {
      const route = pickRoute(routes, path);
      if (!route) {
        const error = new Error('internal route not found: ' + path);
        error.code = 'not_found';
        throw error;
      }
      const chunks = [];
      // 上游引擎用 Buffer.concat 读取请求体：必须给 Buffer 分片，字符串会抛类型错误。
      const payload = body === undefined || body === null ? [] : [Buffer.from(JSON.stringify(body), 'utf8')];
      const req = Readable.from(payload);
      req.method = method;
      req.url = path;
      req.headers = {
        host: headers.host || '127.0.0.1',
        'content-type': 'application/json',
        'content-length': payload.length ? String(payload[0].length) : '0',
        ...headers,
      };
      let status = 200;
      const res = {
        writeHead(code) { status = code; return res; },
        setHeader() {},
        end(chunk) { if (chunk !== undefined) chunks.push(chunk); },
        write(chunk) { chunks.push(chunk); return true; },
      };
      await route.handler(req, res);
      const text = Buffer.concat(chunks.map((chunk) => (Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))))).toString('utf8');
      let parsed = null;
      try { parsed = text ? JSON.parse(text) : null; } catch { parsed = { raw: text }; }
      if (status >= 400) {
        const error = new Error((parsed && (parsed.error || parsed.message)) || ('upstream status ' + status));
        error.code = 'engine_error';
        error.status = status;
        error.payload = parsed;
        throw error;
      }
      return parsed;
    },
  };
}

function pickRoute(routes, path) {
  let best = null;
  for (const route of routes) {
    if (!route || typeof route.path !== 'string') continue;
    if (route.kind === 'prefix') {
      if (path === route.path || path.startsWith(route.path + '/')) {
        if (!best || route.path.length > best.path.length) best = route;
      }
    } else if (path === route.path) {
      return route;
    }
  }
  return best;
}
