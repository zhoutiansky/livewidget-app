import React from 'react';
import PromptBar from './PromptBar.jsx';
import { PRESETS } from '../lib/presets.js';
import { IconSpark, IconLibrary, IconHat } from '../lib/icons.jsx';

/**
 * 首页 · 主舞台（Figma 01 1:1）
 *   hero 左对齐 480 宽 / 4 张 342×266 推荐卡 / 1440 宽悬浮输入条 / 居中引导语
 * 所有坐标与设计稿一致；整页由外层 1920×1080 舞台等比缩放，无需响应式断点。
 */

const CARD_ACCENT = { sushi: 'inkTeal', refraction: 'indigo', cell: 'sage', unitcircle: 'terracotta' };
const CARD_SUBJECT = { sushi: '语文 · 历史', refraction: '物理 · 光学', cell: '生物 · 细胞', unitcircle: '数学 · 三角' };

/* 本轮只放"干净封面容器"：一个极简语义图形，第二棒替换为 2x 真实裁切图 */
function CoverArt({ kind }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' };
  if (kind === 'timeline') {
    return (
      <svg width="240" height="86" viewBox="0 0 240 86" aria-hidden="true" {...common} strokeWidth="2.2">
        <path d="M12 58C46 24 74 70 108 44C140 20 176 62 228 30" opacity="0.9" />
        <circle cx="12" cy="58" r="4" fill="currentColor" stroke="none" />
        <circle cx="76" cy="52" r="3.2" fill="currentColor" stroke="none" opacity="0.55" />
        <circle cx="142" cy="40" r="3.2" fill="currentColor" stroke="none" opacity="0.55" />
        <circle cx="228" cy="30" r="4" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (kind === 'canvas') {
    return (
      <svg width="240" height="86" viewBox="0 0 240 86" aria-hidden="true" {...common} strokeWidth="2">
        <path d="M18 68L120 12" opacity="0.85" />
        <path d="M120 12L214 74" opacity="0.55" strokeDasharray="5 6" />
        <path d="M18 20L104 66" opacity="0.35" strokeDasharray="5 6" />
        <ellipse cx="120" cy="43" rx="7" ry="30" opacity="0.9" />
      </svg>
    );
  }
  if (kind === 'anatomy') {
    return (
      <svg width="240" height="86" viewBox="0 0 240 86" aria-hidden="true" {...common} strokeWidth="2">
        <circle cx="120" cy="43" r="32" opacity="0.85" />
        <circle cx="112" cy="38" r="10" opacity="0.6" />
        <circle cx="136" cy="54" r="5" opacity="0.5" />
        <circle cx="132" cy="30" r="4" opacity="0.5" />
        <path d="M150 22L176 10" opacity="0.35" strokeDasharray="4 5" />
        <circle cx="176" cy="10" r="3" fill="currentColor" stroke="none" opacity="0.5" />
      </svg>
    );
  }
  return (
    <svg width="240" height="86" viewBox="0 0 240 86" aria-hidden="true" {...common} strokeWidth="2">
      <circle cx="120" cy="43" r="30" opacity="0.55" />
      <path d="M74 43H166" opacity="0.9" />
      <path d="M120 9V77" opacity="0.9" />
      <path d="M120 43L146 25" strokeWidth="2.4" />
      <circle cx="120" cy="43" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}

function Showcase({ preset, onOpen }) {
  const accent = CARD_ACCENT[preset.key] || 'inkTeal';
  return (
    <button
      type="button"
      data-showcase={preset.key}
      onClick={() => onOpen(preset)}
      data-accent={accent}
      className="lw-showcase relative overflow-hidden text-left"
      style={{ width: 342, height: 266 }}
      aria-label={`打开 ${preset.model.meta.title}`}
    >
      <span
        className="absolute flex items-center justify-center"
        style={{
          left: 15,
          top: 15,
          width: 310,
          height: 138,
          borderRadius: 12,
          background: 'var(--subtle)',
          color: 'var(--accent)',
          overflow: 'hidden',
        }}
      >
        <CoverArt kind={preset.model.data?.kind === 'timeline' ? 'timeline' : preset.model.template === 'AnatomyBlockStage' ? 'anatomy' : preset.key === 'unitcircle' ? 'unitcircle' : 'canvas'} />
      </span>
      <span className="absolute" style={{ left: 23, top: 174, fontSize: 14, lineHeight: 1.5, fontWeight: 500, color: 'var(--accent)' }}>
        {CARD_SUBJECT[preset.key] || preset.hint}
      </span>
      <span className="absolute" style={{ left: 23, top: 203, fontSize: 20, lineHeight: 1.5, fontWeight: 500, color: 'var(--ink)', whiteSpace: 'nowrap' }}>
        {preset.model.meta.title}
      </span>
    </button>
  );
}

export default function HomeView({ anchor, onAnchorChange, prompt, onPromptChange, onSubmit, onCancel, busy, elapsed, onOpenPreset, onToast }) {
  return (
    <div className="relative" style={{ height: '100%' }}>
      {/* hero */}
      <div className="absolute flex flex-col items-start" style={{ left: 112, top: 379, width: 480, gap: 24 }}>
        <span
          className="flex items-center gap-2"
          style={{ height: 36, padding: '6px 16px', borderRadius: 18, background: 'var(--surface)', boxShadow: 'var(--shadow-card)' }}
        >
          <IconSpark size={16} style={{ color: 'var(--ink-2)' }} />
          <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--ink-2)' }}>从灵感开始</span>
        </span>
        <div className="flex flex-col items-start" style={{ gap: 16 }}>
          <h1 style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.5, color: 'var(--ink)', margin: 0 }}>输入教学灵感，即刻生成互动教具</h1>
          <p style={{ fontSize: 18, lineHeight: 1.5, color: 'var(--ink-2)', margin: 0 }}>不止演示知识，让理解真实发生。</p>
        </div>
      </div>

      {/* 4 张推荐教具 */}
      <div className="absolute flex" style={{ left: 112, top: 555, gap: 24 }}>
        {PRESETS.slice(0, 4).map((p) => (
          <Showcase key={p.key} preset={p} onOpen={onOpenPreset} />
        ))}
      </div>

      {/* 悬浮输入条 */}
      <div className="absolute" style={{ left: 112, top: 877 }}>
        <PromptBar
          variant="home"
          value={prompt}
          onChange={onPromptChange}
          onSubmit={onSubmit}
          onCancel={onCancel}
          busy={busy}
          elapsed={elapsed}
          anchor={anchor}
          onAnchorChange={onAnchorChange}
          onToast={onToast}
          placeholder="输入想法，即刻生成教具"
        />
      </div>

      {/* 居中引导语：对齐整页 1920 中线（设计稿为 calc(50% - 13px)） */}
      <p
        className="absolute"
        style={{ left: 712, top: 975, transform: 'translateX(-50%)', fontSize: 14, lineHeight: 1.5, color: 'var(--ink-2)', whiteSpace: 'nowrap', margin: 0 }}
      >
        从一个问题开始，或选择上方教具直接探索
      </p>
    </div>
  );
}

/** 占位视图（我的教具库 / 全学科广场）：本轮只保证路由切换与视觉不塌方 */
export function PlaceholderView({ kind }) {
  const conf = {
    library: { Icon: IconLibrary, title: '我的教具库', desc: '第二轮接入持久化：这里会按学科分组陈列你生成过的每一件教具。' },
    plaza: { Icon: IconHat, title: '全学科广场', desc: '第二轮接入完整广场：按学段 · 学科浏览可一键载入的示范教具。' },
  }[kind] || { Icon: IconLibrary, title: '建设中', desc: '' };

  return (
    <div className="flex h-full items-center justify-center">
      <div
        className="flex flex-col items-center"
        style={{ width: 620, padding: '56px 56px 48px', borderRadius: 24, background: 'var(--surface)', boxShadow: 'var(--shadow-card)', textAlign: 'center' }}
      >
        <span className="flex items-center justify-center" style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--subtle)', color: 'var(--ink-2)' }}>
          <conf.Icon size={32} />
        </span>
        <h2 style={{ margin: '22px 0 0', fontSize: 28, fontWeight: 600, lineHeight: 1.4, color: 'var(--ink)' }}>{conf.title}</h2>
        <p style={{ margin: '12px 0 0', fontSize: 16, lineHeight: 1.7, color: 'var(--ink-2)' }}>{conf.desc}</p>
        <span style={{ marginTop: 18, fontSize: 14, color: 'var(--ink-3)' }}>本轮为占位视图 · 第二棒填充</span>
      </div>
    </div>
  );
}
