import React from 'react';
import PromptBar from './PromptBar.jsx';
import { IconArrowLeft, IconPencil, IconUndo, IconWindow } from '../lib/icons.jsx';

/**
 * 教具页底部 Dock：三胶囊 ⇄ 批注工具条的「原位变形」（In-Place Morphing）
 *
 *  - 两态共用同一个底部锚点（top:944，水平居中），手永远留在底部触控热区；
 *  - 主画布 100% 零遮挡：批注条不再是悬浮在顶部的浮层；
 *  - 变形用 opacity + translateY + scale 的交叉过渡（240ms，苹果流体缓动），
 *    不做宽度动画（宽度动画会带动中间胶囊抖动）。
 */

function CapButton({ icon, label, onClick, active, ariaLabel, testId, pad = 'clamp(18px, 1.4vw, 24px)', gap = 8 }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || label}
      aria-pressed={active || undefined}
      data-testid={testId}
      title={label}
      className="lw-press flex items-center transition-colors"
      style={{
        color: active ? 'var(--accent)' : 'var(--ink-2)',
        fontSize: 18,
        lineHeight: 1.5,
        whiteSpace: 'nowrap',
        flexShrink: 0,
        gap,
        paddingInline: pad,
        height: 74,
      }}
    >
      <span className="flex shrink-0 items-center justify-center" style={{ width: 24, height: 24 }}>{icon}</span>
      <span style={{ whiteSpace: 'nowrap' }}>{label}</span>
    </button>
  );
}

const INKS = [
  { v: '#18181B', label: '墨黑' },
  { v: '#E11D48', label: '重点红' },
  { v: '#4F46E5', label: '学科靛' },
];

function AnnotationBar({ penColor, onPen, onUndo, onClear, onDone }) {
  return (
    <div
      data-annotation-toolbar
      className="lw-dock-btn lw-morph flex items-center"
      style={{ height: 74, padding: '0 20px', gap: 12, justifySelf: 'center' }}
    >
      <div className="flex items-center" style={{ gap: 10, paddingRight: 4 }} role="group" aria-label="笔色">
        {INKS.map((c) => (
          <button
            key={c.v}
            type="button"
            data-ink={c.v}
            aria-label={`笔色 ${c.label}`}
            aria-pressed={penColor === c.v}
            onClick={() => onPen(c.v)}
            className="lw-press rounded-full"
            style={{
              width: 38,
              height: 38,
              background: c.v,
              outline: penColor === c.v ? '2px solid var(--accent)' : '1px solid var(--hairline)',
              outlineOffset: penColor === c.v ? 3 : 0,
              transform: penColor === c.v ? 'scale(1.06)' : 'none',
              transition: 'transform 140ms var(--ease-ios), outline-color 160ms var(--ease-ios)',
            }}
          />
        ))}
      </div>

      <span aria-hidden="true" style={{ width: 1, height: 38, background: 'var(--hairline)', flexShrink: 0 }} />

      <button
        type="button"
        data-tool="undo"
        onClick={onUndo}
        className="lw-press rounded-full"
        style={{ height: 48, padding: '0 16px', fontSize: 16, color: 'var(--ink-2)', whiteSpace: 'nowrap' }}
      >
        撤销一笔
      </button>
      <button
        type="button"
        data-tool="clear"
        onClick={onClear}
        className="lw-press rounded-full"
        style={{ height: 48, padding: '0 16px', fontSize: 16, color: 'var(--ink-2)', whiteSpace: 'nowrap' }}
      >
        清空笔迹
      </button>
      <button
        type="button"
        data-tool="done"
        onClick={onDone}
        className="lw-press"
        style={{
          height: 48,
          padding: '0 22px',
          borderRadius: 999,
          fontSize: 16,
          fontWeight: 500,
          color: 'var(--accent)',
          background: 'var(--accent-weak)',
          border: '1px solid var(--accent-line)',
          whiteSpace: 'nowrap',
        }}
      >
        完成批注
      </button>
    </div>
  );
}

export default function Dock({
  onBack,
  backLabel = '返回首页',
  image = null,
  onImageChange,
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
  penColor,
  onPen,
  onUndo,
  onClear,
  onReset,
  onPip,
  pip,
}) {
  const [barMounted, setBarMounted] = React.useState(false);
  const [barLeaving, setBarLeaving] = React.useState(false);

  React.useEffect(() => {
    if (annotating) {
      setBarMounted(true);
      setBarLeaving(false);
      return undefined;
    }
    if (!barMounted) return undefined;
    setBarLeaving(true);
    const t = setTimeout(() => {
      setBarMounted(false);
      setBarLeaving(false);
    }, 240);
    return () => clearTimeout(t);
  }, [annotating, barMounted]);

  const Divider = () => <span aria-hidden="true" style={{ width: 1, height: 18, margin: 0, background: 'var(--hairline)', flexShrink: 0 }} />;

  return (
    <div
      data-dock
      style={{ position: 'relative', width: '100%', minWidth: 0, display: 'grid', placeItems: 'start center' }}
    >
      {/* 三胶囊 */}
      <div
        className="flex items-center"
        style={{
          gridArea: '1 / 1',
          width: '100%',
          minWidth: 0,
          gap: 16,
          opacity: annotating ? 0 : 1,
          transform: annotating ? 'translateY(10px) scale(0.97)' : 'translateY(0) scale(1)',
          transition: 'opacity 200ms var(--ease-ios), transform 240ms var(--ease-ios)',
          pointerEvents: annotating ? 'none' : 'auto',
        }}
        data-dock-row
      >
        <div
          className="lw-dock-btn flex shrink-0 items-center"
          style={{ height: 74, padding: 0, flexShrink: 0, whiteSpace: 'nowrap' }}
        >
          <CapButton
            icon={<IconArrowLeft size={24} />}
            label={backLabel}
            onClick={onBack}
            ariaLabel={backLabel}
            testId="dock-back"
            pad="clamp(20px, 1.6vw, 28px)"
            gap={8}
          />
        </div>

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
          image={image}
          onImageChange={onImageChange}
          placeholder="输入想法来微调或重新生成教具"
        />

        <div
          className="lw-dock-btn flex shrink-0 items-center"
          style={{ height: 74, padding: 0, gap: 0, flexShrink: 0, whiteSpace: 'nowrap' }}
        >
          <CapButton icon={<IconPencil size={24} />} label="批注" onClick={onAnnotate} active={annotating} ariaLabel="批注" testId="dock-annotate" />
          <Divider />
          <CapButton icon={<IconUndo size={24} />} label="刷新" onClick={onReset} ariaLabel="重置教具状态" testId="dock-reset" />
          <Divider />
          <CapButton icon={<IconWindow size={24} />} label="小窗" onClick={onPip} active={pip} ariaLabel="小窗预览" testId="dock-pip" />
        </div>
      </div>

      {/* 批注工具条：同一锚点原位变形 */}
      {barMounted && (
        <div
          style={{
            gridArea: '1 / 1',
            opacity: barLeaving ? 0 : 1,
            transform: barLeaving ? 'translateY(10px) scale(0.97)' : 'translateY(0) scale(1)',
            transition: 'opacity 180ms var(--ease-ios), transform 220ms var(--ease-ios)',
          }}
        >
          <AnnotationBar penColor={penColor} onPen={onPen} onUndo={onUndo} onClear={onClear} onDone={onAnnotate} />
        </div>
      )}
    </div>
  );
}
