import React from 'react';
import CurriculumPicker from './CurriculumPicker.jsx';
import VoiceWave from './VoiceWave.jsx';
import { useVoiceInput, cloudAsrReady, transcribeBlob } from '../lib/voice.js';
import { IconVoice, IconArrowUp, IconStop } from '../lib/icons.jsx';

/**
 * AI 输入条：首页大输入框与教具页 Dock 中胶囊的同一个实现。
 *
 *   [学段学科 ∨] │ [输入框 ……………………]  [秒表] [语音] [发送/中止]
 *
 * 语音：Web Audio 实时声纹 + SpeechRecognition 转文字，两者互相独立 ——
 * 文字通道挂了声纹照常工作，绝不出现"点了没反应"。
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
  const baseRef = React.useRef('');
  const home = variant === 'home';

  /* 云端 ASR 可用时优先走 /api/asr，否则保持浏览器识别（同一套 UI 与错误提示） */
  const [asrReady, setAsrReady] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    cloudAsrReady().then((v) => {
      if (alive) setAsrReady(v);
    });
    return () => {
      alive = false;
    };
  }, []);

  const voice = useVoiceInput({
    transcriber: asrReady ? transcribeBlob : null,
    onText: React.useCallback(
      (text, meta = {}) => {
        const base = baseRef.current || '';
        const sep = base && !/\s$/.test(base) ? ' ' : '';
        // 边说边出字：用当前累计识别结果替换上次预览，避免重复叠加
        onChange((base + sep + String(text || '')).trim());
        if (meta.final) baseRef.current = (base + sep + String(text || '')).trim();
      },
      [onChange],
    ),
    onError: React.useCallback(({ message }) => onToast?.({ kind: 'error', text: message }), [onToast]),
    onStateChange: React.useCallback(
      (state) => {
        if (state === 'transcribing') onToast?.({ kind: 'ok', text: '识别中…' });
        if (state === 'stopped') onToast?.({ kind: 'ok', text: '已结束语音输入' });
      },
      [onToast],
    ),
  });

  React.useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  // 生成开始就收起麦克风，避免和"生成中"状态叠在一起
  React.useEffect(() => {
    if (busy && voice.listening) voice.stop({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  const submit = () => {
    if (busy) return;
    if (voice.listening) voice.stop({ silent: true });
    onSubmit?.();
  };

  const toggleVoice = async () => {
    if (voice.listening) {
      voice.stop();
      return;
    }
    baseRef.current = value || '';
    const ok = await voice.start();
    if (ok) onToast?.({ kind: 'ok', text: '正在聆听，直接说教学需求即可' });
  };

  return (
    <div
      className="lw-dock-input flex items-center"
      data-prompt-bar={variant}
      style={{
        /* 首页：跟随共享容器；教具底栏：flex:1 1 auto 真实填满中间全部空间 */
        flex: home ? '0 0 auto' : '1 1 auto',
        width: home ? '100%' : 'auto',
        minWidth: 0,
        maxWidth: 'none',
        height: home ? 72 : 74,
        padding: '8px 24px',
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

      {/* 录音态：声纹 + 极简时长紧贴麦克风右侧（手部热区不动） */}
      {voice.listening && (
        <span className="flex shrink-0 items-center" style={{ gap: 8 }} data-voice-indicator>
          <VoiceWave level={voice.level} active height={24} />
          <span
            className="lw-timer"
            style={{ fontSize: 13, lineHeight: 1, color: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' }}
            data-voice-timer
          >
            {String(Math.floor(voice.seconds / 60)).padStart(2, '0')}:{String(voice.seconds % 60).padStart(2, '0')}
          </span>
        </span>
      )}

      <button
        type="button"
        onClick={toggleVoice}
        aria-label={voice.listening ? '停止语音输入' : '语音输入'}
        title={voice.listening ? '正在聆听…点击停止' : '语音输入'}
        data-voice-toggle
        className="lw-press flex shrink-0 items-center justify-center rounded-full transition-all"
        style={{
          width: 56,
          height: 56,
          color: voice.listening ? '#ffffff' : 'var(--ink)',
          background: voice.listening ? 'var(--accent)' : 'transparent',
          boxShadow: voice.listening ? '0 0 0 4px var(--accent-weak)' : 'none',
          animation: voice.listening ? 'lw-mic-breathe 1.8s ease-in-out infinite' : 'none',
        }}
      >
        {voice.listening ? (
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
            <rect x="4" y="4" width="14" height="14" rx="4" fill="currentColor" />
          </svg>
        ) : (
          <IconVoice size={32} />
        )}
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
