/**
 * Vercel Serverless Function 版本（本地开发由 vite.config.js 的中间件提供同一逻辑）。
 * 目录约定：仓库根下同时存在 livewidget-pedagogy-skill/ 与 livewidget-sandbox/。
 */
import { handleGenerate } from '../server/livewidget.mjs';

export default async function handler(req, res) {
  return handleGenerate({ req, res, env: process.env, root: process.cwd() });
}
