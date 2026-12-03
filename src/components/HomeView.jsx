import React from 'react';
import PromptBar from './PromptBar.jsx';
import WidgetCard from './WidgetCard.jsx';
import { PRESETS } from '../lib/presets.js';
import { IconSpark } from '../lib/icons.jsx';

/**
 * 首页 · 主舞台（Figma 01）
 *   hero 左对齐 480 宽 / 4 张 342×266 推荐卡 / 1440 宽悬浮输入条 / 居中引导语
 *
 * 4 张卡刻意覆盖 4 种核心引擎：时空图谱 → 动态画布 → 交互解剖 → 句式积木，
 * 封面用 Edge+CDP 对真实预设 2x 渲染后裁切的纯净图（/covers/*.webp），
 * 失败时自动回退到矢量语义图形，绝不出现灰块。
 */

const HOME_CARDS = [
  { key: 'sushi', accent: 'inkTeal', subject: '语文 · 历史' },
  { key: 'refraction', accent: 'indigo', subject: '物理 · 光学' },
  { key: 'cell', accent: 'sage', subject: '生物 · 细胞' },
  { key: 'syntax', accent: 'terracotta', subject: '英语 · 句法' },
];

export default function HomeView({
  anchor,
  onAnchorChange,
  prompt,
  onPromptChange,
  onSubmit,
  onCancel,
  busy,
  elapsed,
  onOpenPreset,
  onToast,
  theme = 'paper',
}) {
  const byKey = Object.fromEntries(PRESETS.map((p) => [p.key, p]));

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

      {/* 4 张推荐教具（四引擎） */}
      <div className="absolute flex" style={{ left: 112, top: 555, gap: 24 }}>
        {HOME_CARDS.map((c) => {
          const preset = byKey[c.key];
          if (!preset) return null;
          return (
            <WidgetCard
              key={c.key}
              testId={`home-${c.key}`}
              dataAttrs={{ 'data-showcase': c.key }}
              title={preset.model.meta.title}
              subject={c.subject}
              kind={preset.model.data?.kind}
              accent={c.accent}
              coverKey={c.key}
              theme={theme}
              onOpen={() => onOpenPreset(preset)}
            />
          );
        })}
      </div>

      {/* 悬浮输入条 + 下方引导语：同一个容器、同宽同轴，居中不受侧栏宽度影响 */}
      <div className="absolute" style={{ left: 112, top: 877, width: 1440 }}>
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
        <p
          data-home-hint
          style={{
            margin: '14px 0 0',
            textAlign: 'center',
            fontSize: 14,
            lineHeight: 1.5,
            color: 'var(--ink-2)',
            whiteSpace: 'nowrap',
          }}
        >
          从一个问题开始，或选择上方教具直接探索
        </p>
      </div>
    </div>
  );
}
