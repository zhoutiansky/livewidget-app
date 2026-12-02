import React from 'react';

/**
 * 「正在生成」浮层 · 彗星流光环（Comet Arc）
 *
 * 信息层级只保留 3 层：
 *   ① 88px 彗星流光环（环心内嵌等宽秒表）
 *   ② 单行阶段文案 + 4 颗进度微点 + 单行截断的意图
 *   ③ 居中「取消生成」
 *
 * 环的机制：底层细轨 + conic-gradient 流光弧（径向 mask 挖出 2px 锐利环）
 * + 同频旋转的高亮领航点 + 模糊外晕层；全部 1.6s linear infinite，纯 CSS 合成层，60fps。
 * 接口仍是一次性 POST（无 SSE），阶段按真实耗时渐近推进。
 */

const PHASES = ['解析学科模型…', '构建交互参数…', '校验画布防碰撞…', '渲染动态舞台…'];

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

  return (
    <div
      data-generation-overlay
      data-leaving={leaving ? 'true' : 'false'}
      className="lw-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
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
        {/* ① 彗星流光环 + 环心秒表 */}
        <div className="lw-comet" data-comet aria-hidden="true">
          <span className="lw-comet-glow" />
          <span className="lw-comet-track" />
          <span className="lw-comet-arc" />
          <span className="lw-comet-headwrap">
            <span className="lw-comet-head" />
          </span>
          <span className="lw-comet-time lw-timer" data-generation-timer>
            {mm}:{ss}
          </span>
        </div>

        {/* ② 阶段 + 微点 + 意图 */}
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

        {/* ③ 出口 */}
        <button type="button" onClick={onCancel} data-cancel-generation className="lw-press lw-gen-cancel">
          取消生成
        </button>
      </div>
    </div>
  );
}
