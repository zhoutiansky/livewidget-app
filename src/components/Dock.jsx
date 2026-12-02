import React from 'react';

const Icon = {
  layers: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3 3 8l9 5 9-5-9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </svg>
  ),
  code: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="m8 6-6 6 6 6M16 6l6 6-6 6" />
    </svg>
  ),
  spark: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" />
    </svg>
  ),
  pen: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
    </svg>
  ),
  reset: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  ),
  moon: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8Z" />
    </svg>
  ),
  sun: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
    </svg>
  ),
};

function IconButton({ onClick, label, active, children }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-[56px] w-[56px] items-center justify-center rounded-full transition-colors"
      style={{
        color: active ? 'var(--accent)' : 'var(--ink-2)',
        background: active ? 'var(--accent-weak)' : 'transparent',
      }}
    >
      {children}
    </button>
  );
}

export default function Dock({
  theme,
  onToggleTheme,
  onOpenPresets,
  onOpenJson,
  onOpenPrompt,
  onToggleAnnotate,
  annotating,
  onReset,
  presetLabel,
}) {
  return (
    <div className="absolute bottom-7 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3">
      {/* 胶囊 1：预设 / JSON */}
      <div className="pill !gap-0 !px-2">
        <button onClick={onOpenPresets} className="flex h-[56px] items-center gap-2.5 rounded-full px-4 transition-colors" style={{ color: 'var(--ink-2)' }} title="切换预设案例">
          {Icon.layers}
          <span className="max-w-[180px] truncate text-[15px]">{presetLabel}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        <span className="mx-1 h-6 w-px" style={{ background: 'var(--hairline)' }} />
        <button onClick={onOpenJson} className="flex h-[56px] items-center gap-2 rounded-full px-4 text-[15px] transition-colors" style={{ color: 'var(--ink-2)' }} title="JSON 调试抽屉">
          {Icon.code}
          <span>JSON</span>
        </button>
      </div>

      {/* 胶囊 2：实时生成 */}
      <button onClick={onOpenPrompt} className="pill pill-accent !h-[60px] !gap-3 !px-7">
        {Icon.spark}
        <span className="text-[17px] font-medium">输入教学需求 · 实时生成 / 微调</span>
      </button>

      {/* 胶囊 3：批注 / 重置 / 主题 */}
      <div className="pill !h-[60px] !gap-0 !px-2">
        <IconButton onClick={onToggleAnnotate} label="批注" active={annotating}>
          {Icon.pen}
        </IconButton>
        <IconButton onClick={onReset} label="重置">
          {Icon.reset}
        </IconButton>
        <IconButton onClick={onToggleTheme} label={theme === 'paper' ? '切换暖黑板' : '切换纸感'}>
          {theme === 'paper' ? Icon.moon : Icon.sun}
        </IconButton>
      </div>
    </div>
  );
}
