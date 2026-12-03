import React from 'react';
import { Logo, IconPlus, IconLibrary, IconHat, IconSun, IconMoon } from '../lib/icons.jsx';

/**
 * 左侧固定导航栏（全站贴边：宽 240，任意分辨率下 rect.left === 0）
 *
 * 流式布局：品牌区在顶、导航在中下（margin-top:auto）、主题分段控件贴底，
 * 不再使用 1920 设计稿的绝对坐标，1280×800 到 3840×2160 都不会溢出。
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
      style={{
        width: 240,
        flex: '0 0 240px',
        height: '100%',
        background: 'var(--surface)',
        display: 'flex',
        flexDirection: 'column',
        /* 大屏底部安全区：避开白板笔槽 / 边框防误触 / 系统 Dock */
        padding: 'clamp(28px, 3.5vh, 44px) 16px clamp(40px, 6vh, 72px)',
        borderRight: '1px solid var(--hairline)',
        overflow: 'hidden',
      }}
    >
      {/* 品牌区 */}
      <div className="flex flex-col" style={{ paddingLeft: 14, gap: 14 }}>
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

      {/* 主导航：贴着主题控件上方 */}
      <nav className="flex flex-col gap-4" style={{ marginTop: 'auto', width: '100%' }}>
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
        style={{ position: 'relative', marginTop: 20, width: '100%', height: 52, borderRadius: 12, background: 'var(--subtle)' }}
      >
        <span
          aria-hidden="true"
          className="absolute"
          style={{
            left: 6,
            top: 6,
            width: 'calc(50% - 6px)',
            height: 40,
            borderRadius: 8,
            background: 'var(--seg-knob)',
            boxShadow: 'var(--seg-knob-shadow)',
            transform: theme === 'board' ? 'translateX(100%)' : 'translateX(0)',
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
              style={{
                left: v === 'paper' ? 18 : 'calc(50% + 11px)',
                top: 12,
                height: 28,
                color: on ? 'var(--ink)' : 'var(--ink-2)',
              }}
            >
              <Icon size={24} />
              <span style={{ fontSize: 18, lineHeight: 1.5 }}>{label}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
