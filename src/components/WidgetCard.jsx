import React from 'react';
import CoverArt from './CoverArt.jsx';

/**
 * 教具卡（首页 / 我的教具库 / 全学科广场 共用）
 *
 *  - 342×266：与设计稿完全一致，封面 310×138
 *  - 有 2x 真实裁切图时用图片（首页 4 张）；否则按 data.kind 画矢量语义图形
 *  - actions：右上角悬停操作（重命名 / 删除），只在教具库出现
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
  width = 342,
  height = 266,
  testId,
  dataAttrs = {},
}) {
  const [hover, setHover] = React.useState(false);
  /* 优先用真实缩略图（生成时抓帧），其次静态封面，最后回退结构矢量图 */
  const coverSrc = thumb || (coverKey ? `/covers/${coverKey}${theme === 'board' ? '-dark' : ''}.webp` : undefined);
  const [imgOk, setImgOk] = React.useState(true);
  React.useEffect(() => {
    setImgOk(true);
  }, [coverSrc]);

  return (
    <div
      className="lw-showcase relative overflow-hidden"
      style={{ width, height }}
      data-accent={accent}
      data-widget-card={testId || true}
      {...dataAttrs}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        type="button"
        onClick={onOpen}
        className="absolute inset-0 text-left"
        style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer' }}
        aria-label={`打开 ${title}`}
      >
        <span
          className="absolute flex items-center justify-center overflow-hidden"
          style={{ left: 15, top: 15, width: 310, height: 138, borderRadius: 12, background: 'var(--subtle)', color: 'var(--accent)' }}
        >
          {coverSrc && imgOk ? (
            <img
              src={coverSrc}
              alt=""
              width={310}
              height={138}
              onError={() => setImgOk(false)}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            <CoverArt kind={kind} />
          )}
        </span>

        <span className="absolute flex items-center gap-2" style={{ left: 23, top: 174, fontSize: 14, lineHeight: 1.5, fontWeight: 500, color: 'var(--accent)' }}>
          {subject}
          {badge ? (
            <span style={{ padding: '1px 7px', borderRadius: 999, background: 'var(--fill)', color: 'var(--ink-3)', fontSize: 12, fontWeight: 500 }}>{badge}</span>
          ) : null}
        </span>

        <span
          className="absolute"
          style={{ left: 23, right: 20, top: 203, fontSize: 20, lineHeight: 1.5, fontWeight: 500, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
        >
          {title}
        </span>

        {footnote ? (
          <span className="absolute" style={{ left: 23, top: 235, fontSize: 13, lineHeight: 1.4, color: 'var(--ink-3)' }}>
            {footnote}
          </span>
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
