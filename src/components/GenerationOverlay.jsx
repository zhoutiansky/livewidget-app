import React from 'react';
import { createPortal } from 'react-dom';

/**
 * 「正在生成」浮层 · 单层 SVG 渐变弧环
 *
 * 只保留 3 层信息：弧环内嵌秒表 / 单行阶段 + 微点 + 单行意图 / 取消生成。
 *
 * 弧环不用任何 blur 外晕层（那会在浅色下产生"和主体脱节的灰投影"），
 * 而是把渐变直接画在一条 SVG 弧线上：stroke 2.5px、圆头、品牌靛蓝→紫蓝→透明，
 * 靠 global 旋转 + stroke-dasharray 呼吸伸缩表达"系统级加载环"的锐利感；
 * 深色模式只在路径本体加 drop-shadow，让光晕与弧线融成一体。
 */

const PHASES = ['解析学科模型…', '构建交互参数…', '校验画布防碰撞…', '渲染动态舞台…'];

const CX = 44;
const CY = 44;
const R = 41;
const SWEEP = 268;
const polar = (deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [CX + R * Math.cos(a), CY + R * Math.sin(a)];
};
const [AX, AY] = polar(0);
const [BX, BY] = polar(SWEEP);
const ARC_D = `M ${AX.toFixed(2)} ${AY.toFixed(2)} A ${R} ${R} 0 1 1 ${BX.toFixed(2)} ${BY.toFixed(2)}`;

export default function GenerationOverlay({ prompt, leaving = false, onCancel }) {
  const [t, setT] = React.useState(0);
  const startedAt = React.useRef(Date.now());

  React.useEffect(() => {
    let raf = 0;
    const loop = () => {
      setT((Date.now() - startedAt.current) / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const progress = Math.min(96, 96 * (1 - Math.exp(-t / 8)));
  const idx = progress < 18 ? 0 : progress < 50 ? 1 : progress < 82 ? 2 : 3;
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(Math.floor(t % 60)).padStart(2, '0');
  const deep = t >= 18;

  const overlay = (
    <div
      data-generation-overlay
      data-leaving={leaving ? 'true' : 'false'}
      className="lw-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(15,23,42,0.24)',
        backdropFilter: 'blur(7px) saturate(0.94)',
        WebkitBackdropFilter: 'blur(7px) saturate(0.94)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="正在生成互动教具"
    >
      <div
        className="lw-overlay-card lw-gen-card"
        style={{
          width: 388,
          padding: '36px 32px 28px',
          borderRadius: 24,
          background: 'var(--gen-card-bg)',
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          boxShadow: 'var(--gen-card-shadow)',
          border: '1px solid var(--hairline)',
          textAlign: 'center',
          overflow: 'visible',
        }}
      >
        <div className="lw-arc" data-comet aria-hidden="true">
          <svg width="88" height="88" viewBox="0 0 88 88" style={{ display: 'block', overflow: 'visible' }}>
            <defs>
              {/* 渐变沿"弧头 → 弧尾"的弦对齐（userSpaceOnUse），
                  否则 objectBoundingBox 的对角渐变会把最亮的颜色放到弧尾，视觉上头重脚轻 */}
              <linearGradient id="lw-arc-grad" gradientUnits="userSpaceOnUse" x1={AX} y1={AY} x2={BX} y2={BY}>
                <stop offset="0%" stopColor="var(--arc-head)" />
                <stop offset="52%" stopColor="var(--arc-mid)" />
                <stop offset="88%" stopColor="var(--arc-tail)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--arc-tail)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <circle cx={CX} cy={CY} r={R} fill="none" stroke="var(--comet-track)" strokeWidth="1.5" />
            <g className="lw-arc-rotor">
              <path d={ARC_D} fill="none" stroke="url(#lw-arc-grad)" strokeWidth="2.5" strokeLinecap="round" className="lw-arc-path" />
            </g>
          </svg>
          <span className="lw-arc-time lw-timer" data-generation-timer>
            {mm}:{ss}
          </span>
        </div>

        <div className="lw-gen-phase" data-gen-phase={idx}>
          <span key={idx} className="lw-gen-phase-text">
            {PHASES[idx]}
          </span>
        </div>

        <div className="lw-gen-dots" data-generation-steps aria-hidden="true">
          {PHASES.map((_, i) => {
            const state = i < idx ? 'done' : i === idx ? 'active' : 'idle';
            return <span key={i} data-step={i} data-state={state} className={state === 'active' ? 'lw-dot-active' : ''} />;
          })}
        </div>

        <div className="lw-gen-prompt" title={prompt}>
          {prompt || '描述一个教学想法'}
        </div>
        {deep ? <div className="lw-gen-hint">正在深度推演并校验画布布局…</div> : null}

        <button type="button" onClick={onCancel} data-cancel-generation className="lw-press lw-gen-cancel">
          取消生成
        </button>
      </div>
    </div>
  );

  /* 挂到 body：父容器若有 transform/filter/overflow 会形成层叠上下文，z-index 再大也压不过 VoiceDock */
  return typeof document === 'undefined' ? overlay : createPortal(overlay, document.body);
}
