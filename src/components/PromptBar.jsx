import React from 'react';
import CurriculumPicker from './CurriculumPicker.jsx';
import VoiceWave from './VoiceWave.jsx';
import { useVoiceInput, cloudAsrReady, transcribeBlob } from '../lib/voice.js';
import { IconVoice, IconArrowUp, IconStop, IconImage } from '../lib/icons.jsx';
import { compressImage, pickImageFile, isImageFile } from '../utils/imageCompress.js';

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
  image = null,
  onImageChange,
}) {
  const inputRef = React.useRef(null);
  const baseRef = React.useRef('');
  const fileRef = React.useRef(null);
  const home = variant === 'home';
  const [dragOver, setDragOver] = React.useState(false);
  const [imageBusy, setImageBusy] = React.useState(false);

  /** 收图 → 压缩 → 回传；任何失败都给居中 Toast，绝不静默 */
  const attachImage = React.useCallback(
    async (file) => {
      if (!file) return;
      if (!isImageFile(file)) {
        onToast?.({ kind: 'error', text: '只支持图片文件（PNG / JPG / WebP）' });
        return;
      }
      setImageBusy(true);
      try {
        const shot = await compressImage(file);
        onImageChange?.(shot);
        onToast?.({ kind: 'ok', text: `已添加图片 ${shot.width}×${shot.height}` });
      } catch (e) {
        onToast?.({ kind: 'error', text: e.message || '图片处理失败' });
      } finally {
        setImageBusy(false);
      }
    },
    [onImageChange, onToast],
  );

  /* 主区域粘贴：剪贴板里有图片就直接挂载（不影响文本粘贴） */
  React.useEffect(() => {
    const onPaste = (e) => {
      const file = pickImageFile(e.clipboardData);
      if (!file) return;
      e.preventDefault();
      attachImage(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [attachImage]);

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
      onDragOver={(e) => {
        if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        const file = pickImageFile(e.dataTransfer);
        setDragOver(false);
        if (!file) return;
        e.preventDefault();
        attachImage(file);
      }}
      style={{
        /* 首页：跟随共享容器；教具底栏：flex:1 1 0% 真实填满中间全部空间 */
        flex: home ? '0 0 auto' : '1 1 0%',
        width: home ? '100%' : 'auto',
        minWidth: 0,
        maxWidth: 'none',
        position: 'relative',
        outline: dragOver ? '2px dashed var(--accent)' : 'none',
        outlineOffset: dragOver ? -4 : 0,
        height: home ? 72 : 74,
        padding: '8px 24px',
        gap: 16,
      }}
    >
      {/* 已挂载图片：输入框上方的紧凑缩略图（不改变输入条高度，避免破坏底栏对齐） */}
      {image ? (
        <div
          data-image-preview
          className="lw-pop flex items-center gap-2"
          style={{
            position: 'absolute',
            left: 24,
            bottom: 'calc(100% + 8px)',
            padding: 6,
            borderRadius: 12,
            background: 'var(--surface)',
            border: '1px solid var(--hairline)',
            boxShadow: 'var(--shadow-card)',
            zIndex: 5,
          }}
        >
          <img
            src={image.dataUrl}
            alt="待识别图片"
            data-image-thumb
            style={{ width: 56, height: 42, objectFit: 'cover', borderRadius: 8, display: 'block' }}
          />
          <span style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>
            {image.width}×{image.height}
          </span>
          <button
            type="button"
            data-image-remove
            aria-label="移除图片"
            title="移除图片"
            onClick={() => onImageChange?.(null)}
            className="lw-press flex items-center justify-center rounded-full"
            style={{
              width: 22,
              height: 22,
              flexShrink: 0,
              color: 'var(--ink-2)',
              background: 'var(--fill)',
              border: 'none',
              cursor: 'pointer',
              fontSize: 14,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>
      ) : null}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        data-image-input
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files && e.target.files[0];
          e.target.value = '';
          if (f) attachImage(f);
        }}
      />
      <CurriculumPicker anchor={anchor} onChange={onAnchorChange} labelSize={18} triggerId={`${variant}-curriculum-trigger`} />

      <span aria-hidden="true" style={{ width: 1, height: 38, background: 'rgba(15,23,42,0.15)', flexShrink: 0 }} />

      <button
        type="button"
        data-image-button
        aria-label="上传图片"
        title={imageBusy ? '正在处理图片…' : '上传题目图片（也支持 Ctrl+V 粘贴 / 拖拽）'}
        onClick={() => fileRef.current?.click()}
        className="lw-press flex shrink-0 items-center justify-center rounded-full transition-colors"
        style={{
          width: 44,
          height: 44,
          color: image ? 'var(--accent)' : 'var(--ink-2)',
          background: image ? 'var(--accent-weak)' : 'transparent',
          opacity: imageBusy ? 0.5 : 1,
        }}
      >
        <IconImage size={24} />
      </button>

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
