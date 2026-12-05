/**
 * 大屏相册 / 最近截屏数据源
 *
 * 解耦点：未来打包 APK 时，原生侧通过 `window.AndroidBridge.getRecentScreenshots(n)`
 * 返回系统最近截图（数组或 JSON 字符串），Web/PC 环境自动回退到内置演示样图。
 */

const svg = (body) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="282" height="200" viewBox="0 0 282 200">${body}</svg>`,
)}`;

/* 真实真题截图（public/demo-screenshots，来自本机「真题截图」目录） */
export const DEMO_SHOTS = [
  { id: 'demo-1', name: '真题_01.png', dataUrl: '/demo-screenshots/demo-1.png' },
  { id: 'demo-2', name: '真题_02.png', dataUrl: '/demo-screenshots/demo-2.png' },
  { id: 'demo-3', name: '真题_03.png', dataUrl: '/demo-screenshots/demo-3.png' },
];

/* 旧的 SVG 示意模板（保留给无网/资源缺失时兜底，不再默认使用） */
const LEGACY_SVG_SHOTS = [
  {
    id: 'demo-physics',
    name: '物理·光的折射',
    dataUrl: svg(`
      <rect width="282" height="200" fill="#eef4ff"/>
      <text x="14" y="22" font-family="sans-serif" font-size="12" fill="#3b5bdb">物理 · 光学</text>
      <rect x="0" y="96" width="282" height="104" fill="#dbeafe"/>
      <line x1="0" y1="96" x2="282" y2="96" stroke="#64748b" stroke-width="2"/>
      <path d="M100 20 L146 96" stroke="#e11d48" stroke-width="2.5"/>
      <path d="M146 96 L196 172" stroke="#e11d48" stroke-width="2.5" stroke-dasharray="6 4"/>
      <path d="M146 96 L206 40" stroke="#2563eb" stroke-width="2" stroke-dasharray="4 4"/>
      <text x="150" y="120" font-family="sans-serif" font-size="11" fill="#334155">折射角 θ₂</text>
      <text x="20" y="60" font-family="sans-serif" font-size="11" fill="#334155">入射角 θ₁</text>
    `),
  },
  {
    id: 'demo-math',
    name: '数学·二次函数',
    dataUrl: svg(`
      <rect width="282" height="200" fill="#f7fbf7"/>
      <text x="14" y="22" font-family="sans-serif" font-size="12" fill="#26734d">数学 · 函数</text>
      <line x1="24" y1="150" x2="258" y2="150" stroke="#94a3b8" stroke-width="1.5"/>
      <line x1="140" y1="40" x2="140" y2="182" stroke="#94a3b8" stroke-width="1.5"/>
      <path d="M40 60 Q140 200 250 60" stroke="#16a34a" stroke-width="2.5" fill="none"/>
      <circle cx="140" cy="150" r="4" fill="#16a34a"/>
      <text x="150" y="168" font-family="sans-serif" font-size="11" fill="#334155">y = ax² + bx + c</text>
      <text x="182" y="52" font-family="sans-serif" font-size="11" fill="#334155">顶点</text>
    `),
  },
  {
    id: 'demo-chinese',
    name: '语文·阅读理解',
    dataUrl: svg(`
      <rect width="282" height="200" fill="#fdf8f3"/>
      <text x="14" y="22" font-family="sans-serif" font-size="12" fill="#b45309">语文 · 阅读</text>
      <g font-family="sans-serif" font-size="11" fill="#334155">
        <text x="16" y="52">① 故人西辞黄鹤楼，烟花三月下扬州。</text>
        <text x="16" y="74">② 孤帆远影碧空尽，唯见长江天际流。</text>
        <text x="16" y="104">问：诗中“孤帆”表达了作者怎样的情感？</text>
        <text x="16" y="126">答：____________________________________</text>
      </g>
      <path d="M16 142 h250" stroke="#e7d3bd" stroke-width="1" stroke-dasharray="4 4"/>
      <text x="16" y="168" font-family="sans-serif" font-size="11" fill="#b45309">《黄鹤楼送孟浩然之广陵》</text>
    `),
  },
];

const normalize = (item, i) => {
  if (!item) return null;
  if (typeof item === 'string') {
    const src = /^data:/.test(item) ? item : `data:image/png;base64,${item}`;
    return { id: `native-${i}`, name: `系统截屏_0${i + 1}.png`, dataUrl: src };
  }
  return {
    id: item.id || `native-${i}`,
    name: item.name || item.title || item.label || `系统截屏_0${i + 1}.png`,
    dataUrl: item.dataUrl || item.url || (item.base64 ? `data:image/png;base64,${item.base64}` : null),
  };
};

/**
 * 读取最近截屏：原生桥优先，Web/PC 回退内置样图。
 * 永远 resolve，不抛错（相册是可选能力，不能阻断主控台）。
 */
/** 把静态资源 URL 转成 dataURL（生成接口只接受 data:image/...） */
export async function assetToDataUrl(url) {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`图片读取失败（${res.status}）`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(blob);
  });
}

/** 是否运行在带原生桥接的 APK 壳里 */
export function hasNativeBridge() {
  const bridge = typeof window !== 'undefined' ? window.AndroidBridge : null;
  return !!bridge && (typeof bridge.getRecentScreenshots === 'function' || typeof bridge.getRecentScreenshot === 'function');
}

export async function fetchRecentScreenshots(limit = 3) {
  const bridge = typeof window !== 'undefined' ? window.AndroidBridge : null;
  const fn = bridge && (bridge.getRecentScreenshots || bridge.getRecentScreenshot);
  if (typeof fn === 'function') {
    /* APK：严格只用真实结果。空数组 / 未授权也返回空，由 UI 展示「暂无最近截屏」，
       绝不拿演示样图冒充用户相册。 */
    try {
      const raw = await Promise.resolve(fn.call(bridge, limit));
      const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return (Array.isArray(list) ? list : []).map(normalize).filter((x) => x && x.dataUrl).slice(0, limit);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('[LiveWidget] 原生最近截屏读取失败：', e?.message || e);
      return [];
    }
  }
  /* Web / Electron：演示样图，方便无图环境直接体验 */
  return DEMO_SHOTS.slice(0, limit);
}
