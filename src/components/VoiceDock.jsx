import React from 'react';
import { createPortal } from 'react-dom';
import { useVoiceInput, cloudAsrReady, transcribeBlob, speechSupported } from '../lib/voice.js';
import { fetchRecentScreenshots, hasNativeBridge, assetToDataUrl } from '../lib/screenshots.js';
import { compressImage, isImageFile } from '../utils/imageCompress.js';
import { GRADES, SUBJECTS_BY_GRADE, AUTO_ANCHOR } from '../lib/curriculum.js';

/**
 * VoiceDock · 教室触控主控台
 *
 * 75–86 寸无键鼠触控大屏：只有「点一下说话」+ 三个触控抽屉，没有键盘、没有粘贴、没有拖拽。
 * 一个组件两种页面（pageMode: home | detail），内部状态切换 8 个设计稿形态：
 *   待机 / 聆听 / 学科抽屉（自动·手动）/ 相册抽屉 / 详情页待机 / 详情页聆听（微调·重生成）
 *
 * 尺寸全部落在 4px 栅格：主控台 76 高、主按钮 60 高、两侧胶囊 48 高、抽屉 640 宽。
 */

const ACCENT = 'var(--vd-accent, #5b5ce6)';
const INK = 'var(--vd-ink, #111827)';

/* ── 极简线条图标（20/24 线稿，随 currentColor）── */
const Svg = ({ size = 20, children, viewBox = '0 0 24 24', strokeWidth = 1.8, ...rest }) => (
  <svg
    width={size}
    height={size}
    viewBox={viewBox}
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...rest}
  >
    {children}
  </svg>
);
const ICON = {
  mic: (s = 20) => (
    <Svg size={s}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
    </Svg>
  ),
  chevron: (s = 20, up = false) => (
    <Svg size={s} style={{ transform: up ? 'rotate(180deg)' : 'none', transition: 'transform 180ms ease' }}>
      <path d="M6 9.5l6 6 6-6" />
    </Svg>
  ),
  album: (s = 20) => (
    <Svg size={s}>
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <circle cx="8.4" cy="9.6" r="1.4" />
      <path d="M3.6 16.4L9 11.6l4.2 3.6 3-2.6 4.2 3.6" />
    </Svg>
  ),
  spark: (s = 20, color) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={color ? { color } : undefined}>
      <path d="M12 2.4l2.35 6.15L20.5 10.9l-6.15 2.35L12 19.4l-2.35-6.15L3.5 10.9l6.15-2.35L12 2.4Z" />
      <path d="M19.2 15.4l.85 2.2 2.2.85-2.2.85-.85 2.2-.85-2.2-2.2-.85 2.2-.85.85-2.2Z" opacity="0.55" />
    </svg>
  ),
  close: (s = 20) => (
    <Svg size={s}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  ),
  arrowUp: (s = 24) => (
    <Svg size={s}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </Svg>
  ),
  plus: (s = 24) => (
    <Svg size={s}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  ),
  paperclip: (s = 16) => (
    <Svg size={s}>
      <path d="M9 7v7a3 3 0 0 0 6 0V6a4 4 0 0 0-8 0v9a5 5 0 0 0 10 0V8" />
    </Svg>
  ),
};

/* 浮层双向动效：open=false 时先播放 220ms 退场再卸载 */
function usePresence(open, exitMs = 220) {
  const [mounted, setMounted] = React.useState(open);
  const [shown, setShown] = React.useState(open);
  React.useEffect(() => {
    let raf = 0;
    let timer = 0;
    if (open) {
      setMounted(true);
      raf = requestAnimationFrame(() => setShown(true));
    } else {
      setShown(false);
      timer = setTimeout(() => setMounted(false), exitMs);
    }
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [open, exitMs]);
  return { mounted, shown };
}

const EASE_IOS = 'cubic-bezier(0.32, 0.72, 0, 1)';

/* 「重做/换题」类意图：命中即整体重新生成。
   注意不要收录「换成」这类宽泛词——「把这个换成变量」属于微调，
   而「换成另一道题」由「另一道」命中，语义不冲突。 */
/* 「相册/截屏里的第 N 张」指代：返回 0/1/2，未命中返回 -1 */
export function pickAlbumIndex(text) {
  const s = String(text || '');
  if (/第\s*[三3]\s*张/.test(s)) return 2;
  if (/第\s*[二2]\s*张/.test(s)) return 1;
  if (/(相册第\s*[一1]\s*张|第\s*[一1]\s*张\s*(照片|图片|图|截图|截屏)|最近\s*(一张|那张)\s*(照片|截图|截屏))/.test(s)) return 0;
  return -1;
}

const REGEN_RE =
  /重新生成|重新做|重新出题|重新来|重做|重讲|再生成|做一个新|做个新|做一个新的|另做一个|换个|换一题|换一道|另一道|另一题|新建|新教具|换道题|换个题/;

export function pickIntent(text) {
  if (!text) return 'refine';
  return REGEN_RE.test(text) ? 'regen' : 'refine';
}

/* ── 20 根音柱：随麦克风电平起伏 ── */
function WaveBars({ level = 0, bars = 13, color = ACCENT }) {
  const amp = Math.max(0, Math.min(1, level));
  return (
    <div className="flex items-center justify-center" style={{ gap: 4, height: 34 }} data-voice-wave>
      {Array.from({ length: bars }).map((_, i) => {
        const d = Math.abs(i - (bars - 1) / 2) / ((bars - 1) / 2); // 0 中间 → 1 两端
        const shape = 1 - d * 0.75; // 中间高两端低的自然包络
        const jitter = 0.62 + 0.38 * Math.abs(Math.sin(i * 1.7 + amp * 6));
        const h = 6 + shape * (4 + amp * 26) * jitter;
        return (
          <span
            key={i}
            style={{
              width: 4,
              height: Math.round(h),
              borderRadius: 4,
              background: color,
              opacity: 0.55 + amp * 0.45,
              transform: 'scaleY(1)',
              transition: 'height 90ms linear, opacity 140ms linear',
              animation: amp < 0.06 ? `lw-voice-breathe 2.4s ease-in-out ${i * 0.09}s infinite` : 'none',
            }}
          />
        );
      })}
    </div>
  );
}

const glass = {
  background: 'var(--vd-glass, rgba(255,255,255,0.82))',
  border: '1px solid var(--vd-border, rgba(15,23,42,0.07))',
  boxShadow: '0 8px 12px rgba(17,24,39,0.12)',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
};

function Toggle({ on, onClick, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      style={{
        width: 38,
        height: 24,
        flexShrink: 0,
        borderRadius: 999,
        border: 'none',
        cursor: 'pointer',
        background: on ? ACCENT : '#d5d9e0',
        position: 'relative',
        transition: 'background 160ms ease',
      }}
      data-voice-toggle-auto
    >
      <span
        style={{
          position: 'absolute',
          top: 2,
          left: on ? 16 : 2,
          width: 20,
          height: 20,
          borderRadius: 999,
          background: '#fff',
          boxShadow: '0 1px 2px rgba(15,23,42,0.2)',
          transition: 'left 160ms cubic-bezier(.4,0,.2,1)',
        }}
      />
    </button>
  );
}

export default function VoiceDock({
  pageMode = 'home',
  inline = false,
  anchor,
  onAnchorChange,
  image = null,
  onImageChange,
  originalImage = null,
  onSubmit,
  busy = false,
  onToast,
  examples = [
    { label: '试试说：演示光的折射', text: '演示光的折射' },
    { label: '试试说：把相册第 1 张照片做成教具', text: '把相册第 1 张照片做成教具' },
  ],
  placeholder = '正在聆听，请直接说出教学想法...',
  centerIn = null,
}) {
  const home = pageMode === 'home';
  /* inline：详情页底部行内嵌；fixed：首页底部悬浮（bottom: 24）*/
  /* 所有浮层都相对「主控台」绝对定位，永远不参与文档流，展开/收起不影响任何兄弟元素 */
  const consoleWrapStyle = { position: 'relative', display: 'flex', justifyContent: 'center', ...(inline ? {} : { width: '100%' }) };
  const [text, setText] = React.useState('');
  const [open, setOpen] = React.useState(false); // 转写浮层
  const [paused, setPaused] = React.useState(false);
  const [drawer, setDrawer] = React.useState(null); // 'subject' | 'album' | null
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [auto, setAuto] = React.useState(!anchor?.grade || !anchor?.subject);
  const [grade, setGrade] = React.useState(anchor?.grade || '高中');
  const [subject, setSubject] = React.useState(anchor?.subject || '物理');
  const [pendingPick, setPendingPick] = React.useState(null);
  const [asrReady, setAsrReady] = React.useState(false);
  const [imageBusy, setImageBusy] = React.useState(false);
  const [recentShots, setRecentShots] = React.useState([]);
  const [shotsNative, setShotsNative] = React.useState(false);
  /* 第 4 格：本地导入的图片（原地替换掉虚线框，不新增卡片） */
  const [localShot, setLocalShot] = React.useState(null);
  const fileRef = React.useRef(null);
  const baseRef = React.useRef('');
  const rootRef = React.useRef(null);
  const [bounds, setBounds] = React.useState(null);

  /* 首页：实测右侧主内容区（扣除侧栏后的区域）的左右边界，用它来居中，而不是全屏 50% */
  React.useEffect(() => {
    if (inline || !centerIn) return undefined;
    const el = document.querySelector(centerIn);
    if (!el) return undefined;
    const update = () => {
      const r = el.getBoundingClientRect();
      setBounds({ left: Math.round(r.left), width: Math.round(r.width) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [inline, centerIn]);
  const transcriptRef = React.useRef(null);

  /* 新内容进来就把转写框滚到底，最新说的话始终可见 */
  React.useEffect(() => {
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text]);

  React.useEffect(() => {
    let alive = true;
    cloudAsrReady().then((v) => alive && setAsrReady(v));
    return () => {
      alive = false;
    };
  }, []);

  /* 有 Web Speech API 就用它：continuous + interimResults，边说边出字；
     只有在浏览器不支持时才把云端 ASR 当文字通道（说完再出整段）。 */
  const srOk = React.useMemo(() => speechSupported(), []);
  const voice = useVoiceInput({
    /* 主通道：每 2s 切片上传 /api/asr（国内网络与未来的 APK 都可用）；
       未配置 ASR 时 hook 自动退回浏览器 SpeechRecognition。 */
    transcriber: asrReady ? transcribeBlob : null,
    onText: React.useCallback((chunk) => {
      // hook 每次回调的都是「当前完整文本」（final+interim），直接覆盖即刻显示
      setText(String(chunk || '').trim());
    }, []),
    onError: React.useCallback(
      ({ message } = {}) => {
        onToast?.({ kind: 'error', text: message || '未检测到麦克风，可直接点击上方快捷指令体验' });
        setOpen(false);
      },
      [onToast],
    ),
  });

  /* 生成中：自动收麦，避免和加载态叠加 */
  React.useEffect(() => {
    if (busy && voice.listening) voice.stop({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  /* 相册数据源：原生桥优先，Web 回退演示样图（异步、失败不阻断） */
  React.useEffect(() => {
    let alive = true;
    setShotsNative(hasNativeBridge());
    fetchRecentScreenshots(3)
      .then((list) => alive && setRecentShots(list))
      .catch(() => alive && setRecentShots([]));
    return () => {
      alive = false;
    };
  }, []);

  /* 点空白处收起抽屉 */
  React.useEffect(() => {
    if (!drawerOpen) return undefined;
    const onDown = (e) => {
      if (rootRef.current && rootRef.current.contains(e.target)) return;
      setDrawerOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [drawerOpen]);

  const toast = (text, kind = 'ok') => onToast?.({ kind, text });

  const openDrawer = (name) => {
    if (drawer === name && drawerOpen) {
      setDrawerOpen(false);
      return;
    }
    setDrawer(name);
    setDrawerOpen(true);
  };
  const closeDrawer = () => setDrawerOpen(false);

  /* 三个浮层的存在性与进退场 */
  const cardP = usePresence(open);
  const subjectP = usePresence(drawer === 'subject' && drawerOpen);
  const albumP = usePresence(drawer === 'album' && drawerOpen);

  /* 全部退场结束再清空抽屉名，避免退场瞬间内容消失 */
  React.useEffect(() => {
    if (!drawerOpen && !subjectP.mounted && !albumP.mounted) setDrawer(null);
  }, [drawerOpen, subjectP.mounted, albumP.mounted]);

  const layerMotion = (shown) => ({
    position: 'absolute',
    bottom: 'calc(100% + 12px)',
    left: '50%',
    zIndex: 5,
    transformOrigin: 'bottom center',
    opacity: shown ? 1 : 0,
    transform: `translateX(-50%) translateY(${shown ? 0 : 12}px) scale(${shown ? 1 : 0.96})`,
    transition: `opacity ${shown ? 300 : 220}ms ${EASE_IOS}, transform ${shown ? 300 : 220}ms ${EASE_IOS}`,
    pointerEvents: shown ? 'auto' : 'none',
    willChange: 'opacity, transform',
  });

  /* 任意浮层展开 → 快捷气泡原地淡出（不位移、不卸载） */
  const layerOpen = open || drawerOpen;

  /* ── 语音：点一下开始 / 点声波暂停 ── */
  const startListening = async () => {
    if (busy || voice.listening) return;
    /* 相册抽屉与语音浮层互斥：先收起抽屉，保留已选图片 */
    setDrawerOpen(false);
    setOpen(true);
    setPaused(false);
    baseRef.current = '';
    setText('');
    if (voice.supported === false && !asrReady) {
      onToast?.({ kind: 'error', text: '未检测到麦克风，可直接点击上方快捷指令体验' });
      setOpen(false);
      return;
    }
    const ok = await voice.start();
    if (!ok) {
      setOpen(false);
      onToast?.({ kind: 'error', text: '未检测到麦克风，可直接点击上方快捷指令体验' });
    }
  };

  /* 再点一次声波胶囊：停止收音并收起浮层（与「取消发送」一致）*/
  const stopAndClose = () => {
    voice.stop({ silent: true });
    setOpen(false);
    setText('');
    baseRef.current = '';
  };

  const cancel = () => {
    voice.stop({ silent: true });
    setOpen(false);
    setPaused(false);
    setText('');
    baseRef.current = '';
  };

  /* 挂载了「与当前教具原图不同」的新图片 → 最高优先级按重新生成处理 */
  const hasNewImage = !!image && !!image.dataUrl && image.dataUrl !== originalImage;
  const intent = pickIntent(text);
  const effectiveIntent = home ? 'regen' : hasNewImage ? 'regen' : intent;
  const submitLabel = home ? '立即生成' : effectiveIntent === 'regen' ? '重新生成' : '微调教具';
  const canSubmit = !!text.trim() && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    const value = text.trim();
    let shot = image;
    /* 口述「相册第 1/2/3 张」但没手动挂图：先自动取图，再带上图片一起提交 */
    if (!shot) {
      const idx = pickAlbumIndex(value);
      if (idx >= 0) {
        shot = await getAlbumImageByIndex(idx);
        if (!shot) return;
        onImageChange?.(shot);
      }
    }
    voice.stop({ silent: true });
    setOpen(false);
    setPaused(false);
    setText('');
    baseRef.current = '';
    onSubmit?.(value, { intent: effectiveIntent, anchor: auto ? null : { grade, subject }, image: shot });
  };

  /* ── 学科抽屉 ── */
  const anchorLabel = auto || !anchor?.grade || !anchor?.subject ? '自动识别' : `${anchor.grade} · ${anchor.subject}`;

  const chooseSubject = (name) => {
    setSubject(name);
    setPendingPick(name);
    setTimeout(() => {
      onAnchorChange?.({ grade, subject: name });
      setPendingPick(null);
      setDrawerOpen(false);
      toast(`${grade} · ${name} 已生效`);
    }, 150);
  };

  const toggleAuto = (next) => {
    setAuto(next);
    if (next) {
      onAnchorChange?.(AUTO_ANCHOR);
    } else {
      setDrawer('subject');
      setDrawerOpen(true);
    }
  };

  /* ── 相册 ── */
  const attachFile = async (file) => {
    if (!file) return;
    if (!isImageFile(file)) {
      toast('只支持图片文件（PNG / JPG / WebP）', 'error');
      return;
    }
    setImageBusy(true);
    try {
      const shot = await compressImage(file);
      const name = `本地导入_${new Date().toTimeString().slice(0, 5).replace(':', '')}.png`;
      const entry = { ...shot, name, id: `local-${Date.now()}` };
      /* 原地替换第 4 格：不新增卡片、不撑高面板 */
      setLocalShot(entry);
      onImageChange?.(entry);
      toast(`已附原图 ${shot.width}×${shot.height}`);
    } catch (e) {
      toast(e.message || '图片处理失败', 'error');
    } finally {
      setImageBusy(false);
    }
  };

  /**
   * 按序号取相册图片（0 = 第 1 张）。
   * APK：取原生桥接返回的真实最近截屏；Web：取相册抽屉里的真题样图。
   * 取不到时给出提示并打开相册抽屉，绝不静默发空图请求。
   */
  const getAlbumImageByIndex = async (index = 0) => {
    let list = recentShots;
    if (!list.length) {
      try {
        list = await fetchRecentScreenshots(3);
        setRecentShots(list);
      } catch {
        list = [];
      }
    }
    const shot = list[index];
    if (!shot) {
      toast('未读取到相册截屏，请先截屏或手动导入', 'error');
      setDrawer('album');
      setDrawerOpen(true);
      return null;
    }
    try {
      const dataUrl = await assetToDataUrl(shot.dataUrl);
      return { id: shot.id, dataUrl, width: 0, height: 0, bytes: 0, name: shot.name };
    } catch {
      toast('图片读取失败，请手动导入', 'error');
      return null;
    }
  };

  const selectSample = async (sample) => {
    if (image && image.name === sample.name) {
      onImageChange?.(null);
      return;
    }
    try {
      const dataUrl = await assetToDataUrl(sample.dataUrl);
      onImageChange?.({ id: sample.id, dataUrl, width: 0, height: 0, bytes: 0, name: sample.name });
    } catch (e) {
      toast(e.message || '图片读取失败', 'error');
    }
  };

  /* ── 渲染 ── */
  const cardW = 640;

  const subjectDrawer = (
    <div
      data-voice-drawer="subject"
      style={{
        ...glass,
        width: cardW,
        borderRadius: 20,
        background: 'var(--vd-card, #fff)',
        animation: 'lw-drawer-up 180ms cubic-bezier(.32,.72,0,1)',
      }}
    >
      <div className="flex items-center justify-between" style={{ padding: '19px 23px 16px', borderBottom: '1px solid var(--vd-border, rgba(15,23,42,0.07))' }}>
        <span style={{ fontSize: 20, fontWeight: 700, color: INK, lineHeight: 1.5 }}>选择学科</span>
        <button
          type="button"
          aria-label="关闭学科抽屉"
          data-voice-close
          onClick={closeDrawer}
          className="lw-press"
          style={{ width: 44, height: 44, display: 'grid', placeItems: 'center', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--vd-ink-2, #525b6b)' }}
        >
          {ICON.close(22)}
        </button>
      </div>

      <div style={{ padding: '12px 23px 8px' }}>
        <button
          type="button"
          onClick={() => toggleAuto(!auto)}
          className="flex w-full items-center justify-between"
          style={{ height: 48, padding: '0 8px', background: 'transparent', border: 'none', cursor: 'pointer' }}
        >
          <span className="flex items-center" style={{ gap: 12 }}>
            <span data-voice-spark style={{ color: auto ? ACCENT : '#9CA3AF', display: 'flex' }}>{ICON.spark(20)}</span>
            <span className="flex flex-col items-start" style={{ gap: 4 }}>
              <span style={{ fontSize: 16, fontWeight: 500, lineHeight: '24px', color: auto ? ACCENT : 'var(--vd-ink-2, #525b6b)' }}>智能自动识别</span>
              <span style={{ fontSize: 12, color: 'var(--vd-muted, #94a3b8)' }}>关闭后可手动指定学段与学科</span>
            </span>
          </span>
          <Toggle on={auto} onClick={() => toggleAuto(!auto)} label="智能自动识别" />
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateRows: auto ? '0fr' : '1fr',
          transition: `grid-template-rows 320ms ${EASE_IOS}`,
        }}
        data-voice-panel
        aria-hidden={auto || undefined}
      >
        <div
          style={{
            overflow: 'hidden',
            opacity: auto ? 0 : 1,
            pointerEvents: auto ? 'none' : 'auto',
            transition: `opacity 320ms ${EASE_IOS}`,
          }}
        >
        <div style={{ padding: '4px 23px 20px' }}>
          <div style={{ fontSize: 18, fontWeight: 500, color: 'var(--vd-ink-2, #525b6b)', marginBottom: 8 }}>学段</div>
          <div
            className="flex"
            style={{ height: 48, padding: 4, background: 'var(--vd-pill, #f3f4f6)', borderRadius: 12, gap: 4 }}
            data-voice-grades
          >
            {GRADES.map((g) => {
              const on = g === grade;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrade(g)}
                  style={{
                    flex: 1,
                    height: 40,
                    borderRadius: 8,
                    border: 'none',
                    cursor: 'pointer',
                    background: on ? 'var(--vd-card, #fff)' : 'transparent',
                    color: on ? ACCENT : INK,
                    fontWeight: on ? 500 : 400,
                    fontSize: 16,
                    boxShadow: on ? '0 4px 12px rgba(15,23,42,0.06), 0 1px 2px rgba(15,23,42,0.04)' : 'none',
                    transition: 'background 140ms ease, color 140ms ease',
                  }}
                >
                  {g}
                </button>
              );
            })}
          </div>

          <div style={{ fontSize: 18, fontWeight: 500, color: 'var(--vd-ink-2, #525b6b)', margin: '20px 0 8px' }}>学科</div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }} data-voice-subjects>
            {(SUBJECTS_BY_GRADE[grade] || []).map((s) => {
              const on = pendingPick === s || (!pendingPick && anchor?.subject === s && anchor?.grade === grade);
              return (
                <button
                  key={s}
                  type="button"
                  data-voice-subject={s}
                  onClick={() => chooseSubject(s)}
                  style={{
                    height: 48,
                    borderRadius: 12,
                    border: `1px solid ${on ? ACCENT : 'var(--vd-muted, #94a3b8)'}`,
                    background: on ? 'var(--vd-accent-weak, rgba(91,92,230,0.05))' : 'var(--vd-card, #fff)',
                    color: on ? ACCENT : INK,
                    fontWeight: on ? 500 : 400,
                    fontSize: 16,
                    cursor: 'pointer',
                    transition: 'background 120ms ease, border-color 120ms ease, color 120ms ease',
                  }}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>
        </div>
      </div>
    </div>
  );

  const albumDrawer = (
    <div
      data-voice-drawer="album"
      style={{
        ...glass,
        width: cardW,
        borderRadius: 20,
        background: 'var(--vd-card, #fff)',
        animation: 'lw-drawer-up 180ms cubic-bezier(.32,.72,0,1)',
      }}
    >
      <div style={{ padding: '23px 19px 16px', borderBottom: '1px solid var(--vd-border, rgba(15,23,42,0.07))' }}>
        <span style={{ fontSize: 20, fontWeight: 700, color: INK }}>大屏相册 / 最近截屏</span>
      </div>

      <div className="grid grid-cols-4" style={{ gap: 12, padding: '24px 19px 28px', alignItems: 'stretch' }}>
        {recentShots.map((s) => {
          const on = image?.name === s.name;
          return (
            <button
              key={s.id || s.name}
              type="button"
              data-voice-album-item={s.name}
              onClick={() => selectSample(s)}
              style={{
                position: 'relative',
                width: '100%',
                height: 108,
                padding: 0,
                border: `2px solid ${on ? ACCENT : 'transparent'}`,
                borderRadius: 12,
                overflow: 'hidden',
                cursor: 'pointer',
                background: 'var(--vd-subtle, #f7f8fa)',
                display: 'block',
              }}
            >
              <img src={s.dataUrl} alt={s.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              {on ? (
                <span
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 20,
                    height: 20,
                    borderRadius: 999,
                    background: ACCENT,
                    color: 'var(--vd-on-brand, #fff)',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 12,
                  }}
                >
                  ✓
                </span>
              ) : null}
            </button>
          );
        })}

        {shotsNative && recentShots.length === 0 ? (
          <div
            data-voice-album-empty
            className="flex items-center justify-center text-center"
            style={{
              width: '100%',
              height: 108,
              borderRadius: 12,
              background: 'var(--vd-subtle, #f7f8fa)',
              color: 'var(--vd-muted, #94a3b8)',
              fontSize: 14,
              lineHeight: 1.5,
              padding: '0 12px',
            }}
          >
            暂无最近截屏
          </div>
        ) : null}

        {localShot && image && image.id === localShot.id ? (
          <button
            type="button"
            data-voice-album-item={localShot.name}
            data-voice-album-local="true"
            onClick={() => {
              onImageChange?.(null);
              setLocalShot(null);
            }}
            style={{
              position: 'relative',
              width: '100%',
              height: 108,
              padding: 0,
              border: `2px solid ${ACCENT}`,
              borderRadius: 12,
              overflow: 'hidden',
              cursor: 'pointer',
              background: 'var(--vd-subtle, #f7f8fa)',
              display: 'block',
            }}
          >
            <img src={localShot.dataUrl} alt={localShot.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            <span
              style={{
                position: 'absolute',
                top: 6,
                right: 6,
                width: 20,
                height: 20,
                borderRadius: 999,
                background: ACCENT,
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
                fontSize: 12,
              }}
            >
              ✓
            </span>
          </button>
        ) : (
        <button
          type="button"
          data-voice-album-import
          onClick={() => fileRef.current?.click()}
          className="lw-press flex flex-col items-center justify-center"
          style={{
            width: '100%',
            height: '100%',
            minHeight: 108,
            gap: 6,
            borderRadius: 12,
            border: '1px dashed var(--vd-ink-2, #525b6b)',
            background: 'transparent',
            color: 'var(--vd-ink-2, #525b6b)',
            fontSize: 16,
            cursor: 'pointer',
            opacity: imageBusy ? 0.5 : 1,
          }}
        >
          {ICON.plus(24)}
          <span>{imageBusy ? '处理中…' : '导入本地图片'}</span>
        </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          data-voice-file
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files && e.target.files[0];
            e.target.value = '';
            attachFile(f);
          }}
        />
      </div>

      <div
        className="flex items-center justify-between"
        style={{
          padding: '16px 23px 20px',
          borderTop: '1px solid var(--vd-border, rgba(15,23,42,0.07))',
        }}
      >
        <button
          type="button"
          data-voice-album-cancel
          onClick={() => {
            onImageChange?.(null);
            setLocalShot(null);
            closeDrawer();
          }}
          className="lw-press flex items-center"
          style={{ height: 48, padding: '0 12px', gap: 8, background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 16, color: INK }}
        >
          {ICON.close(22)}
          取消
        </button>
        <button
          type="button"
          data-voice-album-confirm
          disabled={!image}
          onClick={() => {
            if (!image) return;
            closeDrawer();
            toast('已确认添加原图');
          }}
          className="lw-press flex items-center"
          style={{
            height: 48,
            padding: '0 28px',
            gap: 8,
            borderRadius: 999,
            border: 'none',
            cursor: image ? 'pointer' : 'not-allowed',
            background: image ? ACCENT : '#c7c9f2',
            color: '#fff',
            fontSize: 16,
            fontWeight: 500,
          }}
        >
          确认添加
        </button>
      </div>
    </div>
  );

  const listeningCard = (
    <div
      data-voice-card
      style={{
        ...glass,
        width: cardW,
        minHeight: 248,
        borderRadius: 24,
        background: 'var(--vd-card, #fff)',
        padding: '19px 23px 0',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        data-voice-transcript
        style={{
          fontSize: 24,
          lineHeight: 1.5,
          color: text.trim() ? INK : 'var(--vd-muted, #94a3b8)',
          minHeight: 64,
          maxHeight: 200,
          overflowY: 'auto',
          wordBreak: 'break-word',
          scrollBehavior: 'smooth',
        }}
        ref={transcriptRef}
      >
        {text.trim() ? text : voice.listening && voice.level > 0.04 ? '正在聆听并实时识别中...' : placeholder}
      </div>

      {image ? (
        <div className="flex items-center" style={{ marginTop: 12, width: 'fit-content', height: 32, padding: '0 12px', gap: 8, borderRadius: 8, background: 'var(--vd-subtle, #eef1f5)' }} data-voice-attachment>
          <span style={{ color: 'var(--vd-ink-2, #525b6b)' }}>{ICON.paperclip(16)}</span>
          <span style={{ fontSize: 16, color: 'var(--vd-ink-2, #525b6b)', whiteSpace: 'nowrap' }}>已关联：{image.name}</span>
          <button
            type="button"
            aria-label="移除关联图片"
            onClick={() => onImageChange?.(null)}
            style={{ width: 24, height: 24, display: 'grid', placeItems: 'center', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--vd-ink-2, #525b6b)' }}
          >
            {ICON.close(16)}
          </button>
        </div>
      ) : null}

      <div className="flex items-center justify-between" style={{ marginTop: 'auto', paddingTop: 16, paddingBottom: 20, borderTop: '1px solid var(--vd-border, rgba(15,23,42,0.07))' }}>
        <button
          type="button"
          data-voice-cancel
          onClick={cancel}
          className="lw-press flex items-center"
          style={{ height: 48, padding: '0 12px', gap: 8, background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 16, color: INK }}
        >
          {ICON.close(22)}
          取消发送
        </button>
        <button
          type="button"
          data-voice-submit
          disabled={!canSubmit}
          onClick={submit}
          className="lw-press flex items-center"
          style={{
            height: 48,
            padding: '0 28px',
            gap: 8,
            borderRadius: 999,
            border: 'none',
            cursor: canSubmit ? 'pointer' : 'not-allowed',
            background: canSubmit ? ACCENT : '#c7c9f2',
            color: '#fff',
            fontSize: 16,
            fontWeight: 500,
          }}
        >
          {ICON.arrowUp(22)}
          {submitLabel}
        </button>
      </div>
    </div>
  );

  const busyLabel = busy ? '正在生成教具…' : null;

  const dockContent = (
    <div
      ref={rootRef}
      data-voice-dock={pageMode}
      style={
        inline
          ? { position: 'relative', flex: '0 0 auto', width: 'fit-content', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }
          : {
              position: 'fixed',
              left: bounds ? bounds.left : 0,
              width: bounds ? bounds.width : '100vw',
              right: 'auto',
              boxSizing: 'border-box',
              bottom: 24,
              zIndex: 40,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
              pointerEvents: 'none',
            }
      }
    >
      {/* 快捷语音示范（仅首页、未聆听时）*/}
      {home ? (
        <div
          className="flex"
          data-voice-examples
          data-hidden={layerOpen || !!image ? 'true' : 'false'}
          style={{
            gap: 12,
            opacity: layerOpen || !!image ? 0 : 1,
            pointerEvents: layerOpen || !!image ? 'none' : 'auto',
            transition: `opacity 200ms ${EASE_IOS}`,
          }}
        >
          {examples.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={async () => {
                if (busy) return;
                let shot = image;
                const idx = pickAlbumIndex(ex.text);
                if (idx >= 0) {
                  shot = await getAlbumImageByIndex(idx);
                  if (!shot) return;
                  onImageChange?.(shot);
                }
                onSubmit?.(ex.text, { intent: 'regen', anchor: auto ? null : { grade, subject }, image: shot });
              }}
              className="lw-press"
              style={{
                height: 48,
                padding: '0 20px',
                borderRadius: 999,
                border: '1px solid var(--vd-border, rgba(15,23,42,0.07))',
                background: 'var(--vd-card, #fff)',
                color: INK,
                fontSize: 16,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>
      ) : null}

      <div style={consoleWrapStyle} data-voice-console-wrap>
      {cardP.mounted ? (
        <div style={layerMotion(cardP.shown)} data-voice-layer="card">
          {listeningCard}
        </div>
      ) : null}
      {subjectP.mounted && drawer === 'subject' ? (
        <div style={layerMotion(subjectP.shown)} data-voice-layer="subject">
          {subjectDrawer}
        </div>
      ) : null}
      {albumP.mounted && drawer === 'album' ? (
        <div style={layerMotion(albumP.shown)} data-voice-layer="album">
          {albumDrawer}
        </div>
      ) : null}

      {/* 已选原图：常驻缩略图胶囊（说话前就能确认挂载状态） */}
      {image && !open && drawer !== 'album' ? (
        <div
          data-voice-attached-chip
          className="lw-press flex items-center"
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 8px)',
            left: '50%',
            transform: 'translateX(-50%)',
            height: 36,
            padding: '0 10px 0 6px',
            gap: 8,
            borderRadius: 999,
            background: 'var(--vd-card, #fff)',
            border: '1px solid var(--vd-border, rgba(15,23,42,0.07))',
            boxShadow: '0 6px 16px rgba(15,23,42,0.10)',
            fontSize: 13,
            color: 'var(--vd-ink-2, #525b6b)',
            whiteSpace: 'nowrap',
            zIndex: 6,
            pointerEvents: 'auto',
          }}
        >
          <img src={image.dataUrl} alt="已附原图" style={{ width: 44, height: 24, objectFit: 'cover', borderRadius: 6, display: 'block' }} />
          已附原图
          <button
            type="button"
            data-voice-attached-remove
            aria-label="移除已附原图"
            onClick={() => onImageChange?.(null)}
            style={{ width: 20, height: 20, display: 'grid', placeItems: 'center', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--vd-muted, #94a3b8)', fontSize: 14, lineHeight: 1 }}
          >
            ×
          </button>
        </div>
      ) : null}

      {/* 主控台 */}
      <div
        data-voice-console
        className="flex items-center"
        style={{
          ...glass,
          height: 76,
          padding: '0.75rem',
          gap: '0.75rem',
          borderRadius: 999,
          pointerEvents: 'auto',
          opacity: busy ? 0.72 : 1,
          ...(inline ? { width: 'auto' } : null),
        }}
      >
        <button
          type="button"
          data-voice-anchor
          aria-expanded={drawerOpen && drawer === 'subject'}
          disabled={busy}
          onClick={() => openDrawer('subject')}
          className="lw-press flex items-center justify-center"
          style={{
            height: 48,
            minWidth: '8rem',
            padding: '0 1.25rem',
            gap: '0.5rem',
            borderRadius: 999,
            border: 'none',
            background: 'var(--vd-pill, #f3f4f6)',
            color: INK,
            fontSize: '1rem',
            fontWeight: 500,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {anchorLabel}
          {ICON.chevron(20, drawerOpen && drawer === 'subject')}
        </button>

        {open ? (
          <button
            type="button"
            data-voice-wave
            aria-label="停止聆听并收起"
            onClick={stopAndClose}
            className="flex items-center justify-center"
            style={{
              height: 60,
              minWidth: '14.5rem',
              padding: '0 2.25rem',
              borderRadius: 999,
              border: 'none',
              background: 'var(--vd-pill, #f3f4f6)',
              cursor: 'pointer',
              transition: `width 300ms ${EASE_IOS}, background-color 300ms ${EASE_IOS}, transform 200ms ${EASE_IOS}`,
            }}
          >
            <WaveBars level={voice.level} bars={13} />
          </button>
        ) : (
          <button
            type="button"
            data-voice-main
            aria-label={home ? '点击说出教学想法' : '说出想法来微调或重新生成教具'}
            disabled={busy}
            onClick={startListening}
            className="lw-press flex items-center justify-center"
            style={{
              height: 60,
              minWidth: home ? '14.5rem' : 0,
              padding: '0 2.25rem',
              gap: '0.75rem',
              borderRadius: 999,
              border: 'none',
              background: INK,
              color: 'var(--vd-on-brand, #fff)',
              fontSize: '1rem',
              fontWeight: 700,
              transition: `width 300ms ${EASE_IOS}, background-color 300ms ${EASE_IOS}, transform 200ms ${EASE_IOS}`,
              cursor: busy ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ color: 'var(--vd-on-brand, #fff)' }}>{ICON.mic(20)}</span>
            {busy ? busyLabel : home ? '点击说出教学想法' : '说出想法来微调/重新生成教具'}
          </button>
        )}

        <button
          type="button"
          data-voice-album
          disabled={busy}
          aria-expanded={drawerOpen && drawer === 'album'}
          onClick={() => openDrawer('album')}
          className="lw-press relative flex items-center justify-center"
          style={{
            height: 48,
            minWidth: '8rem',
            padding: '0 1.25rem',
            gap: '0.5rem',
            borderRadius: 999,
            border: 'none',
            background: 'var(--vd-pill, #f3f4f6)',
            color: INK,
            fontSize: '1rem',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          {ICON.album(20)}
          相册
          {image ? (
            <span
              data-voice-album-dot
              style={{ width: 6, height: 6, borderRadius: 999, background: ACCENT, marginLeft: 6, flexShrink: 0 }}
            />
          ) : null}
        </button>
      </div>
      </div>
    </div>
  );

  /* 首页：portal 到 body（祖先有 transform 时，fixed 会被当成 absolute 定位到祖先） */
  return inline ? dockContent : createPortal(dockContent, document.body);
}
