import React from 'react';

/**
 * 「正在生成」进度浮层（首页新建 / 教具页微调共用）
 *
 * 真实约束：`/api/generate` 是一次性 POST，没有 SSE 阶段推送。
 * 因此这里按**真实耗时**做平滑推进：前 3 步在 0~82% 区间铺开，第 4 步停在 96% 等返回，
 * 返回成功由 App 卸载本组件（带 240ms 淡出），绝不出现"转圈卡死"。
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

  // 渐近曲线：8s 到 ~63%，16s 到 ~86%，之后缓慢逼近 96%，永远不"到顶"
  const progress = Math.min(96, 96 * (1 - Math.exp(-t / 8)));
  const idx = progress < 18 ? 0 : progress < 50 ? 1 : progress < 82 ? 2 : 3;
  const R = 27;
  const C = 2 * Math.PI * R;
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
        background: 'rgba(15,23,42,0.26)',
        backdropFilter: 'blur(6px) saturate(0.9)',
        WebkitBackdropFilter: 'blur(6px) saturate(0.9)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="正在生成互动教具"
    >
      <div
        className="lw-overlay-card"
        style={{
          width: 600,
          padding: '34px 40px 28px',
          borderRadius: 24,
          background: 'radial-gradient(120% 72% at 50% 0%, var(--accent-weak) 0%, transparent 62%), var(--surface)',
          boxShadow: 'var(--shadow-popover)',
          border: '1px solid var(--hairline)',
          textAlign: 'center',
        }}
      >
        {/* 微光旋转进度环 */}
        <div style={{ position: 'relative', width: 72, height: 72, margin: '0 auto' }}>
          <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true" style={{ display: 'block' }}>
            <circle cx="36" cy="36" r={R} fill="none" stroke="var(--fill-strong)" strokeWidth="4" />
            <circle
              cx="36"
              cy="36"
              r={R}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={`${(C * progress) / 100} ${C}`}
              transform="rotate(-90 36 36)"
              style={{ transition: 'stroke-dasharray 160ms linear' }}
            />
          </svg>
          <svg
            className="lw-ring-halo"
            width="72"
            height="72"
            viewBox="0 0 72 72"
            aria-hidden="true"
            style={{ position: 'absolute', inset: 0 }}
          >
            <circle cx="36" cy="36" r={R - 7} fill="none" stroke="var(--accent-line)" strokeWidth="1.5" strokeDasharray="3 9" strokeLinecap="round" />
          </svg>
          <span
            className="lw-breathe"
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: -8,
              borderRadius: '50%',
              background: 'radial-gradient(circle, var(--accent-weak) 0%, transparent 68%)',
            }}
          />
        </div>

        <div
          style={{
            marginTop: 18,
            fontSize: 11,
            letterSpacing: '0.22em',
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
            marginTop: 10,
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

        {/* 4 步编译节点 */}
        <div style={{ marginTop: 26, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 4 }} data-generation-steps>
          {STEPS.map((label, i) => {
            const state = i < idx ? 'done' : i === idx ? 'active' : 'idle';
            return (
              <div key={label} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative' }}>
                {i > 0 && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      top: 13,
                      right: '50%',
                      width: '100%',
                      height: 1,
                      background: i <= idx ? 'var(--accent-line)' : 'var(--hairline)',
                      transform: 'translateX(-50%)',
                      zIndex: 0,
                    }}
                  />
                )}
                <span
                  data-step={i}
                  data-state={state}
                  className={state === 'active' ? 'lw-breathe-soft' : ''}
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    width: 26,
                    height: 26,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums',
                    color: state === 'idle' ? 'var(--ink-3)' : 'var(--accent)',
                    background: state === 'idle' ? 'var(--surface)' : 'var(--accent-weak)',
                    border: `1px solid ${state === 'idle' ? 'var(--hairline)' : 'var(--accent-line)'}`,
                  }}
                >
                  {state === 'done' ? (
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path d="M3.4 8.6L6.4 11.5L12.7 4.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    `0${i + 1}`
                  )}
                </span>
                <span
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    lineHeight: 1.4,
                    color: state === 'idle' ? 'var(--ink-3)' : 'var(--ink-2)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {label}
                </span>
              </div>
            );
          })}
        </div>

        {/* 底部：计时 + 取消 */}
        <div className="mt-7 flex items-center justify-between" style={{ marginTop: 26, paddingTop: 18, borderTop: '1px solid var(--hairline)' }}>
          <span className="lw-timer" style={{ fontSize: 14, color: 'var(--ink-2)' }} data-generation-timer>
            {mm}:{ss} · 已完成 {Math.round(progress)}%
          </span>
          <button
            type="button"
            onClick={onCancel}
            data-cancel-generation
            className="transition-transform active:scale-95"
            style={{
              height: 38,
              padding: '0 18px',
              borderRadius: 999,
              fontSize: 14,
              fontWeight: 500,
              color: 'var(--ink-2)',
              background: 'var(--surface)',
              border: '1px solid var(--hairline)',
              boxShadow: 'var(--shadow-dock-btn)',
            }}
          >
            取消生成
          </button>
        </div>
      </div>
    </div>
  );
}
