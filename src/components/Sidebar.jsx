import React from 'react';
import { Logo, IconPlus, IconLibrary, IconHat, IconSun, IconMoon } from '../lib/icons.jsx';

/**
 * 左侧固定导航栏（Figma 01：宽 248 / 发丝竖线 / 底部双主题胶囊）
 * 导航项与主题切换都做成 52px 高、12px 圆角的整块热区，远距可点。
 */

const NAV = [
  { id: 'home', label: '新建教具', Icon: IconPlus },
  { id: 'library', label: '我的教具库', Icon: IconLibrary },
  { id: 'plaza', label: '全学科广场', Icon: IconHat },
];

export default function Sidebar({ view, onNavigate, theme, onTheme, libraryCount }) {
  return (
    <aside
      data-sidebar
      className="relative shrink-0"
      style={{ width: 248, background: 'var(--surface)', height: '100%' }}
    >
      {/* 品牌区 */}
      <div className="absolute flex flex-col gap-[14px]" style={{ left: 30, top: 41, width: 160 }}>
        <div className="flex items-center gap-2">
          <Logo size={32} />
          <span style={{ fontSize: 20, fontWeight: 500, lineHeight: 1.5, color: 'var(--ink)', whiteSpace: 'nowrap' }}>灵境教具台</span>
        </div>
        <span
          style={{
            fontFamily: 'var(--font-num)',
            fontSize: 14,
            fontWeight: 500,
            letterSpacing: '0.04em',
            color: 'var(--ink-2)',
          }}
        >
          LIVEWIDGET
        </span>
      </div>

      {/* 主导航（锚定在大屏中下部，视觉重心不与品牌区抢） */}
      <nav className="absolute flex flex-col gap-4" style={{ left: 16, top: 634, width: 216 }}>
        {NAV.map(({ id, label, Icon }) => {
          const on = view === id;
          return (
            <button
              key={id}
              type="button"
              data-nav={id}
              data-on={on}
              aria-current={on ? 'page' : undefined}
              onClick={() => onNavigate(id)}
              className="lw-nav"
            >
              <Icon size={24} style={{ color: on ? 'var(--ink)' : 'var(--ink-2)' }} />
              <span>{label}</span>
              {id === 'library' && libraryCount ? (
                <span data-library-badge style={{ fontSize: 15, fontWeight: 500, color: 'var(--ink-3)' }}>
                  ({libraryCount})
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* 浅色 / 黑板：iOS 分段控件（底槽 + 白色滑块） */}
      <div
        data-theme-toggle
        className="absolute"
        style={{ left: 16, top: 899, width: 216, height: 52, borderRadius: 12, background: 'var(--subtle)' }}
      >
        <span
          aria-hidden="true"
          className="absolute"
          style={{
            left: 6,
            top: 6,
            width: 102,
            height: 40,
            borderRadius: 8,
            background: 'var(--seg-knob)',
            boxShadow: 'var(--seg-knob-shadow)',
            transform: theme === 'board' ? 'translateX(102px)' : 'translateX(0)',
            transition: 'transform 320ms var(--ease-ios)',
          }}
        />
        {[
          { v: 'paper', label: '浅色', Icon: IconSun },
          { v: 'board', label: '黑板', Icon: IconMoon },
        ].map(({ v, label, Icon }) => {
          const on = theme === v;
          return (
            <button
              key={v}
              type="button"
              data-theme-set={v}
              aria-label={`切换${label}主题`}
              aria-pressed={on}
              onClick={() => onTheme(v)}
              className="absolute flex items-center gap-2"
              style={{ left: v === 'paper' ? 18 : 119, top: 12, width: 96, height: 28, color: on ? 'var(--ink)' : 'var(--ink-2)' }}
            >
              <Icon size={24} />
              <span style={{ fontSize: 18, lineHeight: 1.5 }}>{label}</span>
            </button>
          );
        })}
      </div>

      {/* 右边界发丝线 */}
      <span aria-hidden="true" className="absolute" style={{ right: 0, top: 0, bottom: 0, width: 1, background: 'var(--hairline)' }} />
    </aside>
  );
}
