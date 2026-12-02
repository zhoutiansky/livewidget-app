/**
 * 统一的接口入口。
 *
 * 网页同域部署时 VITE_API_BASE_URL 留空 → 走相对路径（/api/...）。
 * 后续打 .exe / .apk 时，在构建环境里填云端 HTTPS 域名即可零代码改动直连：
 *   VITE_API_BASE_URL=https://livewidget.example.com npm run build
 */
const RAW = String(import.meta.env?.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '');

export const API_BASE = RAW;

export function apiUrl(path) {
  const p = path.startsWith('/') ? path : `/${path}`;
  return API_BASE ? `${API_BASE}${p}` : p;
}
