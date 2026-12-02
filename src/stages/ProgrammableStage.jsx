import React from 'react';
import { RailFooter } from '../lib/railSlot.jsx';

/**
 * ProgrammableStage — 宿主约束的可编程实验画布（kind: "programmable"）
 *
 * 契约：
 *   data.drawScript      new Function('ctx','api', body)  每帧调用
 *   data.telemetryScript new Function('params', body)  -> { values:[{label,value,unit}], formula, note, warn }
 *   api = { width, height, params, theme, draw }
 *
 * 安全：脚本源码先过黑名单，执行包在 try/catch 里，单帧异常不会白屏。
 */

const PALETTE = {
  paper: {
    bg: '#ffffff',
    ink: '#18181b',
    muted: '#8a8a93',
    surface: '#ffffff',
    grid: 'rgba(15,23,42,0.06)',
    line: 'rgba(15,23,42,0.18)',
    danger: '#b4622f',
    neutralFill: '#475569',
    neutralSoft: '#cbd5e1',
    accentBy: { inkTeal: '#2f7670', indigo: '#5b5ce6', sage: '#3f8363', terracotta: '#c27246' },
  },
  board: {
    bg: '#1d2026',
    ink: '#f3f4f6',
    muted: '#797d86',
    surface: '#1d2026',
    grid: 'rgba(255,255,255,0.07)',
    line: 'rgba(255,255,255,0.24)',
    danger: '#e0a06a',
    neutralFill: '#94a3b8',
    neutralSoft: '#64748b',
    accentBy: { inkTeal: '#5fada5', indigo: '#9a9bf7', sage: '#74b48f', terracotta: '#db9268' },
  },
};

// 与后端 contract.mjs 完全一致的规则：只拦「裸全局引用」
// newPrice / priceVal / windowX / evalScore 这类业务变量名一律放行
const DANGEROUS_RE = /(^|[^\w$.])(window|document|globalThis|self|localStorage|sessionStorage|indexedDB|XMLHttpRequest|WebSocket|importScripts|require|eval|Function|constructor|__proto__|prototype|process|navigator|location|alert|confirm|prompt|Worker|SharedWorker|postMessage|fetch)\s*([^:\w$]|$)/m;
function findBanned(src) {
  if (!src) return null;
  const m = DANGEROUS_RE.exec(src);
  if (!m) return null;
  const at = m.index + m[1].length;
  return { token: m[2], snippet: src.slice(Math.max(0, at - 20), at + 40).replace(/\n/g, ' ') };
}

function compileDraw(body) {
  if (typeof body !== 'string' || body.trim().length < 10) throw new Error('drawScript 为空');
  const bad = findBanned(body);
  if (bad) throw new Error(`drawScript 含受限标识符 \`${bad.token}\`：…${bad.snippet}…`);
  // eslint-disable-next-line no-new-func
  // IIFE 包裹：用户脚本的 const/let 全部落在函数作用域内，不会与宿主注入名冲突
  return new Function('ctx', 'api', `"use strict";\nreturn (function(){\n${body}\n})();`);
}

function compileTelemetry(body) {
  if (typeof body !== 'string' || body.trim().length < 5) throw new Error('telemetryScript 为空');
  const badT = findBanned(body);
  if (badT) throw new Error(`telemetryScript 含受限标识符 \`${badT.token}\`：…${badT.snippet}…`);
  // eslint-disable-next-line no-new-func
  return new Function('params', `"use strict";\nreturn (function(){\n${body}\n})();`);
}

function themeOf(el) {
  const host = el && el.closest ? el.closest('[data-theme]') : null;
  const name = (host && host.dataset.theme) || 'paper';
  const accentKey = (host && host.dataset.accent) || 'indigo';
  const p = PALETTE[name] || PALETTE.paper;
  const accent = p.accentBy[accentKey] || p.accentBy.indigo;
  return {
    name,
    bg: p.bg,
    ink: p.ink,
    muted: p.muted,
    accent,
    accentSoft: name === 'board' ? 'rgba(154,155,247,0.16)' : 'rgba(91,92,230,0.10)',
    danger: p.danger,
    grid: p.grid,
    line: p.line,
    fontMono: 'Inter, "Segoe UI", system-ui, sans-serif',
  };
}

/* ───────────── 颜色安全层 ───────────── */

const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\))$/i;

function parseColor(c) {
  if (typeof c !== 'string') return null;
  if (c.startsWith('#')) {
    const h = c.slice(1);
    const n = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6);
    const int = parseInt(n, 16);
    if (!Number.isFinite(int)) return null;
    return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
  }
  const m = c.match(/-?\d+(\.\d+)?/g);
  if (!m || m.length < 3) return null;
  return [Number(m[0]), Number(m[1]), Number(m[2])];
}

function luminance(c) {
  const rgb = parseColor(c);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * 宿主提供的纸感绘图原语
 *
 * 三层保障，杜绝"未来任意新教具"出现同类视觉毛病：
 *  1) 色值安全：非法/未定义/纯黑 一律回退主题色，并按主题做可读性矫正
 *  2) 标签防重叠：每帧重置的包围盒碰撞检测，冲突时自动错层并补引导线
 *  3) 学科语义原语：lens / ray / wave / callout / pill，避免模型手算 arc 画翻车
 */
function makeDraw(ctx, api) {
  const T = api.theme;
  let placed = [];

  const num = (v, dflt) => (Number.isFinite(v) ? v : dflt);

  /** 色值绝对安全：非法 → 主题色；可读性不足 → 主题墨色 */
  const safeColor = (v, fallback) => {
    if (v === 'none' || v === 'transparent') return 'transparent';
    if (typeof v !== 'string' || !COLOR_RE.test(v.trim())) return fallback;
    const L = luminance(v);
    if (L === null) return fallback;
    if (T.name === 'board') return L < 0.3 ? T.ink : v;
    return L > 0.82 ? T.ink : v;
  };

  const base = (o = {}) => ({
    stroke: safeColor(o.stroke, T.ink),
    width: Math.max(0.5, num(o.width, 1.6)),
    opacity: Math.min(1, Math.max(0, num(o.opacity, 1))),
    dash: normalizeDash(o.dashed),
  });

  const apply = (o) => {
    ctx.save();
    ctx.strokeStyle = o.stroke;
    ctx.lineWidth = o.width;
    ctx.globalAlpha = o.opacity;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(o.dash || []);
  };

  const arrowHead = (x, y, ang, fill, size) => {
    const sz = Math.max(4, num(size, 10));
    ctx.save();
    ctx.translate(num(x, 0), num(y, 0));
    ctx.rotate(num(ang, 0));
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-sz, sz * 0.42);
    ctx.lineTo(-sz, -sz * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  /* ── 防重叠：包围盒碰撞 + 错层 + 引导线 ── */
  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const placeBox = (box, anchor) => {
    const gap = box.h + 6;
    // 安全外扩边距：只用于"真的贴上了"的判定。
    // 之前给 10px，会把「卡片标题(y+28) + 卡片数值(y+60)」这种 32px 行距的正常排版
    // 误判成碰撞，然后整块下推一个行高 —— 正是"文字跑出卡片"的元凶。
    // 实测 32px 行距下两行净空 6.4px，用 3px 既保留呼吸感又不再误伤。
    const M = 3;
    const clampY = (v) => Math.min(Math.max(v, 4), Math.max(4, api.height - box.h - 4));
    const clampX = (v) => Math.min(Math.max(v, 4), Math.max(4, api.width - box.w - 4));
    const candidates = [[0, 0]];
    for (let k = 1; k <= 3; k += 1) candidates.push([0, -k * gap], [0, k * gap]);
    for (const [ox, oy] of candidates) {
      const b = { x: clampX(box.x + ox), y: clampY(box.y + oy), w: box.w, h: box.h };
      const test = { x: b.x - M, y: b.y - M, w: b.w + 2 * M, h: b.h + 2 * M };
      if (!placed.some((o) => hit(test, o))) {
        placed.push(b);
        return { box: b, moved: Math.abs(ox) + Math.abs(oy) > 0, anchor };
      }
    }
    // 兜底：宁可原地画（可能压字），也绝不把标签丢到画布外
    const b = { x: clampX(box.x), y: clampY(box.y + 4 * gap), w: box.w, h: box.h };
    placed.push(b);
    return { box: b, moved: true, anchor };
  };
  const guide = (res, color) => {
    const dx = res.box.x + res.box.w / 2 - res.anchor.x;
    const dy = res.box.y + res.box.h / 2 - res.anchor.y;
    if (Math.hypot(dx, dy) < 18) return;
    ctx.save();
    ctx.strokeStyle = safeColor(color, T.grid);
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.7;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(res.anchor.x, res.anchor.y);
    ctx.lineTo(res.box.x + res.box.w / 2, res.box.y + res.box.h / 2);
    ctx.stroke();
    ctx.restore();
  };

  const measureText = (text, size, weight) => {
    ctx.save();
    ctx.font = `${weight} ${size}px ${T.fontMono}`;
    const w = ctx.measureText(String(text)).width;
    ctx.restore();
    return w;
  };

  const prims = {
    /** 每帧开始时由宿主调用，重置占位表 */
    reset() {
      placed = [];
    },
    line(x1, y1, x2, y2, opts = {}) {
      const o = base(opts);
      apply(o);
      ctx.beginPath();
      ctx.moveTo(num(x1, 0), num(y1, 0));
      ctx.lineTo(num(x2, 0), num(y2, 0));
      ctx.stroke();
      ctx.restore();
    },
    dashedLine(x1, y1, x2, y2, opts = {}) {
      this.line(x1, y1, x2, y2, { ...opts, dashed: opts.dashed === undefined ? [6, 6] : opts.dashed });
    },
    arrow(x1, y1, x2, y2, opts = {}) {
      const o = base(opts);
      const ax = num(x1, 0);
      const ay = num(y1, 0);
      const bx = num(x2, 0);
      const by = num(y2, 0);
      apply(o);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.restore();
      // 箭头头部按「线宽 / 箭头长度」双重钳位：短粗箭头不许糊成一团
      const len = Math.hypot(bx - ax, by - ay);
      const wanted = Math.max(5, o.width * 1.1);
      const capped = Math.min(num(opts.head, 10), Math.max(6, o.width * 2.2), len * 0.45);
      const headSize = Math.min(Math.max(wanted, capped), Math.max(4, len * 0.6));
      arrowHead(bx, by, Math.atan2(by - ay, bx - ax), o.stroke, headSize);
    },
    circle(x, y, r, opts = {}) {
      const o = base(opts);
      apply(o);
      ctx.beginPath();
      ctx.arc(num(x, 0), num(y, 0), Math.max(0, num(r, 0)), 0, Math.PI * 2);
      if (opts.fill) {
        ctx.fillStyle = safeColor(opts.fill, T.surface);
        ctx.fill();
      }
      ctx.stroke();
      ctx.restore();
    },
    point(x, y, opts = {}) {
      ctx.save();
      ctx.fillStyle = safeColor(opts.stroke, T.accent);
      ctx.beginPath();
      ctx.arc(num(x, 0), num(y, 0), Math.max(1, num(opts.r, 5)), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    arc(x, y, r, a0, a1, opts = {}) {
      const o = base(opts);
      apply(o);
      ctx.beginPath();
      ctx.arc(num(x, 0), num(y, 0), Math.max(0, num(r, 0)), num(a0, 0), num(a1, Math.PI * 2));
      ctx.stroke();
      ctx.restore();
    },
    rect(x, y, w, h, opts = {}) {
      const o = base(opts);
      const radius = Math.max(0, num(opts.radius, 0));
      apply(o);
      ctx.beginPath();
      if (radius > 0 && typeof ctx.roundRect === 'function') ctx.roundRect(num(x, 0), num(y, 0), Math.max(0, num(w, 0)), Math.max(0, num(h, 0)), radius);
      else ctx.rect(num(x, 0), num(y, 0), Math.max(0, num(w, 0)), Math.max(0, num(h, 0)));
      if (opts.fill) {
        ctx.fillStyle = safeColor(opts.fill, T.surface);
        ctx.fill();
      }
      ctx.stroke();
      ctx.restore();
    },

    /** 文字：内建防重叠 + 可读性矫正 */
    label(text, x, y, opts = {}) {
      // 大屏后排视距：结构标注 / 坐标点名称不低于 14px
      const size = Math.max(14, num(opts.size, 15));
      const weight = num(opts.weight, 500);
      const content = String(text == null ? '' : text);
      const w = measureText(content, size, weight);
      const h = size * 1.35;
      const align = opts.align === 'left' || opts.align === 'right' ? opts.align : 'center';
      const ax = num(x, 0);
      const ay = num(y, 0);
      // 锚点语义必须唯一：left → 文本左缘 = x；right → 右缘 = x；center → 文本中心 = x。
      // 卡片内居中文字请传 cardX + cardW/2，或 align:'left' 传 cardX + padding。
      const boxX = align === 'left' ? ax : align === 'right' ? ax - w : ax - w / 2;
      const res = placeBox({ x: boxX, y: ay - h / 2, w, h }, { x: ax, y: ay });
      guide(res, opts.guide);
      ctx.save();
      ctx.fillStyle = safeColor(opts.color, T.ink);
      ctx.font = `${weight} ${size}px ${T.fontMono}`;
      // 一律以"碰撞盒中心"绘制：textAlign 固定 center，盒子的左右缘由上面的 align 决定，
      // 这样防重叠位移与视觉锚点永远一致，不会出现"盒在卡内、字在卡外"。
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = Math.min(1, Math.max(0, num(opts.opacity, 1)));
      // 底色光晕：先描边再填字，彻底消除线切字
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = T.bg;
      ctx.strokeText(content, res.box.x + w / 2, res.box.y + h / 2);
      ctx.fillText(content, res.box.x + w / 2, res.box.y + h / 2);
      ctx.restore();
    },

    /** 白色半透明胶囊（高对比锁定）：仅允许可选文字色，背景固定 */
    pill(text, x, y, opts = {}) {
      // 数值胶囊属于"关键读数"，下限抬到 14、默认 15
      const size = Math.max(14, num(opts.size, 15));
      const weight = num(opts.weight, 600);
      const content = String(text == null ? '' : text);
      const tw = measureText(content, size, weight);
      const padX = num(opts.padX, 12);
      const h = size + 12;
      const w = tw + padX * 2;
      const align = opts.align === 'left' || opts.align === 'right' ? opts.align : 'center';
      const px = num(x, 0);
      const py = num(y, 0);
      const boxX = align === 'left' ? px : align === 'right' ? px - w : px - w / 2;
      const res = placeBox({ x: boxX, y: py - h / 2, w, h }, { x: px, y: py });
      guide(res, opts.guide);
      const bg = T.name === 'board' ? 'rgba(38,42,50,0.94)' : 'rgba(255,255,255,0.94)';
      const fg = safeColor(opts.color, T.ink);
      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(res.box.x, res.box.y, w, h, h / 2);
      else ctx.rect(res.box.x, res.box.y, w, h);
      ctx.shadowColor = 'rgba(0,0,0,0.10)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = T.name === 'board' ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.07)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.font = `${weight} ${size}px ${T.fontMono}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(content, res.box.x + w / 2, res.box.y + h / 2);
      ctx.restore();
    },

    /** 带指向线的标注气泡 */
    callout(text, x, y, opts = {}) {
      const tx = num(opts.toX, num(x, 0));
      const ty = num(opts.toY, num(y, 0) + 40);
      ctx.save();
      ctx.strokeStyle = safeColor(opts.stroke, T.grid);
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(num(x, 0), num(y, 0) + 12);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();
      this.point(tx, ty, { r: 3, stroke: opts.stroke || T.accent });
      this.pill(text, x, y, opts);
    },

    /** 双凸 / 双凹透镜 */
    lens(x, y, h, opts = {}) {
      const cx = num(x, 0);
      const cy = num(y, 0);
      const half = Math.max(20, num(h, 160)) / 2;
      const bulge = Math.max(6, num(opts.bulge, half * 0.28));
      const concave = opts.type === 'concave';
      const color = safeColor(opts.stroke, T.accent);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.4, num(opts.width, 2));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (concave) {
        ctx.moveTo(cx - bulge, cy - half);
        ctx.quadraticCurveTo(cx + bulge * 0.35, cy, cx - bulge, cy + half);
        ctx.moveTo(cx + bulge, cy - half);
        ctx.quadraticCurveTo(cx - bulge * 0.35, cy, cx + bulge, cy + half);
      } else {
        ctx.moveTo(cx, cy - half);
        ctx.quadraticCurveTo(cx + bulge * 1.4, cy, cx, cy + half);
        ctx.quadraticCurveTo(cx - bulge * 1.4, cy, cx, cy - half);
        ctx.closePath();
      }
      ctx.stroke();
      ctx.restore();
    },

    /** 高可见度光路：主线 + 中途箭头 */
    ray(x1, y1, x2, y2, opts = {}) {
      const color = safeColor(opts.stroke, T.accent);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = num(opts.opacity, 0.95);
      ctx.lineWidth = Math.max(1.4, num(opts.width, 2));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(num(x1, 0), num(y1, 0));
      ctx.lineTo(num(x2, 0), num(y2, 0));
      ctx.stroke();
      ctx.restore();
      if (opts.arrow !== false) {
        const t = num(opts.arrowAt, 0.58);
        const ax = num(x1, 0) + (num(x2, 0) - num(x1, 0)) * t;
        const ay = num(y1, 0) + (num(y2, 0) - num(y1, 0)) * t;
        arrowHead(ax, ay, Math.atan2(num(y2, 0) - num(y1, 0), num(x2, 0) - num(x1, 0)), color, 9);
      }
    },

    /** 正弦波形 */
    wave(x, y, opts = {}) {
      const x0 = num(x, 0);
      const y0 = num(y, 0);
      const len = num(opts.length, 320);
      const amp = num(opts.amp, 40);
      const cycles = Math.max(0.5, num(opts.cycles, 2));
      const color = safeColor(opts.stroke, T.accent);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.4, num(opts.width, 2.2));
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 160; i += 1) {
        const px = x0 + (len * i) / 160;
        const py = y0 - amp * Math.sin((Math.PI * 2 * cycles * i) / 160);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    },

    axes(opts = {}) {
      const { width, height } = api;
      const ox = num(opts.originX, width / 2);
      const oy = num(opts.originY, height / 2);
      this.dashedLine(ox + 4, 8, ox + 4, height - 8, { stroke: T.line, opacity: 0.6 }); // 右移 4px 给 Y 轴刻度腾位
      this.dashedLine(8, oy, width - 14, oy, { stroke: T.line, opacity: 0.6 }); // 末端内缩，避开刻度/箭头
      return { ox, oy };
    },
    grid(step, opts = {}) {
      const { width, height } = api;
      const gap = Math.max(8, num(step, 40));
      ctx.save();
      ctx.strokeStyle = safeColor(opts.stroke, T.grid);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= width; x += gap) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 0; y <= height; y += gap) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
      ctx.restore();
    },
    polyline(points, opts = {}) {
      if (!Array.isArray(points) || points.length < 2) return;
      const o = base(opts);
      apply(o);
      ctx.beginPath();
      ctx.moveTo(num(points[0].x, 0), num(points[0].y, 0));
      for (let i = 1; i < points.length; i += 1) ctx.lineTo(num(points[i].x, 0), num(points[i].y, 0));
      ctx.stroke();
      ctx.restore();
    },
    curve(points, opts = {}) {
      if (!Array.isArray(points) || points.length < 2) return;
      const o = base(opts);
      apply(o);
      ctx.beginPath();
      ctx.moveTo(num(points[0].x, 0), num(points[0].y, 0));
      for (let i = 1; i < points.length - 1; i += 1) {
        const mx = (num(points[i].x, 0) + num(points[i + 1].x, 0)) / 2;
        const my = (num(points[i].y, 0) + num(points[i + 1].y, 0)) / 2;
        ctx.quadraticCurveTo(num(points[i].x, 0), num(points[i].y, 0), mx, my);
      }
      const last = points[points.length - 1];
      ctx.lineTo(num(last.x, 0), num(last.y, 0));
      ctx.stroke();
      ctx.restore();
    },
  };

  // 兼容旧名 capsule → pill
  prims.capsule = function capsuleAlias(...args) {
    return prims.pill.apply(safe, args);
  };

  const safe = {};
  for (const [key, fn] of Object.entries(prims)) {
    safe[key] = function guarded(...args) {
      try {
        return fn.apply(safe, args);
      } catch {
        try {
          ctx.restore();
        } catch {
          /* ignore */
        }
        return undefined;
      }
    };
  }
  // draw.text 是 label 的别名：不同模型对"画文字"的命名习惯不同，统一收口
  safe.text = safe.label;
  return safe;
}

function normalizeDash(d) {
  if (d === true) return [6, 6];
  if (typeof d === 'number' && Number.isFinite(d) && d > 0) return [d, d];
  if (Array.isArray(d)) {
    const arr = d.filter((n) => Number.isFinite(n) && n >= 0);
    return arr.length ? arr : null;
  }
  return null;
}

export function makeProgrammableState(model) {
  const params = {};
  (model.data.controls || []).forEach((c) => {
    const key = c.key || c.id;
    params[key] = c.default !== undefined ? c.default : c.type === 'slider' ? c.min : '';
  });
  return { params, mode: '' };
}

export default function ProgrammableStage({ model, state }) {
  const canvasRef = React.useRef(null);
  const rafRef = React.useRef(0);
  const errRef = React.useRef({ count: 0, message: '' });
  const shownErrRef = React.useRef(false);
  const dispRef = React.useRef(0);
  const [telemetry, setTelemetry] = React.useState({ values: [], formula: model.data.formula || '', note: '', warn: false });
  const [scriptError, setScriptError] = React.useState('');

  const params = state.params || {};

  // 遥测：参数变化时重算（不需要每帧）
  React.useEffect(() => {
    let fn;
    try {
      fn = compileTelemetry(model.data.telemetryScript);
    } catch (e) {
      setScriptError(e.message);
      return;
    }
    try {
      const out = fn(params) || {};
      const values = Array.isArray(out.values) ? out.values.slice(0, 4) : [];
      setTelemetry({
        values: values.map((v) => ({ label: String(v.label || ''), value: v.value, unit: v.unit || '' })),
        formula: out.formula || model.data.formula || '',
        note: out.note || '',
        warn: !!out.warn,
      });
    } catch (e) {
      errRef.current = { count: errRef.current.count + 1, message: e.message };
      setScriptError(`遥测脚本异常：${e.message}`);
      setTelemetry({ values: [], formula: model.data.formula || '', note: '', warn: false });
    }
  }, [model, params]);

  // 绘制：60fps
  React.useEffect(() => {
    let drawFn;
    try {
      drawFn = compileDraw(model.data.drawScript);
    } catch (e) {
      setScriptError(e.message);
      return undefined;
    }

    let alive = true;
    const loop = () => {
      if (!alive) return;
      const canvas = canvasRef.current;
      if (!canvas) {
        rafRef.current = requestAnimationFrame(loop);
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      const cw = rect.width;
      const ch = rect.height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // 帧级状态隔离：脚本可能直接操作 ctx（甚至 save 后不 restore），
      // 每帧开头强制归零，杜绝 textAlign / textBaseline / alpha / dash / shadow 跨帧污染。
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.setLineDash([]);
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.lineWidth = 1;
      ctx.clearRect(0, 0, cw, ch);

      const api = {
        width: cw,
        height: ch,
        params,
        theme: themeOf(canvas),
        draw: null,
      };
      api.draw = makeDraw(ctx, api);
      try {
        api.draw.reset();
      } catch {
        /* ignore */
      }

      try {
        drawFn(ctx, api);
        errRef.current.count = 0;
        // 恢复后清掉提示，避免一次性抖动长期挂横幅
        if (shownErrRef.current) {
          shownErrRef.current = false;
          setScriptError('');
        }
      } catch (e) {
        errRef.current.count += 1;
        if (errRef.current.count === 1) {
          shownErrRef.current = true;
          setScriptError(`绘制脚本异常：${e.message}`);
          ctx.clearRect(0, 0, cw, ch);
          try {
            api.draw.label('绘制脚本异常，已停止渲染', cw / 2, ch / 2, { color: api.theme.danger, size: 16 });
          } catch {
            /* ignore */
          }
        }
        if (errRef.current.count > 3) return; // 连续出错就停，避免刷屏
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(rafRef.current);
    };
  }, [model, params]);

  return (
    <div className="flex h-full min-h-0">
      <div className="relative min-h-0 min-w-0 flex-1">
        <canvas ref={canvasRef} className="h-full w-full" style={{ display: 'block' }} aria-label="可编程实验画布" />
        {scriptError && (
          <div className="absolute left-6 top-5 rounded-xl px-4 py-2 text-[13px]" style={{ background: 'var(--surface)', border: '1px solid var(--warn-line)', color: 'var(--warn)' }}>
            {scriptError}
          </div>
        )}
      </div>

      <div data-telemetry-rail className="flex w-[404px] shrink-0 flex-col px-8 py-7" style={{ borderLeft: '1px solid var(--hairline)' }}>
        <div className="label-xs">{model.data.formulaNote || '关系式'}</div>
        <div className="num mt-2 text-[22px] font-medium leading-tight" style={{ color: 'var(--ink)' }}>
          {telemetry.formula}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4">
          {telemetry.values.map((v, i) => (
            <div key={i}>
              <div className="text-[13px]" style={{ color: 'var(--ink-3)' }}>
                {v.label}
              </div>
              {/* 文本型指标字号固定：常态 / 高亮 / 临界只改颜色，避免拖动时排版跳动 */}
              <div
                className="num mt-1 font-semibold"
                data-telemetry-value
                style={{
                  fontSize: 26,
                  lineHeight: '1.15',
                  fontVariantNumeric: 'tabular-nums',
                  color: telemetry.warn ? 'var(--warn)' : 'var(--ink)',
                }}
              >
                {String(v.value)}
                {v.unit === '°' ? (
                  <span style={{ fontSize: 15, verticalAlign: 'super', lineHeight: 0, color: 'var(--ink-3)', marginLeft: 1 }}>°</span>
                ) : (
                  <span className="ml-1 text-[13px] font-normal" style={{ color: 'var(--ink-3)' }}>
                    {v.unit}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-auto">
          <div className="lw-collapse" data-open={telemetry.warn ? 'true' : 'false'}>
            <div className="lw-collapse-inner">
          {telemetry.warn && (
            <div className="rounded-2xl px-5 py-4" style={{ background: 'var(--warn-weak)', border: '1px solid var(--warn-line)' }}>
              <div className="label-xs" style={{ color: 'var(--warn)' }}>
                临界状态
              </div>
              <p className="clamp-2 mt-2 text-[14px] leading-[1.55]" style={{ color: 'var(--ink-2)' }}>
                {telemetry.note || '已越过临界条件'}
              </p>
            </div>
          )}
            </div>
          </div>
        </div>
        <RailFooter />
      </div>
    </div>
  );
}

export function ProgrammableControls({ model, state, setState }) {
  const controls = model.data.controls || [];
  const params = state.params || {};
  const setParam = (key, value) => setState((s) => ({ ...s, params: { ...(s.params || {}), [key]: value } }));

  return (
    <div className="flex h-full w-full flex-nowrap items-center gap-6 overflow-hidden">
      {controls.map((c) => {
        const key = c.key || c.id;
        const val = params[key];
        if (c.type === 'select') {
          return (
            <div key={c.id} className="seg shrink-0" role="group" aria-label={c.label}>
              {(c.options || []).map((o) => (
                <button key={o.value} data-active={String(val) === String(o.value)} onClick={() => setParam(key, o.value)}>
                  {o.label}
                </button>
              ))}
            </div>
          );
        }
        const min = c.min == null ? 0 : c.min;
        const max = c.max == null ? 100 : c.max;
        const num = Number(val);
        const pct = max > min ? ((Math.min(max, Math.max(min, num)) - min) / (max - min)) * 100 : 0;
        return (
          <div key={c.id} className="flex min-w-0 flex-1 items-center gap-5">
            <div className="flex shrink-0 flex-col gap-1">
              <span className="label-xs">{c.label}</span>
              <span className="num text-[22px] font-medium" style={{ color: 'var(--ink)' }}>
                {Number.isFinite(num) ? (Number.isInteger(c.step) ? num.toFixed(0) : num.toFixed(1)) : '—'}
                <span className="ml-1 text-[13px]" style={{ color: 'var(--ink-3)' }}>
                  {c.unit}
                </span>
              </span>
            </div>
            <div className="lw-slider min-w-0 flex-1">
              <div className="lw-slider__track">
                <div className="lw-slider__fill" style={{ width: `${pct}%` }} />
              </div>
              <input
                type="range"
                min={min}
                max={max}
                step={c.step || 1}
                value={Number.isFinite(num) ? num : min}
                aria-label={c.label}
                onChange={(e) => setParam(key, Number(e.target.value))}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
