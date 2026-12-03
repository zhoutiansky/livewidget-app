/**
 * Vercel Serverless Function 版本（本地开发由 vite.config.js 的中间件提供同一逻辑）。
 * 目录约定：Skill 以仓库内 skill/ 副本随代码分发（npm run skill:sync 同步）。
 */
import { handleGenerate } from '../server/livewidget.mjs';

export default async function handler(req, res) {
  return handleGenerate({ req, res, env: process.env, root: process.cwd() });
}
