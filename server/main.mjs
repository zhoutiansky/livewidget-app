/**
 * 生产服务：单容器即可上线
 *
 *   NODE_ENV=production node server/livewidget.mjs
 *
 * 职责：
 *   1. 托管 vite build 产出的 dist/（带 SPA 回退与静态资源缓存策略）
 *   2. /api/generate · /api/health · /api/metrics · /api/asr
 *   3. 监听 process.env.PORT || 8787，绑定 0.0.0.0（云主机 / Zeabur / Railway 均可直连）
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { applyCors, handleGenerate, handleMetrics, handleAsr, healthPayload, readDotEnv, send } from './livewidget.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.jsonl': 'application/x-ndjson',
};

async function serveStatic(pathname, req, res, dist) {
  const rel = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
  const target = join(dist, rel);
  // 防目录穿越
  if (!target.startsWith(dist + sep) && target !== dist) {
    return send(res, 403, { ok: false, code: 'FORBIDDEN', message: '非法路径' });
  }

  const tryFile = async (file) => {
    try {
      const info = await stat(file);
      if (!info.isFile()) return null;
      const buf = await readFile(file);
      return { buf, info };
    } catch {
      return null;
    }
  };

  let hit = rel ? await tryFile(target) : null;
  if (!hit && !extname(rel)) hit = await tryFile(join(dist, 'index.html')); // SPA 回退
  if (!hit) return send(res, 404, { ok: false, code: 'NOT_FOUND', message: '页面不存在' });

  const ext = extname(rel || 'index.html').toLowerCase();
  const hashed = /-[A-Za-z0-9_]{8,}\.(js|css|woff2?|svg|png|webp)$/.test(rel);
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
  res.setHeader('Content-Length', hit.info.size);
  if (req.method === 'HEAD') return res.end();
  res.end(hit.buf);
}

export function startProductionServer({ root = process.cwd(), env: injected } = {}) {
  const dist = join(root, 'dist');
  const port = Number(process.env.PORT) || 8787;
  const host = process.env.HOST || '0.0.0.0';
  const envOf = () => ({ ...(injected || {}), ...process.env, ...readDotEnv(root) });

  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const path = url.pathname;
    const env = envOf();
    try {
      /* 预检与响应头统一在这里处理，各 handler 内部还会再调一次（幂等） */
      if (path.startsWith('/api/') && applyCors(req, res, env)) return undefined;
      if (path === '/api/health') return send(res, 200, healthPayload({ env, root }));
      if (path === '/api/metrics') return handleMetrics({ req, res, env });
      if (path === '/api/asr') return handleAsr({ req, res, env });
      if (path === '/api/generate') return await handleGenerate({ req, res, env, root });
      if (path.startsWith('/api/')) {
        return send(res, 404, { ok: false, code: 'NOT_FOUND', message: '未知接口', endpoints: ['/api/health', '/api/generate', '/api/metrics', '/api/asr'] });
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return send(res, 405, { ok: false, code: 'METHOD', message: '只接受 GET' });
      }
      return await serveStatic(path, req, res, dist);
    } catch (e) {
      if (!res.headersSent) {
        return send(res, 500, { ok: false, code: 'INTERNAL', message: '服务内部错误，请稍后重试' });
      }
      try {
        res.end();
      } catch {
        /* ignore */
      }
      return undefined;
    }
  });

  server.listen(port, host, () => {
    // eslint-disable-next-line no-console
    console.log(`[livewidget] production server on http://${host}:${port} (dist: ${dist})`);
  });
  return server;
}

export { serveStatic };
