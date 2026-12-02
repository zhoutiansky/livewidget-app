import React from 'react';
import { GRADES, SUBJECTS_BY_GRADE, AUTO_ANCHOR, isAnchor, labelOf } from '../lib/curriculum.js';
import { IconDown, IconUp, IconRight, IconSpark } from '../lib/icons.jsx';

/**
 * 学段 · 学科级联选择器（Figma「03 · 级联选择器弹出态」1:1）
 *
 *  - 触发器：文案 + 24px 下箭头（展开时翻转朝上，与设计稿一致）
 *  - 弹层：464×250，毛玻璃 + --shadow-popover，左学段 / 右学科，中间 1px 发丝竖线
 *  - 左栏首项「自动识别」：清空锚点，回到"以输入文本为准"的默认行为
 *  - 向上弹出（bottom: 100% + 14px），永远不遮住底部 Dock
 */

const ITEM_H = 33;

function Row({ label, active, onClick, chevron, icon, testId }) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={!!active}
      data-testid={testId}
      onClick={onClick}
      className="flex w-full items-center justify-between transition-colors"
      style={{
        height: ITEM_H,
        padding: '6px 12px',
        borderRadius: 8,
        background: active ? 'var(--subtle)' : 'transparent',
        color: active ? 'var(--accent)' : 'var(--ink)',
        fontSize: 14,
        lineHeight: 1.5,
        textAlign: 'left',
      }}
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.background = 'var(--subtle)';
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.background = 'transparent';
      }}
    >
      <span className="flex min-w-0 items-center gap-2">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      {chevron}
    </button>
  );
}

export default function CurriculumPicker({ anchor, onChange, labelSize = 18, align = 'left', triggerId = 'curriculum-trigger' }) {
  const [open, setOpen] = React.useState(false);
  const [grade, setGrade] = React.useState(() => (isAnchor(anchor) ? anchor.grade : GRADES[1]));
  const [hoverGrade, setHoverGrade] = React.useState(null);
  const wrapRef = React.useRef(null);

  React.useEffect(() => {
    if (isAnchor(anchor)) setGrade(anchor.grade);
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

  const activeGrade = hoverGrade || grade;
  const subjects = SUBJECTS_BY_GRADE[activeGrade] || SUBJECTS_BY_GRADE[GRADES[1]];

  return (
    <div ref={wrapRef} className="relative flex shrink-0 items-center self-stretch" data-curriculum>
      <button
        type="button"
        id={triggerId}
        data-curriculum-trigger
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex shrink-0 items-center gap-1 transition-opacity hover:opacity-80"
        style={{ maxWidth: 190 }}
      >
        <span
          className="truncate"
          style={{
            fontSize: labelSize,
            lineHeight: 1.5,
            color: isAnchor(anchor) ? 'var(--ink)' : 'var(--ink)', // 自动识别同样保持墨黑，避免"幽灵置灰"
          }}
        >
          {labelOf(anchor)}
        </span>
        {open ? <IconDown size={24} style={{ transform: 'rotate(180deg)' }} /> : <IconDown size={24} />}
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
              active={!isAnchor(anchor)}
              icon={<IconSpark size={14} style={{ color: !isAnchor(anchor) ? 'var(--accent)' : 'var(--ink-3)' }} />}
              onClick={() => pick({ ...AUTO_ANCHOR })}
            />
            {GRADES.map((g) => (
              <div key={g} onMouseEnter={() => setHoverGrade(g)} onFocus={() => setHoverGrade(g)}>
                <Row
                  label={g}
                  testId={`grade-${g}`}
                  active={g === activeGrade}
                  chevron={<IconRight size={16} />}
                  onClick={() => setGrade(g)}
                />
              </div>
            ))}
          </div>

          <div
            className="mx-4 shrink-0"
            style={{ width: 1, background: 'var(--hairline)', alignSelf: 'stretch' }}
            aria-hidden="true"
          />

          {/* 右：学科（随学段动态） */}
          <div className="flex shrink-0 flex-col" style={{ width: 200, gap: 4 }}>
            {subjects.map((s) => (
              <Row
                key={s}
                label={s}
                testId={`subject-${s}`}
                active={isAnchor(anchor) && anchor.grade === activeGrade && anchor.subject === s}
                onClick={() => pick({ grade: activeGrade, subject: s })}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
