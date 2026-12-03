import React from 'react';
import CoverArt from './CoverArt.jsx';

/**
 * 教具卡（首页 / 我的教具库 / 全学科广场 共用）
 *
 * 流式布局：宽度跟网格走（100%），封面按 310 : 138 固定宽高比等比缩放；
 * 字号、内边距、间距全部固定像素 —— 屏幕变宽只拉宽卡片，不缩放文字。
 */
export default function WidgetCard({
  title,
  subject,
  kind = 'timeline',
  accent = 'inkTeal',
  coverKey,
  thumb,
  theme = 'paper',
  footnote,
  badge,
  onOpen,
  actions,
  testId,
  dataAttrs = {},
}) {
  const [hover, setHover] = React.useState(false);
  const coverSrc = thumb || (coverKey ? `/covers/${coverKey}${theme === 'board' ? '-dark' : ''}.webp` : undefined);
  const [imgOk, setImgOk] = React.useState(true);
  React.useEffect(() => {
    setImgOk(true);
  }, [coverSrc]);

  return (
    <div
      className="lw-showcase relative min-w-0 overflow-hidden"
      style={{ width: '100%', padding: '15px 15px 16px' }}
      data-accent={accent}
      data-widget-card={testId || true}
      {...dataAttrs}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        type="button"
        onClick={onOpen}
        className="block w-full text-left"
        style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
        aria-label={`打开 ${title}`}
      >
        <span
          className="flex items-center justify-center overflow-hidden"
          data-widget-cover
          style={{
            display: 'flex',
            width: '100%',
            aspectRatio: '310 / 138',
            borderRadius: 12,
            background: 'var(--subtle)',
            color: 'var(--accent)',
          }}
        >
          {coverSrc && imgOk ? (
            <img
              src={coverSrc}
              alt=""
              onError={() => setImgOk(false)}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            <CoverArt kind={kind} />
          )}
        </span>

        <span className="flex items-center gap-2" style={{ marginTop: 20, fontSize: 14, lineHeight: 1.5, fontWeight: 500, color: 'var(--accent)' }}>
          {subject}
          {badge ? (
            <span style={{ padding: '1px 7px', borderRadius: 999, background: 'var(--fill)', color: 'var(--ink-3)', fontSize: 12, fontWeight: 500 }}>{badge}</span>
          ) : null}
        </span>

        <span
          style={{
            display: 'block',
            marginTop: 6,
            fontSize: 20,
            lineHeight: 1.5,
            fontWeight: 500,
            color: 'var(--ink)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {title}
        </span>

        {footnote ? (
          <span style={{ display: 'block', marginTop: 4, fontSize: 13, lineHeight: 1.4, color: 'var(--ink-3)' }}>{footnote}</span>
        ) : null}
      </button>

      {actions ? (
        <div
          className="absolute flex items-center gap-1 transition-opacity"
          style={{ right: 12, top: 12, opacity: hover ? 1 : 0, pointerEvents: hover ? 'auto' : 'none' }}
        >
          {actions}
        </div>
      ) : null}
    </div>
  );
}
