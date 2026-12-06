import React from 'react';
import WidgetCard from './WidgetCard.jsx';
import { accentForSubject } from '../lib/subjectAccent.js';
import { PLAZA, PLAZA_GROUPS, engineOf } from '../lib/plaza.js';

/**
 * 全学科广场：内置静态精品库（零等待、免消耗、离线可用）
 *  - 顶部学科胶囊筛选；卡片点击秒开，不触发任何模型请求。
 */
export default function PlazaView({ onOpen, theme = 'paper' }) {
  const [group, setGroup] = React.useState('全部');
  const items = group === '全部' ? PLAZA : PLAZA.filter((p) => p.group === group);

  return (
    <div className="flex h-full flex-col">
      <div style={{ paddingTop: 'clamp(28px, 6vh, 72px)', paddingInline: 'clamp(32px, 4vw, 64px)' }}>
        <h1 style={{ margin: 0, fontSize: 32, fontWeight: 700, lineHeight: 1.35, color: 'var(--ink)' }}>全学科广场</h1>
        <p style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.6, color: 'var(--ink-2)' }}>
          精选示范教具，点开即用 · 不消耗任何模型额度
        </p>
      </div>

      {/* 学科筛选胶囊 */}
      <div
        className="flex flex-wrap items-center"
        style={{ marginTop: 24, gap: 10, paddingInline: 'clamp(32px, 4vw, 64px)' }}
        role="tablist"
        aria-label="学科筛选"
      >
        {PLAZA_GROUPS.map((g) => {
          const on = g === group;
          return (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={on}
              data-plaza-chip={g}
              onClick={() => setGroup(g)}
              className="transition-all active:scale-95"
              style={{
                height: 44,
                padding: '0 20px',
                borderRadius: 999,
                fontSize: 15,
                lineHeight: 1,
                fontWeight: 500,
                color: on ? 'var(--ink)' : 'var(--ink-2)',
                background: on ? 'var(--surface)' : 'transparent',
                border: `1px solid ${on ? 'var(--hairline)' : 'transparent'}`,
                boxShadow: on ? 'var(--shadow-dock-btn)' : 'none',
              }}
            >
              {g}
            </button>
          );
        })}
      </div>

      {/* 滚动区：自适应列数，与教具库一致 */}
      <div
        className="lw-thin overflow-y-auto"
        style={{
          flex: 1,
          minHeight: 0,
          marginTop: 12,
          paddingInline: 'clamp(32px, 4vw, 64px)',
          paddingBlock: '20px 24px',
        }}
        data-plaza-scroll
      >
        <div className="lw-fluid-grid" data-plaza-grid>
          {items.map((p) => (
            <WidgetCard
              key={p.key}
              testId={`plaza-${p.key}`}
              dataAttrs={{ 'data-plaza-item': p.key }}
              title={p.widget.meta.title}
              subject={`${p.widget.meta.subject}${p.widget.meta.grade ? ` · ${p.widget.meta.grade}` : ''}`}
              kind={p.widget.data?.kind}
              accent={accentForSubject(p.widget.meta.subject, p.widget.meta.accent)}
              coverKey={p.key}
              theme={theme}
              badge={engineOf(p.widget)}
              onOpen={() => onOpen(p.widget)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
