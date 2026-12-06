import React from 'react';
import { RailFooter } from '../lib/railSlot.jsx';
import ProgrammableStage, { ProgrammableControls, makeProgrammableState } from './ProgrammableStage.jsx';

/**
 * InteractiveCanvasStage — 动态实验画布模板（物理 / 数学）
 *  - kind: refraction  光的折射 / 全反射（临界角告警）
 *  - kind: unitCircle  单位圆与三角函数（圆与正弦波联动）
 * 画布用 requestAnimationFrame + 缓动逼近目标值，保证拖动时 60fps 且数值不抖。
 *
 * 统一接口：makeInitialState(model) / Stage({model,state,setState}) / Controls(同)
 */

const PALETTE = {
  paper: {
    ink: '#18181b',
    ink2: '#52525b',
    ink3: '#8a8a93',
    surface: '#ffffff',
    stroke: 'rgba(15,23,42,0.18)',
    faint: 'rgba(15,23,42,0.07)',
    warn: '#b4622f',
    accents: {
      inkTeal: '#2f7670',
      indigo: '#5b5ce6',
      sage: '#3f8363',
      terracotta: '#c27246',
    },
  },
  board: {
    ink: '#f3f4f6',
    ink2: '#b7bbc3',
    ink3: '#797d86',
    surface: '#1d2026',
    stroke: 'rgba(255,255,255,0.24)',
    faint: 'rgba(255,255,255,0.08)',
    warn: '#e0a06a',
    accents: {
      inkTeal: '#5fada5',
      indigo: '#9a9bf7',
      sage: '#74b48f',
      terracotta: '#db9268',
    },
  },
};

function themeOf(el) {
  const host = el && el.closest ? el.closest('[data-theme]') : null;
  const theme = (host && host.dataset.theme) || 'paper';
  const accent = (host && host.dataset.accent) || 'indigo';
  const p = PALETTE[theme] || PALETTE.paper;
  return { theme, palette: p, accent: p.accents[accent] || p.accents.indigo };
}

export function makeInitialState(model) {
  if (model.data.kind === 'programmable') return makeProgrammableState(model);

  const c = model.data.controls && model.data.controls[0];
  const safeDefault = c && Number.isFinite(Number(c.default)) ? Number(c.default) : 35;
  return {
    angle: safeDefault,
    mode: (model.data.modes && model.data.modes[0] && model.data.modes[0].id) || '',
    displayed: safeDefault,
  };
}

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

const clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));

/** 安全读数：NaN/Infinity 一律降级，超大值显示 ∞ 而不是科学计数法 */
function fmt(v, digits = 2) {
  if (!Number.isFinite(v)) return '∞';
  if (Math.abs(v) >= 1e6) return '∞';
  return v.toFixed(digits);
}

function refractionPhysics(angleDeg, mode) {
  const air2water = mode !== 'water2air';
  const n1 = air2water ? 1.0 : 1.33;
  const n2 = air2water ? 1.33 : 1.0;
  const deg = clamp(Number(angleDeg), 0, 89.5);
  const t1 = deg * D2R;
  // 越界保护：n1/n2 可能产生 sinθ₂ > 1（全反射），也可能因脏数据为 NaN
  const raw = (n1 / n2) * Math.sin(t1);
  const sinT2 = Number.isFinite(raw) ? Math.min(1, Math.max(-1, raw)) : 0;
  const tir = raw > 1;
  const theta2 = tir ? null : Math.asin(sinT2) * R2D;
  const critical = n1 > n2 ? Math.asin(clamp(n2 / n1, -1, 1)) * R2D : null;
  return { n1, n2, theta2, tir, critical, air2water, deg };
}

function arcBetween(ctx, cx, cy, r, a0, a1) {
  let d = a1 - a0;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a0 + d, d < 0);
  ctx.stroke();
}

function drawRefraction(ctx, w, h, degInput, mode, theme) {
  const p = PALETTE[theme.theme] || PALETTE.paper;
  const A = theme.accent;
  const ph = refractionPhysics(degInput, mode);
  const deg = ph.deg;
  const cx = w * 0.5;
  const y0 = h * 0.54;
  const L = Math.min(w * 0.3, h * 0.72);
  // +1：空气→水，入射在上、透射向下；-1：水→空气，入射在下、透射向上
  const dir = ph.air2water ? 1 : -1;

  ctx.clearRect(0, 0, w, h);

  // 介质底色：水始终在界面下方
  ctx.fillStyle = theme.theme === 'board' ? 'rgba(95,173,165,0.07)' : 'rgba(47,118,112,0.05)';
  ctx.fillRect(0, y0, w, h - y0);

  // 分界面
  ctx.strokeStyle = p.stroke;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.04, y0);
  ctx.lineTo(w * 0.96, y0);
  ctx.stroke();

  // 法线
  ctx.save();
  ctx.setLineDash([5, 7]);
  ctx.strokeStyle = p.ink3;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, y0 - L * 1.04);
  ctx.lineTo(cx, y0 + L * 1.04);
  ctx.stroke();
  ctx.restore();

  const t1 = deg * D2R;
  const src = { x: cx - Math.sin(t1) * L, y: y0 - dir * Math.cos(t1) * L };
  const refl = { x: cx + Math.sin(t1) * L, y: y0 - dir * Math.cos(t1) * L };

  // 入射光线
  ctx.strokeStyle = A;
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(src.x, src.y);
  ctx.lineTo(cx, y0);
  ctx.stroke();
  arrow(ctx, { x: cx + (src.x - cx) * 0.55, y: y0 + (src.y - y0) * 0.55 }, Math.atan2(y0 - src.y, cx - src.x), A, 10);

  // 反射光线
  ctx.save();
  ctx.strokeStyle = ph.tir ? A : p.ink3;
  ctx.lineWidth = ph.tir ? 2.8 : 1.5;
  ctx.globalAlpha = ph.tir ? 1 : 0.6;
  if (!ph.tir) ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(cx, y0);
  ctx.lineTo(refl.x, refl.y);
  ctx.stroke();
  ctx.restore();

  // 折射光线
  if (!ph.tir) {
    const t2 = ph.theta2 * D2R;
    const out = { x: cx + Math.sin(t2) * L, y: y0 + dir * Math.cos(t2) * L };
    ctx.save();
    ctx.strokeStyle = A;
    ctx.lineWidth = 2.8;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(cx, y0);
    ctx.lineTo(out.x, out.y);
    ctx.stroke();
    ctx.restore();
    arrow(ctx, { x: cx + (out.x - cx) * 0.55, y: y0 + (out.y - y0) * 0.55 }, Math.atan2(out.y - y0, out.x - cx), A, 10);

    const aNorm2 = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    ctx.strokeStyle = p.ink3;
    ctx.lineWidth = 1;
    arcBetween(ctx, cx, y0, 64, aNorm2, Math.atan2(dir * Math.cos(t2), Math.sin(t2)));
    label(ctx, `θ₂ ${ph.theta2.toFixed(1)}°`, cx + Math.sin(t2 / 2) * 92, y0 + dir * Math.cos(t2 / 2) * 92, p.ink2, 13, null, 'center');
  }

  // θ₁ 弧与标注
  const aNorm = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
  ctx.strokeStyle = p.ink3;
  ctx.lineWidth = 1;
  arcBetween(ctx, cx, y0, 64, aNorm, Math.atan2(-dir * Math.cos(t1), -Math.sin(t1)));
  label(ctx, `θ₁ ${deg.toFixed(1)}°`, cx - Math.sin(t1 / 2) * 92, y0 - dir * Math.cos(t1 / 2) * 92, p.ink2, 13, null, 'center');

  // 临界角参考线（仅水→空气）
  if (ph.critical) {
    const tc = ph.critical * D2R;
    const end = { x: cx + Math.sin(tc) * L * 1.04, y: y0 + dir * Math.cos(tc) * L * 1.04 };
    ctx.save();
    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = p.warn;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, y0);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.restore();
    label(ctx, `临界角 ${ph.critical.toFixed(1)}°`, cx + Math.sin(tc) * L * 0.82, y0 + dir * Math.cos(tc) * L * 0.82 - dir * 16, p.warn, 13, null, 'center');
  }

  // 介质标签
  label(ctx, '空气  n = 1.00', w * 0.055, y0 - 22, p.ink3, 13.5);
  label(ctx, '水  n = 1.33', w * 0.055, y0 + 28, p.ink3, 13.5);

  // 全反射提示环
  if (ph.tir) {
    ctx.save();
    ctx.strokeStyle = p.warn;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, y0, 36 + Math.sin(Date.now() / 420) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawUnitCircle(ctx, w, h, degInput, mode, theme) {
  const p = PALETTE[theme.theme] || PALETTE.paper;
  const A = theme.accent;
  const deg = clamp(Number(degInput), 0, 360);
  const size = Math.min(w * 0.62, h * 0.78);
  const cx = w * 0.36;
  const cy = h * 0.44;
  const R = size * 0.42;
  const rad = deg * D2R;
  const px = cx + Math.cos(rad) * R;
  const py = cy - Math.sin(rad) * R;

  ctx.clearRect(0, 0, w, h);

  // 坐标轴
  ctx.strokeStyle = p.faint;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - R * 1.5, cy);
  ctx.lineTo(cx + R * 1.5, cy);
  ctx.moveTo(cx, cy - R * 1.4);
  ctx.lineTo(cx, cy + R * 1.4);
  ctx.stroke();

  // 单位圆
  ctx.strokeStyle = p.stroke;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();

  // 角度扇形
  ctx.fillStyle = A;
  ctx.globalAlpha = 0.09;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, R * 0.42, 0, -rad, true);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // 半径向量
  ctx.strokeStyle = A;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(px, py);
  ctx.stroke();

  // 投影虚线
  ctx.save();
  ctx.setLineDash([5, 6]);
  ctx.strokeStyle = p.ink3;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px, cy);
  ctx.moveTo(px, py);
  ctx.lineTo(cx, py);
  ctx.stroke();
  ctx.restore();

  // sin / cos 标注
  label(ctx, `sin ${Math.sin(rad).toFixed(2)}`, px + 12, (py + cy) / 2, p.ink2, 13);
  label(ctx, `cos ${Math.cos(rad).toFixed(2)}`, (px + cx) / 2, cy + 22, p.ink2, 13, null, 'center');

  // 点 P
  ctx.fillStyle = A;
  ctx.beginPath();
  ctx.arc(px, py, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.surface;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 角度弧
  ctx.strokeStyle = p.ink3;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.3, 0, -rad, true);
  ctx.stroke();
  const mid = -rad / 2;
  label(
    ctx,
    mode === 'rad' ? `${rad.toFixed(2)} rad` : `${deg.toFixed(0)}°`,
    cx + Math.cos(mid) * R * 0.46,
    cy + Math.sin(mid) * R * 0.46,
    A,
    13,
    null,
    'center',
  );

  // 正弦波带（联动）
  const waveX = w * 0.62;
  const waveW = w * 0.34;
  const waveH = h * 0.4;
  const waveY = h * 0.44;

  ctx.strokeStyle = p.faint;
  ctx.beginPath();
  ctx.moveTo(waveX, waveY);
  ctx.lineTo(waveX + waveW, waveY);
  ctx.stroke();

  ctx.strokeStyle = A;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i <= 180; i += 1) {
    const t = (i / 180) * Math.PI * 2;
    const x = waveX + (i / 180) * waveW;
    const y = waveY - Math.sin(t) * (waveH * 0.4);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // 播放头
  const headX = waveX + (rad / (Math.PI * 2)) * waveW;
  ctx.strokeStyle = p.ink3;
  ctx.setLineDash([3, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(headX, waveY - waveH * 0.46);
  ctx.lineTo(headX, waveY + waveH * 0.46);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = A;
  ctx.beginPath();
  ctx.arc(headX, waveY - Math.sin(rad) * waveH * 0.4, 4.5, 0, Math.PI * 2);
  ctx.fill();

  label(ctx, '0', waveX, waveY + 26, p.ink3, 12, null, 'center');
  label(ctx, '2π', waveX + waveW, waveY + 26, p.ink3, 12, null, 'center');
}

function arrow(ctx, at, angle, color, size) {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, size * 0.45);
  ctx.lineTo(-size, -size * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function label(ctx, text, x, y, color, size, overrideColor, align) {
  ctx.save();
  ctx.fillStyle = overrideColor || color;
  // 大屏可读性底线：任何画布标注不小于 14px
  ctx.font = `500 ${Math.max(14, size)}px Inter, "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function readoutValues(kind, deg, mode) {
  const d = clamp(Number(deg), 0, kind === 'unitCircle' ? 360 : 89.5);
  if (kind === 'refraction') {
    const ph = refractionPhysics(d, mode);
    return {
      theta1: fmt(d, 1),
      theta2: ph.tir ? '—' : fmt(ph.theta2, 1),
      n1: fmt(ph.n1, 2),
      n2: fmt(ph.n2, 2),
      critical: ph.critical === null ? '—' : fmt(ph.critical, 1),
    };
  }
  const rad = d * D2R;
  const cos = Math.cos(rad);
  const tan = Math.abs(cos) < 1e-9 ? Infinity : Math.tan(rad);
  return {
    sin: fmt(Math.sin(rad), 2),
    cos: fmt(cos, 2),
    tan: fmt(tan, 2),
    rad: fmt(rad, 2),
    deg: fmt(d, 0),
  };
}

export function Stage({ model, state }) {
  if (model.data.kind === 'programmable') return <ProgrammableStage model={model} state={state} />;
  return <CanvasBody model={model} state={state} />;
}

function CanvasBody({ model, state }) {
  const canvasRef = React.useRef(null);
  const wrapRef = React.useRef(null);
  const dispRef = React.useRef(state.displayed ?? state.angle ?? 0);
  const [tick, setTick] = React.useState(0);

  const kind = model.data.kind;

  React.useEffect(() => {
    let raf = 0;
    let alive = true;
    const loop = () => {
      if (!alive) return;
      const canvas = canvasRef.current;
      const el = dispRef.current;
      const rawTarget = Number(state.angle);
      const target = clamp(Number.isFinite(rawTarget) ? rawTarget : dispRef.current, 0, 360);
      const next = el + (target - el) * 0.22;
      const settled = Math.abs(target - next) < 0.005;
      dispRef.current = settled ? target : next;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const w = rect.width;
        const h = rect.height;
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const theme = themeOf(canvas);
        if (kind === 'refraction') drawRefraction(ctx, w, h, dispRef.current, state.mode, theme);
        else drawUnitCircle(ctx, w, h, dispRef.current, state.mode, theme);
      }
      if (!settled) raf = requestAnimationFrame(loop);
      else {
        setTick((t) => t + 1);
        raf = requestAnimationFrame(loop);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [kind, state.angle, state.mode]);

  const deg = dispRef.current;
  const values = readoutValues(kind, deg, state.mode);
  const ph = kind === 'refraction' ? refractionPhysics(deg, state.mode) : null;
  const norm = ((deg % 360) + 360) % 360;
  const nearTan = Math.min(Math.abs(norm - 90), Math.abs(norm - 270));
  /* 光学专属「全反射」胶囊：只有 refraction 且真的发生全反射时才出现；
     其他 kind（unitCircle / programmable）绝不渲染光学文案，其边界提示由右栏 critical 卡负责。 */
  const tirCapsule = kind === 'refraction' && ph && ph.tir ? { text: '全反射 · 折射光消失' } : null;
  /* warn 仅用于右栏临界卡的强调配色，与左上胶囊解耦 */
  const warn = kind === 'refraction' ? !!(ph && ph.tir) : nearTan < 8;
  const showCritical = !!model.data.critical && (kind === 'refraction' || nearTan < 14);

  return (
    <div className="flex h-full min-h-0">
      <div ref={wrapRef} className="relative min-w-0 flex-1">
        <canvas ref={canvasRef} className="h-full w-full" style={{ display: 'block' }} />
        {tirCapsule && (
          <div
            data-tir-capsule
            className="rise absolute left-7 top-6 flex items-center gap-3 rounded-2xl px-5 py-3"
            style={{ background: 'var(--surface)', border: '1px solid var(--hairline)', boxShadow: 'var(--shadow-float)' }}
          >
            <span className="warn-pulse h-2 w-2 rounded-full" style={{ background: 'var(--warn, #b4622f)' }} />
            <span className="text-[15px] font-medium" style={{ color: 'var(--warn, #b4622f)' }}>
              {tirCapsule.text}
            </span>
          </div>
        )}
      </div>

      <div
        data-telemetry-rail
        className="flex w-[404px] shrink-0 flex-col px-8 py-7"
        style={{ borderLeft: '1px solid var(--hairline)' }}
      >
        <div className="label-xs">{model.data.formulaNote || '关系式'}</div>
        <div className="num mt-3 text-[26px] font-medium leading-tight" style={{ color: 'var(--ink)' }}>
          {model.data.formula}
        </div>

        <div className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5">
          {(model.data.readouts || []).map((r) => (
            <div key={r.id}>
              <div className="text-[14px]" style={{ color: 'var(--ink-3)' }}>
                {r.label}
              </div>
              <div
                className="num mt-1 text-[34px] font-semibold leading-none"
                style={{ color: r.id === 'critical' && warn ? 'var(--warn, #b4622f)' : 'var(--ink)' }}
              >
                {values[r.id] ?? '—'}
                {values[r.id] !== '—' && (
                  <span className="ml-1 text-[14px] font-normal" style={{ color: 'var(--ink-3)' }}>
                    {r.unit}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-auto">
          <div className="lw-collapse" data-open={showCritical ? 'true' : 'false'}>
            <div className="lw-collapse-inner">
          {showCritical && (
            <div
              className="rounded-2xl px-5 py-4"
              style={{
                background: warn ? 'var(--warn-weak, rgba(180,98,47,0.09))' : 'var(--accent-weak)',
                border: `1px solid ${warn ? 'var(--warn-line, rgba(180,98,47,0.28))' : 'var(--accent-line)'}`,
              }}
            >
              <div className="flex items-baseline justify-between">
                <span className="label-xs" style={{ color: warn ? 'var(--warn, #b4622f)' : 'var(--accent)' }}>
                  {model.data.critical.label}
                </span>
                <span className="num text-[15px] font-medium" style={{ color: warn ? 'var(--warn, #b4622f)' : 'var(--accent)' }}>
                  {model.data.critical.value}°
                </span>
              </div>
              <p className="clamp-2 mt-2 text-[14px] leading-[1.55]" style={{ color: 'var(--ink-2)' }}>
                {model.data.critical.message}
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

export function Controls({ model, state, setState }) {
  if (model.data.kind === 'programmable') return <ProgrammableControls model={model} state={state} setState={setState} />;
  return <CanvasControls model={model} state={state} setState={setState} />;
}

function CanvasControls({ model, state, setState }) {
  const c = (model.data.controls && model.data.controls[0]) || null;
  const modes = model.data.modes || [];
  const min = c ? c.min : 0;
  const max = c ? c.max : 360;
  const raw = state.angle ?? (c ? c.default : 0);
  const value = clamp(Number(raw), min, max);
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const isInt = c ? Number.isInteger(c.step) : true;

  if (!c && !modes.length) return <div className="h-full w-full" />;

  return (
    <div className="flex h-full w-full flex-nowrap items-center gap-8 overflow-hidden">
      {c && (
        <div className="flex min-w-0 flex-1 items-center gap-6">
          <div className="flex shrink-0 flex-col gap-1">
            <span className="label-xs">{c.label}</span>
            <span className="num text-[24px] font-medium" style={{ color: 'var(--ink)' }}>
              {value.toFixed(isInt ? 0 : 1)}
              <span className="ml-1 text-[14px]" style={{ color: 'var(--ink-3)' }}>
                {c.unit}
              </span>
            </span>
          </div>
          <div className="lw-slider min-w-0 flex-1">
            <div className="lw-slider__track">
              <div className="lw-slider__fill" style={{ width: `${clamp(pct, 0, 100)}%` }} />
            </div>
            <input
              type="range"
              min={c.min}
              max={c.max}
              step={c.step || 1}
              value={value}
              aria-label={c.label}
              onChange={(e) => setState((s) => ({ ...s, angle: Number(e.target.value) }))}
            />
          </div>
        </div>
      )}

      {modes.length > 0 && (
        <div className="seg shrink-0" role="group" aria-label="模式切换">
          {modes.map((m) => (
            <button key={m.id} data-active={state.mode === m.id} onClick={() => setState((s) => ({ ...s, mode: m.id }))}>
              {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
