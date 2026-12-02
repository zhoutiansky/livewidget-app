import React from 'react';
import { GRADES, SUBJECTS_BY_GRADE, AUTO_ANCHOR, isAnchor, labelOf } from '../lib/curriculum.js';
import { IconDown, IconRight, IconSpark } from '../lib/icons.jsx';

/**
 * 学段 · 学科级联选择器（Figma 03）
 *
 * 三种行状态，明确消灭"双高亮"歧义：
 *   active  = 当前**已生效**的锚点 → 主题色文字 + 右侧极细勾选 ✓（不加底色）
 *   browse  = 左栏当前**展开浏览**的学段 → 仅浅灰中性底块 + 深灰文字
 *   idle    = 普通项
 */

const ITEM_H = 33;

function Check({ size = 16, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" style={style}>
      <path d="M3.2 8.4L6.3 11.4L12.8 4.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Row({ label, state = 'idle', onClick, trailing, icon, testId, activeMark }) {
  const [hover, setHover] = React.useState(false);
  const active = state === 'active';
  const browse = state === 'browse';
  const bg = browse ? 'var(--subtle)' : hover && !active ? 'var(--subtle)' : 'transparent';
  const color = active ? 'var(--accent)' : 'var(--ink)';

  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={active}
      data-testid={testId}
      data-state={state}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="flex w-full items-center justify-between transition-colors"
      style={{
        height: ITEM_H,
        padding: '6px 12px',
        borderRadius: 8,
        background: bg,
        color,
        fontSize: 14,
        lineHeight: 1.5,
        fontWeight: active ? 500 : 400,
        textAlign: 'left',
      }}
    >
      <span className="flex min-w-0 items-center gap-2">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span className="flex shrink-0 items-center" style={{ gap: 6 }}>
        {active && activeMark !== false ? <Check /> : null}
        {trailing}
      </span>
    </button>
  );
}

export default function CurriculumPicker({ anchor, onChange, labelSize = 18, align = 'left', triggerId = 'curriculum-trigger' }) {
  const [open, setOpen] = React.useState(false);
  const [browseGrade, setBrowseGrade] = React.useState(() => (isAnchor(anchor) ? anchor.grade : GRADES[1]));
  const wrapRef = React.useRef(null);

  React.useEffect(() => {
    if (isAnchor(anchor)) setBrowseGrade(anchor.grade);
  }, [anchor]);

  React.useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (next) => {
    onChange(next);
    setOpen(false);
  };

  const openMenu = () => {
    setBrowseGrade(isAnchor(anchor) ? anchor.grade : GRADES[1]);
    setOpen((v) => !v);
  };

  const subjects = SUBJECTS_BY_GRADE[browseGrade] || SUBJECTS_BY_GRADE[GRADES[1]];
  const anchorActive = isAnchor(anchor);

  return (
    <div ref={wrapRef} className="relative flex shrink-0 items-center self-stretch" data-curriculum>
      <button
        type="button"
        id={triggerId}
        data-curriculum-trigger
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={openMenu}
        className="flex shrink-0 items-center gap-1 transition-opacity hover:opacity-80"
        style={{ maxWidth: 190 }}
      >
        <span className="truncate" style={{ fontSize: labelSize, lineHeight: 1.5, color: 'var(--ink)' }}>
          {labelOf(anchor)}
        </span>
        <IconDown size={24} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 200ms var(--ease-ios)' }} />
      </button>

      {open && (
        <div
          role="menu"
          data-curriculum-popover
          className="lw-popover lw-pop absolute z-[70] flex"
          style={{
            width: 464,
            left: align === 'right' ? 'auto' : -24,
            right: align === 'right' ? 0 : 'auto',
            bottom: 'calc(100% + 24px)',
            padding: 16,
          }}
        >
          {/* 左：学段 */}
          <div className="flex shrink-0 flex-col gap-2" style={{ width: 200 }}>
            <Row
              label="自动识别"
              testId="grade-auto"
              state={anchorActive ? 'idle' : 'active'}
              icon={<IconSpark size={14} style={{ color: anchorActive ? 'var(--ink-3)' : 'var(--accent)' }} />}
              onClick={() => pick({ ...AUTO_ANCHOR })}
            />
            {GRADES.map((g) => {
              const isActive = anchorActive && anchor.grade === g;
              const isBrowse = browseGrade === g;
              const state = isActive ? 'active' : isBrowse ? 'browse' : 'idle';
              return (
                <div key={g} onMouseEnter={() => setBrowseGrade(g)} onFocus={() => setBrowseGrade(g)}>
                  <Row
                    label={g}
                    testId={`grade-${g}`}
                    state={state}
                    activeMark={false}
                    chevron={null}
                    trailing={<IconRight size={16} style={{ color: isActive ? 'var(--accent)' : 'var(--ink-3)', opacity: isBrowse ? 1 : 0.55 }} />}
                    onClick={() => setBrowseGrade(g)}
                  />
                </div>
              );
            })}
          </div>

          <div className="mx-4 shrink-0" style={{ width: 1, background: 'var(--hairline)', alignSelf: 'stretch' }} aria-hidden="true" />

          {/* 右：学科（随左栏浏览的学段联动） */}
          <div className="flex shrink-0 flex-col" style={{ width: 200, gap: 4 }}>
            {subjects.map((s) => {
              const isActive = anchorActive && anchor.grade === browseGrade && anchor.subject === s;
              return (
                <Row
                  key={s}
                  label={s}
                  testId={`subject-${s}`}
                  state={isActive ? 'active' : 'idle'}
                  onClick={() => pick({ grade: browseGrade, subject: s })}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
