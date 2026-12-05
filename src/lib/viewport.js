/**
 * 大屏视口自适应（仅安卓 APK / Capacitor 环境）
 *
 * 320 DPI 的 1080P 横屏设备与模拟器，`device-width` 往往只有 960~1200 CSS px，
 * 直接按 device-width 渲染会把 1440 设计稿等比放大，导致首页卡片与底栏重叠。
 * 这里在「安卓壳 + 横屏 + 宽度过窄」时把视口固定为 1440，让页面按标准大屏布局渲染。
 */

const TARGET_WIDTH = 1440;
const MIN_ACCEPTABLE = 1360;

export function isNativeShell() {
  if (typeof window === 'undefined') return false;
  if (window.AndroidBridge) return true;
  const cap = window.Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function') {
    try {
      return cap.isNativePlatform();
    } catch {
      return false;
    }
  }
  return false;
}

function setViewport(content) {
  let meta = document.querySelector('meta[name="viewport"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'viewport');
    document.head.appendChild(meta);
  }
  if (meta.getAttribute('content') !== content) meta.setAttribute('content', content);
}

function apply() {
  if (!isNativeShell()) return;
  const w = window.innerWidth || document.documentElement.clientWidth || 0;
  const landscape = (window.screen?.orientation?.type || '').includes('landscape') || w > (window.innerHeight || 0);
  if (landscape && w > 0 && w < MIN_ACCEPTABLE) {
    setViewport(`width=${TARGET_WIDTH}, user-scalable=no, initial-scale=1, viewport-fit=cover`);
  }
}

export function installViewportAdaptation() {
  apply();
  window.addEventListener('resize', apply, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(apply, 120), { passive: true });
  if (window.screen?.orientation?.addEventListener) {
    window.screen.orientation.addEventListener('change', () => setTimeout(apply, 120));
  }
}
