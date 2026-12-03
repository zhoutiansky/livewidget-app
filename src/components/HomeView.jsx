import React from 'react';
import PromptBar from './PromptBar.jsx';
import WidgetCard from './WidgetCard.jsx';
import { PRESETS } from '../lib/presets.js';
import { IconSpark } from '../lib/icons.jsx';

/**
 * 首页 · 主舞台（流式版）
 *
 * 标题区 / 4 列教具卡 / 输入框 + 引导语全部放在同一个共享容器里
 * （max-width 1680、左右 padding-inline: clamp(48px, 6vw, 140px)），
 * 因此输入框左右边缘永远与第一列 / 第四列卡片对齐，且两侧留白严格相等。
 * 字号与间距固定像素，屏幕变宽只拉宽卡片，不做整页 zoom。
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
  image = null,
  onImageChange,
}) {
  const byKey = Object.fromEntries(PRESETS.map((p) => [p.key, p]));

  return (
    <div
      className="flex h-full flex-col"
      style={{ paddingInline: 'clamp(32px, 4vw, 64px)', paddingTop: 32, overflowY: 'auto' }}
    >
      {/* 不再限制最大宽度：随视口完整伸展，只保留固定左右安全边距 */}
      <div
        className="flex w-full flex-col"
        style={{ marginTop: 'auto', marginBottom: 'clamp(40px, 6vh, 72px)' }}
      >
        <div className="flex flex-col items-start" style={{ gap: 24 }}>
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

        {/* 4 张推荐教具（四引擎）：与输入框同宽对齐 */}
        <div
          className="grid"
          data-home-grid
          style={{
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 24,
            marginTop: 'clamp(24px, 3.6vh, 48px)',
          }}
        >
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

        <div style={{ marginTop: 'clamp(24px, 3.6vh, 52px)' }}>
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
            image={image}
            onImageChange={onImageChange}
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
    </div>
  );
}
