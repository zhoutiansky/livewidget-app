import React from 'react';

/**
 * 「正在生成」浮层 · 流体光球（Iridescent Orb）
 *
 * 视觉核心是一颗 108px 的 CSS 光球，材质按主题切换：
 *   浅色 = 珠光液态玻璃（珍珠白球底 + 低饱和虹彩 conic-gradient 沿内壁旋转 + 镜面高光）
 *   深色 = 深空黑曜石（#0B0F19 球底 + 洋红/紫罗兰/靛蓝柔焦色环 + 深色 inset 压出球感）
 * 球心 GENERATING 用渐变裁字做微光扫过（Shimmer）。
 *
 * 进度模型与上一版一致：接口是一次性 POST，没有 SSE 阶段推送，
 * 因此按真实耗时渐近推进（前 3 步 0~82%，第 4 步停在 96% 等返回），返回即淡出。
 */

const STEPS = ['解析学科模型', '构建交互参数', '校验画布与防碰撞', '渲染动态舞台'];

export default function GenerationOverlay({ prompt, anchorLabel, leaving = false, onCancel }) {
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
        background: 'rgba(15,23,42,0.28)',
        backdropFilter: 'blur(7px) saturate(0.92)',
        WebkitBackdropFilter: 'blur(7px) saturate(0.92)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="正在生成互动教具"
    >
      <div
        className="lw-overlay-card"
        style={{
          width: 600,
          padding: '40px 44px 30px',
          borderRadius: 26,
          background: 'var(--surface)',
          boxShadow: 'var(--shadow-popover)',
          border: '1px solid var(--hairline)',
          textAlign: 'center',
        }}
      >
        {/* 光球 */}
        <div className="lw-orb" data-orb aria-hidden="true">
          <span className="lw-orb-halo" />
          <span className="lw-orb-cast" />
          <span className="lw-orb-sphere">
            <span className="lw-orb-iris" />
            <span className="lw-orb-iris lw-orb-iris--b" />
            <span className="lw-orb-tint" />
            <span className="lw-orb-vignette" />
            <span className="lw-orb-rim" />
            <span className="lw-orb-specular" />
          </span>
          <span className="lw-orb-text">Generating</span>
        </div>

        <div
          style={{
            marginTop: 22,
            fontSize: 11,
            letterSpacing: '0.24em',
            fontWeight: 600,
            color: 'var(--ink-3)',
            textTransform: 'uppercase',
          }}
        >
          Generating live widget
        </div>

        <div
          data-generation-prompt
          style={{
            marginTop: 12,
            fontSize: 20,
            lineHeight: 1.5,
            fontWeight: 600,
            color: 'var(--ink)',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {prompt || '正在理解你的教学意图'}
        </div>

        <div style={{ marginTop: 6, fontSize: 13, color: 'var(--ink-3)' }}>
          {anchorLabel && anchorLabel !== '自动识别' ? `课标锚点 · ${anchorLabel}` : '自动识别学段与学科'}
          {deep ? ' · 正在深度推演并校验画布布局…' : ''}
        </div>

        {/* 4 步：仅高亮当前 + 已完成勾选 */}
        <div
          className="flex items-center justify-center"
          data-generation-steps
          style={{ marginTop: 26, gap: 6, flexWrap: 'nowrap' }}
        >
          {STEPS.map((label, i) => {
            const state = i < idx ? 'done' : i === idx ? 'active' : 'idle';
            return (
              <React.Fragment key={label}>
                {i > 0 && <span aria-hidden="true" style={{ width: 14, height: 1, background: 'var(--hairline)', flexShrink: 0 }} />}
                <span
                  data-step={i}
                  data-state={state}
                  className={state === 'active' ? 'lw-step-active' : ''}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    height: 30,
                    padding: '0 10px',
                    borderRadius: 999,
                    fontSize: 13,
                    lineHeight: 1,
                    whiteSpace: 'nowrap',
                    color: state === 'active' ? 'var(--accent)' : state === 'done' ? 'var(--ink-2)' : 'var(--ink-3)',
                    background: state === 'active' ? 'var(--accent-weak)' : 'transparent',
                    fontWeight: state === 'active' ? 600 : 500,
                    transition: 'color 240ms var(--ease-ios), background 240ms var(--ease-ios)',
                  }}
                >
                  {state === 'done' ? (
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
                      <path d="M3.4 8.6L6.4 11.5L12.7 4.9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 999,
                        flexShrink: 0,
                        background: state === 'active' ? 'var(--accent)' : 'var(--track)',
                        boxShadow: state === 'active' ? '0 0 0 3px var(--accent-weak)' : 'none',
                      }}
                    />
                  )}
                  {label}
                </span>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex items-center justify-between" style={{ marginTop: 26, paddingTop: 18, borderTop: '1px solid var(--hairline)' }}>
          <span className="lw-timer" style={{ fontSize: 14, color: 'var(--ink-2)' }} data-generation-timer>
            {mm}:{ss} · 已完成 {Math.round(progress)}%
          </span>
          <button
            type="button"
            onClick={onCancel}
            data-cancel-generation
            className="lw-press"
            style={{
              height: 40,
              padding: '0 20px',
              borderRadius: 999,
              fontSize: 14,
              fontWeight: 500,
              color: 'var(--ink-2)',
              background: 'var(--surface-2)',
              border: '1px solid var(--hairline)',
            }}
          >
            取消生成
          </button>
        </div>
      </div>
    </div>
  );
}
