import React from 'react';
import CurriculumPicker from './CurriculumPicker.jsx';
import { IconVoice, IconArrowUp, IconStop } from '../lib/icons.jsx';

/**
 * AI 输入条：首页大输入框与教具页 Dock 中胶囊的同一个实现。
 *
 *   [学段学科 ∨] │ [输入框 ……………………]  [秒表] [语音] [发送/中止]
 *
 * - 回车提交；生成中回车无效，按钮切为「中止」，右侧显示实时秒表（tabular-nums 防抖）。
 * - 语音走浏览器 Web Speech API；不支持时给出轻提示，不静默失败。
 */
export default function PromptBar({
  variant = 'home',
  value,
  onChange,
  onSubmit,
  onCancel,
  busy = false,
  elapsed = 0,
  anchor,
  onAnchorChange,
  placeholder,
  onToast,
  autoFocus = false,
}) {
  const inputRef = React.useRef(null);
  const [listening, setListening] = React.useState(false);
  const recogRef = React.useRef(null);
  const home = variant === 'home';

  React.useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const submit = () => {
    if (busy) return;
    onSubmit?.();
  };

  const toggleVoice = () => {
    const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
    if (!SR) {
      onToast?.({ kind: 'error', text: '当前浏览器不支持语音输入（Web Speech API），可直接用键盘输入' });
      return;
    }
    if (listening) {
      recogRef.current?.stop();
      return;
    }
    try {
      const r = new SR();
      recogRef.current = r;
      r.lang = 'zh-CN';
      r.continuous = false;
      r.interimResults = true;
      r.onresult = (ev) => {
        let text = '';
        for (let i = ev.resultIndex; i < ev.results.length; i += 1) text += ev.results[i][0].transcript;
        if (text.trim()) onChange(text.trim());
      };
      r.onerror = () => {
        setListening(false);
        onToast?.({ kind: 'error', text: '语音识别未成功，请检查麦克风权限后重试' });
      };
      r.onend = () => setListening(false);
      r.start();
      setListening(true);
    } catch {
      setListening(false);
      onToast?.({ kind: 'error', text: '语音输入启动失败，可直接用键盘输入' });
    }
  };

  return (
    <div
      className="lw-dock-input flex items-center"
      data-prompt-bar={variant}
      style={{
        flexShrink: 0,
        width: home ? 1440 : 1016,
        height: home ? 72 : 74,
        padding: home ? '8px 24px' : '8px 24px',
        gap: 16,
      }}
    >
      <CurriculumPicker anchor={anchor} onChange={onAnchorChange} labelSize={18} triggerId={`${variant}-curriculum-trigger`} />

      <span aria-hidden="true" style={{ width: 1, height: 38, background: 'rgba(15,23,42,0.15)', flexShrink: 0 }} />

      <input
        ref={inputRef}
        data-prompt-input={variant}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent outline-none"
        style={{ fontSize: 18, lineHeight: 1.5, color: 'var(--ink)' }}
      />

      {busy && (
        <span className="lw-timer flex shrink-0 items-center gap-2 text-[14px]" style={{ color: 'var(--ink-3)' }}>
          <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent)', animation: 'lw-pulse 1.2s ease-in-out infinite' }} />
          {elapsed}s
        </span>
      )}

      <button
        type="button"
        onClick={toggleVoice}
        aria-label={listening ? '停止语音输入' : '语音输入'}
        title={listening ? '正在听…再点一次停止' : '语音输入'}
        className="flex shrink-0 items-center justify-center rounded-full transition-colors"
        style={{
          width: 56,
          height: 56,
          color: listening ? 'var(--accent)' : 'var(--ink)',
          background: listening ? 'var(--accent-weak)' : 'transparent',
        }}
      >
        <IconVoice size={32} />
      </button>

      <button
        type="button"
        onClick={busy ? onCancel : submit}
        aria-label={busy ? '中止生成' : '生成教具'}
        title={busy ? '中止生成' : '生成教具（Enter）'}
        className="flex shrink-0 items-center justify-center rounded-full transition-transform active:scale-95"
        style={{
          width: 48,
          height: 48,
          background: 'var(--action-primary)',
          color: 'var(--action-ink)',
        }}
      >
        {busy ? <IconStop size={18} /> : <IconArrowUp size={28} />}
      </button>
    </div>
  );
}
