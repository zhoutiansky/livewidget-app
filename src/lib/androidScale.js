/**
 * 安卓大屏缩放：动态调整 html 根字号（rem 基准）实现等比适配
 *
 * 背景：meta viewport 在 Android WebView 常被忽略；而 CSS zoom 会让 100vh 与
 * position: fixed 元素与真实视口脱节（侧栏悬空、右侧留白、底栏不缩放）。
 * 改为调整根字号后，rem 尺寸等比缩小，视口单位与 fixed 定位仍以真实窗口为准。
 */

const DESIGN_WIDTH = 1800;
const MIN_VIEWPORT = 1360;

export function isAndroidShell() {
  if (typeof window === 'undefined') return false;
  if (window.AndroidBridge) return true;
  return /Android/i.test(navigator.userAgent || '');
}

export function applyAndroidScale() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const w = window.innerWidth || 0;
  const h = window.innerHeight || 0;
  const landscape = w > h;

  if (isAndroidShell() && landscape && w > 0 && w < MIN_VIEWPORT) {
    /* 用根字号等比缩放：所有 rem 尺寸随之下调，100vh / fixed 定位仍然按真实视口计算，
       不会出现 zoom 那种侧栏悬空、右侧留白、底栏错位的问题。 */
    const rootFontSize = Math.max(8.5, Math.min(16, (w / DESIGN_WIDTH) * 16));
    const value = `${Math.round(rootFontSize * 100) / 100}px`;
    if (root.style.fontSize !== value) root.style.fontSize = value;
    /* 紧凑模式标记：只收紧写死 px 的大组件（侧栏 / 首页留白 / 底栏） */
    if (!root.classList.contains('android-compact')) root.classList.add('android-compact');
    return;
  }
  /* 非安卓或桌面浏览器：完全不影响，重置回默认 */
  if (root.style.fontSize) root.style.fontSize = '';
  if (root.classList.contains('android-compact')) root.classList.remove('android-compact');
}

export function installAndroidScale() {
  applyAndroidScale();
  window.addEventListener('resize', applyAndroidScale, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(applyAndroidScale, 120), { passive: true });
  if (window.screen?.orientation?.addEventListener) {
    window.screen.orientation.addEventListener('change', () => setTimeout(applyAndroidScale, 120));
  }
}
