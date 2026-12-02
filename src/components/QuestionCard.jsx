import React from 'react';

/**
 * 原题条件卡（questionMeta）
 *
 * 这一版不再悬浮在页面右下角，而是注入主白卡右侧遥测栏的文档流底部（mt-auto 贴底），
 * 因此它在结构上就不可能和底部三胶囊重叠。普通概念课 questionMeta 为 null → 完全不渲染。
 */
export default function QuestionCard({ qm, onOpen }) {
  if (!qm) return null;
  const givens = (qm.givens || []).slice(0, 4);
  return (
    <div
      data-question-card
      style={{
        width: '100%',
        paddingTop: 14,
        borderTop: '1px solid var(--hairline)',
      }}
    >
      <div
        className="flex items-center justify-between rounded-[12px]"
        style={{ padding: '8px 10px', background: 'var(--surface-2)', margin: '-2px -2px 0' }}
      >

        <span className="label-xs">原题条件</span>
        <button
          type="button"
          onClick={onOpen}
          className="shrink-0 transition-opacity hover:opacity-70"
          style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--accent)' }}
        >
          查看完整原题 ↗
        </button>
      </div>
      <ul style={{ margin: '10px 0 0', padding: 0, listStyle: 'none' }}>
        {givens.map((g, i) => (
          <li key={i} className="flex" style={{ gap: 8, fontSize: 14, lineHeight: 1.6, color: 'var(--ink-2)', padding: '3px 0' }}>
            <span className="shrink-0" style={{ color: 'var(--accent)' }}>·</span>
            <span style={{ minWidth: 0 }}>{g}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
