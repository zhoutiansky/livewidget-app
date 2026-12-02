import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { applyCors, handleGenerate, handleAsr, handleMetrics, healthPayload, readDotEnv, send } from './server/livewidget.mjs';

/**
 * 本地开发中间件：POST /api/generate
 * 与 api/generate.js（Vercel）共用 server/livewidget.mjs，迁移时零改动。
 * 每次请求都重新读取 .env.local 与 SKILL.md —— Skill 改了立刻生效，不用重启。
 */
function livewidgetApi() {
  return {
    name: 'livewidget-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '/').split('?')[0];
        if (!url.startsWith('/api/')) return next();
        const root = server.config.root;
        // 文件优先于 shell 环境变量，方便只改 .env.local
        const env = { ...process.env, ...readDotEnv(root) };
        try {
          if (applyCors(req, res, env)) return undefined;
          if (url === '/api/generate') return await handleGenerate({ req, res, env, root });
          if (url === '/api/health') return send(res, 200, healthPayload({ env, root }));
          if (url === '/api/metrics') return handleMetrics({ req, res, env });
          if (url === '/api/asr') return handleAsr({ req, res, env });
          return send(res, 404, { ok: false, code: 'NOT_FOUND', message: '未知接口' });
        } catch (e) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, code: 'INTERNAL', message: String(e?.message || e) }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), livewidgetApi()],
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: true,
    fs: {
      // 直接读取 ../livewidget-pedagogy-skill 里的真实夹具与契约，避免副本漂移
      allow: [resolve(__dirname), resolve(__dirname, '..')],
    },
    watch: {
      // 证据截图与 node_modules 不参与 HMR 监听（写入 PNG 会让 watcher 抛 EBUSY）
      ignored: ['**/docs/**', '**/node_modules/**', '**/.shots/**', '**/dist/**'],
    },
  },
  build: { outDir: 'dist', sourcemap: false },
});
