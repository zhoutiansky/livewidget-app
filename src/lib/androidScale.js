/**
 * 安卓大屏缩放：用 CSS zoom 强制等比缩放（Chromium 内核 100% 生效）
 *
 * 背景：Android WebView 对 `meta viewport` 的动态改写常常被忽略；
 * 而 `document.documentElement.style.zoom` 由 Chromium 直接参与布局，
 * 320DPI 的 1080P/4K 横屏设备与模拟器都能按 1440 设计宽等比渲染。
 */

const DESIGN_WIDTH = 1440;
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
    const scale = Math.max(0.5, Math.min(1, w / DESIGN_WIDTH));
    const value = String(Math.round(scale * 1000) / 1000);
    if (root.style.zoom !== value) root.style.zoom = value;
    return;
  }
  /* 非安卓或桌面浏览器：完全不影响，重置回默认 */
  if (root.style.zoom) root.style.zoom = '';
}

export function installAndroidScale() {
  applyAndroidScale();
  window.addEventListener('resize', applyAndroidScale, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(applyAndroidScale, 120), { passive: true });
  if (window.screen?.orientation?.addEventListener) {
    window.screen.orientation.addEventListener('change', () => setTimeout(applyAndroidScale, 120));
  }
}
