import React from 'react';
import PromptBar from './PromptBar.jsx';
import { IconArrowLeft, IconPencil, IconUndo, IconWindow } from '../lib/icons.jsx';

/**
 * 教具页底部三胶囊悬浮 Dock（Figma 02 1:1）
 *   左：返回首页 ｜ 中：AI 输入条（含学段学科 + 语音 + 发送）｜ 右：批注 / 刷新 / 小窗
 * 高度 74，圆角 24，间距 24；阴影走 --shadow-dock-btn / --shadow-dock-input。
 */

function CapButton({ icon, label, onClick, active, ariaLabel, testId }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || label}
      aria-pressed={active || undefined}
      data-testid={testId}
      title={label}
      className="flex items-center gap-2 transition-colors"
      style={{ color: active ? 'var(--accent)' : 'var(--ink-2)', fontSize: 18, lineHeight: 1.5, whiteSpace: 'nowrap', flexShrink: 0 }}
    >
      <span className="flex shrink-0 items-center justify-center" style={{ width: 24, height: 24 }}>{icon}</span>
      <span style={{ whiteSpace: 'nowrap' }}>{label}</span>
    </button>
  );
}

export default function Dock({
  onBack,
  prompt,
  onPromptChange,
  onSubmit,
  onCancel,
  busy,
  elapsed,
  anchor,
  onAnchorChange,
  onToast,
  onAnnotate,
  annotating,
  onReset,
  onPip,
  pip,
}) {
  const Divider = () => <span aria-hidden="true" style={{ width: 1, height: 38, background: 'var(--hairline)', flexShrink: 0 }} />;

  return (
    <div data-dock className="absolute flex items-center" style={{ left: '50%', top: 944, transform: 'translateX(-50%)', gap: 24 }}>
      {/* 左胶囊 */}
      <div className="lw-dock-btn flex shrink-0 items-center" style={{ height: 74, padding: '18px 24px' }}>
        <CapButton icon={<IconArrowLeft size={24} />} label="返回首页" onClick={onBack} ariaLabel="返回首页" testId="dock-back" />
      </div>

      {/* 中胶囊：AI 输入 */}
      <PromptBar
        variant="dock"
        value={prompt}
        onChange={onPromptChange}
        onSubmit={onSubmit}
        onCancel={onCancel}
        busy={busy}
        elapsed={elapsed}
        anchor={anchor}
        onAnchorChange={onAnchorChange}
        onToast={onToast}
        placeholder="输入想法来微调或重新生成教具"
      />

      {/* 右胶囊 */}
      <div className="lw-dock-btn flex shrink-0 items-center" style={{ height: 74, padding: '18px 24px', gap: 28 }}>
        <CapButton
          icon={<IconPencil size={24} />}
          label="批注"
          onClick={onAnnotate}
          active={annotating}
          ariaLabel="批注"
          testId="dock-annotate"
        />
        <Divider />
        <CapButton icon={<IconUndo size={24} />} label="刷新" onClick={onReset} ariaLabel="重置教具状态" testId="dock-reset" />
        <Divider />
        <CapButton icon={<IconWindow size={24} />} label="小窗" onClick={onPip} active={pip} ariaLabel="小窗预览" testId="dock-pip" />
      </div>
    </div>
  );
}
