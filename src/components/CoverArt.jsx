import React from 'react';

/**
 * 卡片封面图形（矢量兜底 + 可被真实裁切图覆盖）
 *  - 首页 4 张卡有 2x 实拍裁切图，优先用图片；
 *  - 教具库 / 广场的卡片按 data.kind 取对应语义图形，保证任何数据都有干净封面。
 */
export default function CoverArt({ kind = 'timeline', width = 240, height = 86 }) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  };

  if (kind === 'timeline') {
    return (
      <svg width={width} height={height} viewBox="0 0 240 86" {...common} strokeWidth="2.2">
        <path d="M12 58C46 24 74 70 108 44C140 20 176 62 228 30" opacity="0.9" />
        <circle cx="12" cy="58" r="4" fill="currentColor" stroke="none" />
        <circle cx="76" cy="52" r="3.2" fill="currentColor" stroke="none" opacity="0.55" />
        <circle cx="142" cy="40" r="3.2" fill="currentColor" stroke="none" opacity="0.55" />
        <circle cx="228" cy="30" r="4" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  if (kind === 'syntax') {
    return (
      <svg width={width} height={height} viewBox="0 0 240 86" {...common} strokeWidth="2">
        <rect x="26" y="24" width="62" height="26" rx="7" opacity="0.28" fill="currentColor" stroke="none" />
        <rect x="96" y="24" width="52" height="26" rx="7" opacity="0.5" fill="currentColor" stroke="none" />
        <rect x="156" y="24" width="58" height="26" rx="7" opacity="0.22" fill="currentColor" stroke="none" />
        <path d="M57 50v14h72v-14" opacity="0.65" />
        <path d="M129 50v22h44" opacity="0.4" />
        <circle cx="173" cy="72" r="2.6" fill="currentColor" stroke="none" opacity="0.6" />
      </svg>
    );
  }

  if (kind === 'anatomy') {
    return (
      <svg width={width} height={height} viewBox="0 0 240 86" {...common} strokeWidth="2">
        <circle cx="120" cy="43" r="32" opacity="0.85" />
        <circle cx="112" cy="38" r="10" opacity="0.6" />
        <circle cx="136" cy="54" r="5" opacity="0.5" />
        <circle cx="132" cy="30" r="4" opacity="0.5" />
        <path d="M150 22L176 10" opacity="0.35" strokeDasharray="4 5" />
        <circle cx="176" cy="10" r="3" fill="currentColor" stroke="none" opacity="0.5" />
      </svg>
    );
  }

  if (kind === 'flow') {
    return (
      <svg width={width} height={height} viewBox="0 0 240 86" {...common} strokeWidth="2">
        <circle cx="120" cy="43" r="30" opacity="0.28" strokeDasharray="5 6" />
        <circle cx="120" cy="13" r="6" fill="currentColor" stroke="none" opacity="0.75" />
        <circle cx="146" cy="58" r="6" fill="currentColor" stroke="none" opacity="0.5" />
        <circle cx="94" cy="58" r="6" fill="currentColor" stroke="none" opacity="0.5" />
        <path d="M112 18l-10 34" opacity="0.4" />
        <path d="M128 18l10 34" opacity="0.4" />
      </svg>
    );
  }

  if (kind === 'unitCircle') {
    return (
      <svg width={width} height={height} viewBox="0 0 240 86" {...common} strokeWidth="2">
        <circle cx="120" cy="43" r="30" opacity="0.55" />
        <path d="M74 43H166" opacity="0.9" />
        <path d="M120 9V77" opacity="0.9" />
        <path d="M120 43L146 25" strokeWidth="2.4" />
        <circle cx="120" cy="43" r="3" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  // canvas / refraction / programmable 共用「光路 + 曲线」语义
  return (
    <svg width={width} height={height} viewBox="0 0 240 86" {...common} strokeWidth="2">
      <path d="M18 68L120 12" opacity="0.85" />
      <path d="M120 12L214 74" opacity="0.55" strokeDasharray="5 6" />
      <path d="M18 20L104 66" opacity="0.35" strokeDasharray="5 6" />
      <ellipse cx="120" cy="43" rx="7" ry="30" opacity="0.9" />
    </svg>
  );
}
