/**
 * 前端只跟自己的 /api/generate 说话：
 * Key 在服务端（.env.local），浏览器永远拿不到；Skill 与 schema 也由服务端现读现用。
 */

import { apiUrl } from './api.js';

export const DEFAULT_MODEL = 'deepseek-flash';

/** 离线兜底：没有 Key / 上游失败时按关键词路由到已有预设，保证演示不断链 */
export function offlineRoute(prompt) {
  const p = prompt || '';
  const hit = (words) => words.some((w) => p.includes(w));
  if (hit(['折射', '全反射', '临界', '光'])) return 'refraction';
  if (hit(['细胞', '线粒体', '叶绿体', '结构', '解剖'])) return 'cell';
  if (hit(['三角', '单位圆', '正弦', '余弦'])) return 'unitcircle';
  if (hit(['苏轼', '诗', '行迹', '历史', '地图', '年代'])) return 'sushi';
  return null;
}

/**
 * @returns {Promise<{widget:object, repairs:string[], attempts:object[], model:string}>}
 */
export async function generateWidget({ prompt, current, curriculumAnchor, signal, imageBase64 = null }) {
  const res = await fetch(apiUrl('/api/generate'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(imageBase64 ? { prompt, current, curriculumAnchor, imageBase64 } : { prompt, current, curriculumAnchor }),
    signal,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    const err = new Error(`服务端返回了非 JSON 响应（HTTP ${res.status}）`);
    err.code = 'BAD_RESPONSE';
    throw err;
  }

  if (!res.ok || !data.ok) {
    const err = new Error(data.message || '生成失败');
    err.code = data.code || 'UNKNOWN';
    err.errors = data.errors || [];
    err.envPath = data.envPath || '';
    err.attempts = data.attempts || [];
    throw err;
  }

  return data;
}
