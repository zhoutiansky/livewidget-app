import React from 'react';
import { createPortal } from 'react-dom';
import Sidebar from './components/Sidebar.jsx';
import HomeView from './components/HomeView.jsx';
import LibraryView from './components/LibraryView.jsx';
import PlazaView from './components/PlazaView.jsx';
import Dock from './components/Dock.jsx';
import Sheet from './components/Sheet.jsx';
import AnnotationLayer from './components/AnnotationLayer.jsx';
import QuestionCard from './components/QuestionCard.jsx';
import GenerationOverlay from './components/GenerationOverlay.jsx';
import { Stage as TimelineStage, Controls as TimelineControls, makeInitialState as timelineInit } from './stages/TimelineMapStage.jsx';
import { Stage as CanvasStage, Controls as CanvasControls, makeInitialState as canvasInit } from './stages/InteractiveCanvasStage.jsx';
import { Stage as AnatomyStage, Controls as AnatomyControls, makeInitialState as anatomyInit } from './stages/AnatomyBlockStage.jsx';
import { PRESETS } from './lib/presets.js';
import { accentForSubject } from './lib/subjectAccent.js';
import { PLAZA, PLAZA_BY_KEY } from './lib/plaza.js';
import { RailSlotProvider } from './lib/railSlot.jsx';
import { loadAnchor, saveAnchor, toPayload, labelOf } from './lib/curriculum.js';
import { useLibrary, upsertWidget, renameLibraryItem, removeLibraryItem, listLibrary } from './lib/storage.js';
import { shouldKeepBase } from './lib/intent.js';
import { DEFAULT_IMAGE_PROMPT } from './utils/imageCompress.js';
import { generateWidget, offlineRoute } from './lib/deepseek.js';
import { validateWidget } from '../skill/scripts/contract.mjs';
import schema from '../skill/schema.json';

const W = 1920;
const H = 1080;

const STAGE_META = {
  TimelineMapStage: { init: timelineInit, Stage: TimelineStage, Controls: TimelineControls, label: '时空叙事模板' },
  InteractiveCanvasStage: { init: canvasInit, Stage: CanvasStage, Controls: CanvasControls, label: '动态实验模板' },
  AnatomyBlockStage: { init: anatomyInit, Stage: AnatomyStage, Controls: AnatomyControls, label: '结构解剖模板' },
};

const PRESET_BY_KEY = Object.fromEntries(PRESETS.map((p) => [p.key, p]));
const KEY_BY_TITLE = Object.fromEntries(PRESETS.map((p) => [p.model.meta.title, p.key]));
const PLAZA_KEY_BY_TITLE = Object.fromEntries(PLAZA.map((p) => [p.widget.meta.title, p.key]));
const keyOfTitle = (title) => KEY_BY_TITLE[title] || PLAZA_KEY_BY_TITLE[title];

const TTL = (kind) => (kind === 'error' ? 3200 : 2000);
const clampText = (s, n = 72) => (s && s.length > n ? `${s.slice(0, n)}…` : s);

function useFitScale() {
  const [scale, setScale] = React.useState(1);
  React.useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / W, window.innerHeight / H));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return scale;
}

/** 把固定设计尺寸的舞台等比缩放并居中到可用区域（只缩放舞台，不缩放整页） */
function StageFit({ designW, designH, children, onScale }) {
  const ref = React.useRef(null);
  const onScaleRef = React.useRef(onScale);
  onScaleRef.current = onScale;
  const [box, setBox] = React.useState({ w: 0, h: 0 });
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = box.w > 0 && box.h > 0 ? Math.min(box.w / designW, box.h / designH) : 1;
  React.useEffect(() => {
    onScaleRef.current?.(scale);
    const t = requestAnimationFrame(() => window.dispatchEvent(new Event('lw:stage-scale')));
    return () => cancelAnimationFrame(t);
  }, [scale]);
  return (
    <div
      ref={ref}
      data-stage-fit
      style={{ position: 'relative', flex: 1, minWidth: 0, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
    >
      <div
        data-stage-design
        style={{
          width: designW,
          height: designH,
          flex: 'none',
          display: 'flex',
          flexDirection: 'column',
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** URL 契约：/ 默认首页；?preset=sushi 直达教具页；?theme=board；?json=1 打开 JSON 抽屉 */
function readUrlState() {
  const q = new URLSearchParams(window.location.search);
  const presetKey = q.get('preset');
  const plazaEntry = presetKey ? PLAZA_BY_KEY[presetKey] : null;
  const preset = PRESET_BY_KEY[presetKey] || (plazaEntry ? { key: presetKey, model: plazaEntry.widget } : PRESETS[0]);
  const meta = STAGE_META[preset.model.template];
  const base = meta.init(preset.model);
  const theme = q.get('theme') === 'board' ? 'board' : 'paper';
  const viewParam = q.get('view');
  const view = viewParam === 'library' || viewParam === 'plaza' ? viewParam : presetKey ? 'teach' : 'home';
  return {
    view,
    presetKey: preset.key,
    model: preset.model,
    theme,
    json: q.get('json') === '1',
    cover: q.get('cover') === '1',
    orb: q.get('orb') === '1',   // 设计调试：静态渲染光球浮层，便于快速迭代材质
    state: {
      ...base,
      ...(q.has('angle') ? { angle: Number(q.get('angle')) } : {}),
      ...(q.has('mode') ? { mode: q.get('mode') } : {}),
      ...(q.has('selected') ? { selected: q.get('selected') } : {}),
      ...(q.has('variant') ? { variant: q.get('variant') } : {}),
      ...(q.has('compare') ? { compare: q.get('compare') === '1' } : {}),
      ...(q.has('active') ? { active: Number(q.get('active')) } : {}),
    },
  };
}

export default function App() {
  const boot = React.useMemo(readUrlState, []);
  const scale = useFitScale();

  const [view, setView] = React.useState(boot.view);
  const [presetKey, setPresetKey] = React.useState(boot.presetKey);
  const [theme, setTheme] = React.useState(boot.theme);
  const [model, setModel] = React.useState(boot.model);
  const [stageState, setStageState] = React.useState(boot.state);
  const [anchor, setAnchor] = React.useState(loadAnchor);
  const [sheet, setSheet] = React.useState(boot.json ? 'json' : null);
  const [annotating, setAnnotating] = React.useState(false);
  const [penColor, setPenColor] = React.useState('#18181B');
  const annotationRef = React.useRef(null);
  const [toast, setToast] = React.useState(null);
  const [questionOpen, setQuestionOpen] = React.useState(false);
  const [pip, setPip] = React.useState(false);
  /* Document Picture-in-Picture：系统级跨应用置顶小窗（不支持时回退到页内小窗） */
  const [pipWin, setPipWin] = React.useState(null);
  const pipDocSupported = typeof window !== 'undefined' && 'documentPictureInPicture' in window;

  const closePip = React.useCallback(() => {
    if (pipWin && !pipWin.closed) {
      try {
        pipWin.close();
      } catch {
        /* ignore */
      }
    }
    setPipWin(null);
    setPip(false);
  }, [pipWin]);

  const togglePip = React.useCallback(async () => {
    /* 安卓壳：优先调用系统画中画（免悬浮窗权限），Web/Electron 走原逻辑 */
    const nativeBridge = typeof window !== 'undefined' ? window.AndroidBridge : null;
    if (nativeBridge && typeof nativeBridge.enterMiniWindow === 'function') {
      try {
        nativeBridge.enterMiniWindow();
        return;
      } catch {
        /* 原生异常则继续走 Web 小窗 */
      }
    }
    if (pipWin) {
      closePip();
      return;
    }
    if (!pipDocSupported) {
      setPip((v) => !v);
      return;
    }
    try {
      const w = await window.documentPictureInPicture.requestWindow({ width: 480, height: 320 });
      // 部分实现会忽略 requestWindow 的尺寸，再显式兜一次
      try {
        w.resizeTo(480, 320);
      } catch {
        /* ignore */
      }
      // 复制样式表，保证 Tailwind 与主题变量在小窗里同样生效
      [...document.querySelectorAll('style, link[rel="stylesheet"]')].forEach((node) => {
        w.document.head.appendChild(node.cloneNode(true));
      });
      const rootEl = document.documentElement;
      w.document.documentElement.setAttribute('data-theme', rootEl.getAttribute('data-theme') || 'paper');
      const accent = rootEl.getAttribute('data-accent');
      if (accent) w.document.documentElement.setAttribute('data-accent', accent);
      w.document.body.style.margin = '0';
      w.document.body.style.background = 'var(--canvas)';
      w.document.body.style.overflow = 'hidden';
      // 用户在小窗里点系统关闭 → 平滑回到主页面（教具状态仍在 React state 里）
      w.addEventListener('pagehide', () => {
        setPipWin(null);
        setPip(false);
      });
      setPipWin(w);
      setPip(false);
    } catch {
      // 权限被拒 / 浏览器实现差异 → 退回页内小窗
      setPip((v) => !v);
    }
  }, [pipWin, pipDocSupported, closePip]);

  const library = useLibrary();
  const [cover] = React.useState(boot.cover);
  const [orbOnly] = React.useState(boot.orb);

  const [homePrompt, setHomePrompt] = React.useState('');
  const [dockPrompt, setDockPrompt] = React.useState('');
  const [gen, setGen] = React.useState({ busy: false, elapsed: 0, from: null, prompt: '', startedAt: 0 });
  const [overlayOpen, setOverlayOpen] = React.useState(false);

  /* 生成浮层：开始立即出现，结束保留 260ms 做淡出，绝不"闪一下就没"或"卡住不走" */
  React.useEffect(() => {
    if (gen.busy) {
      setOverlayOpen(true);
      return undefined;
    }
    const t = setTimeout(() => setOverlayOpen(false), 260);
    return () => clearTimeout(t);
  }, [gen.busy]);
  const abortRef = React.useRef(null);

  const qm = model && model.questionMeta && (model.questionMeta.givens || []).length >= 2 ? model.questionMeta : null;
  const meta = STAGE_META[model.template];
  /* 学科色全局归一：数理化统一 indigo，不跟随模型随机给的 accent */
  const accent = accentForSubject(model.meta.subject, model.meta.accent);

  const notify = (kind, text) => setToast({ kind, text: clampText(text) });

  /** 抓一张当前舞台的轻量缩略图：等真实首帧 + 像素校验，抓不到就返回 null 走结构预览 */
  const captureStageThumb = async () => {
    const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const hasInk = (canvas) => {
      try {
        const ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
        if (!ctx) return true;
        const w = canvas.width;
        const h = canvas.height;
        const step = Math.max(1, Math.floor(Math.min(w, h) / 18));
        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            if (ctx.getImageData(x, y, 1, 1).data[3] > 8) return true;
          }
        }
        return false;
      } catch {
        return true; // 读不到像素就当作有内容，避免无限重试
      }
    };

    // 至少等两帧，让 Stage 完成首帧绘制
    await nextFrame();
    await nextFrame();

    const stage = document.querySelector('[data-stage-card]');
    if (!stage) return null;

    const canvas = stage.querySelector('canvas');
    if (canvas && canvas.width && canvas.height) {
      // 画布可能还没画上东西：最多重试 8 次（约 0.5s）
      for (let i = 0; i < 8; i += 1) {
        if (hasInk(canvas)) break;
        await new Promise((r) => setTimeout(r, 60));
        await nextFrame();
      }
      if (!hasInk(canvas)) return null; // 仍是空白 → 交给结构预览，绝不把透明图存进库
      try {
        const W = 310;
        const H = 138;
        const out = document.createElement('canvas');
        out.width = W * 2;
        out.height = H * 2;
        const ctx = out.getContext('2d');
        const scale = Math.max(out.width / canvas.width, out.height / canvas.height);
        const dw = canvas.width * scale;
        const dh = canvas.height * scale;
        ctx.drawImage(canvas, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);
        return out.toDataURL('image/webp', 0.65);
      } catch {
        return null;
      }
    }

    // SVG 引擎：序列化后经 encodeURIComponent 编码（btoa 遇到中文会抛异常 → 空图）
    const svg = stage.querySelector('svg');
    if (svg && svg.childElementCount > 0) {
      try {
        const markup = new XMLSerializer().serializeToString(svg);
        if (!markup || markup.length < 120) return null;
        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
      } catch {
        return null;
      }
    }
    return null;
  };

  React.useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), TTL(toast.kind));
    return () => clearTimeout(t);
  }, [toast]);

  /* ── URL 同步（便于深链、截图与回归） ── */
  React.useEffect(() => {
    const q = new URLSearchParams();
    if (view === 'teach') q.set('preset', presetKey);
    else if (view === 'library' || view === 'plaza') q.set('view', view);
    if (theme === 'board') q.set('theme', 'board');
    const qs = q.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
  }, [view, presetKey, theme]);

  /* 把主题同步到 <html>，让 body / 滚动条 / 选区底色跟着一起变（index.html 里的初值是 paper） */
  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  /* ── 学段学科：首页与内页共享 + localStorage 持久化 ── */
  const changeAnchor = (next) => {
    setAnchor(next);
    saveAnchor(next);
  };

  const applyModel = (next, message) => {
    const check = validateWidget(schema, next);
    if (!check.ok) {
      notify('error', '这个想法暂时超出了当前画布的呈现范围，换个更具体的知识点或拆小一点试试');
      return false;
    }
    setModel(next);
    setStageState(STAGE_META[next.template].init(next));
    const k = keyOfTitle(next.meta.title);
    if (k) setPresetKey(k);
    if (message) notify('ok', message);
    return true;
  };

  const loadPreset = (preset, { silent } = {}) => {
    setModel(preset.model);
    setStageState(STAGE_META[preset.model.template].init(preset.model));
    setPresetKey(preset.key);
    setQuestionImage(null);
    if (annotationRef.current) annotationRef.current.clear();
    setAnnotating(false);
    setSheet(null);
    if (!silent) setToast(null);
  };

  const [homeImage, setHomeImage] = React.useState(null);
  const [dockImage, setDockImage] = React.useState(null);
  /* 当前教具所依据的原题图片（详情页「查看完整原题」弹框置顶展示，并随教具入库） */
  const [questionImage, setQuestionImage] = React.useState(null);
  const [entrySource, setEntrySource] = React.useState('home');
  const [stageScale, setStageScale] = React.useState(1);

  const openPreset = (preset) => {
    loadPreset(preset);
    setEntrySource('home');
    setView('teach');
  };

  /** 广场 / 教具库统一入口：校验 → 上屏 → 进教具页；本地打开不弹 Toast */
  /** 打开教具后补抓缩略图（老记录没有 thumb 时自愈，不覆盖已有的） */
  const healThumb = (widget, existing, version) => {
    // 已有 v2 真实抓帧就不再覆盖；旧记录打开后静默补抓回写
    if (!widget || (existing && version >= 2)) return;
    setTimeout(async () => {
      const thumb = await captureStageThumb();
      if (thumb) upsertWidget(widget, { thumb, thumbVersion: 2 }).catch(() => {});
    }, 520);
  };

  const openWidget = (widget, source = 'home', record = null) => {
    if (!widget) return;
    const check = validateWidget(schema, widget);
    if (!check.ok) {
      notify('error', '这件教具的契约校验未通过，已跳过');
      return;
    }
    setModel(widget);
    setStageState(STAGE_META[widget.template].init(widget));
    setQuestionImage(record?.image ? { dataUrl: record.image, name: record.imageName || '原题图片' } : null);
    const k = keyOfTitle(widget.meta.title);
    if (k) setPresetKey(k);
    if (annotationRef.current) annotationRef.current.clear();
    setAnnotating(false);
    setSheet(null);
    setToast(null);
    setEntrySource(source === 'library' || source === 'plaza' ? source : 'home');
    setView('teach');
  };

  const toggleAnnotate = () => {
    setAnnotating((prev) => {
      notify('ok', prev ? '已结束批注（笔迹保留，可直接操作控件）' : '批注模式：直接在画面上书写');
      return !prev;
    });
  };

  const reset = () => {
    setStageState(meta.init(model));
    if (annotationRef.current) annotationRef.current.clear();
    setAnnotating(false);
    notify('ok', '已重置当前教具状态');
  };

  /* ── 生成：首页与 Dock 共用一条链路（秒表 + 可中止 + 失败兜底） ── */
  const runGenerate = async (text, from, image = null, meta = null) => {
    /* meta.image 是「语音/快捷指令自动取到的相册图」，优先级高于外部传入的挂载态 */
    const shot = (meta && meta.image) || image || null;
    // 只传图不写字：自动补全默认指令（前后端同一句话，API 直连也成立）
    const prompt = (text || '').trim() || (shot ? DEFAULT_IMAGE_PROMPT : '');
    if (!prompt) {
      notify('error', '先写一句教学需求，或上传一张题目图片');
      return;
    }
    if (gen.busy) return;

    const ac = new AbortController();
    abortRef.current = ac;
    setGen({ busy: true, elapsed: 0, from, prompt, startedAt: Date.now() });
    const iv = setInterval(() => setGen((g) => ({ ...g, elapsed: g.elapsed + 1 })), 1000);

    try {
      /* 模式与按钮文案严格一致：meta.intent === 'regen'（或带新图）→ 不传 current，走整体重生成；
         否则沿用 shouldKeepBase 的语义判断决定是否在现有教具上改。 */
      const forceRegen = from === 'home' || meta?.intent === 'regen';
      const base = forceRegen ? null : shouldKeepBase(prompt, model) ? model : null;
      const res = await generateWidget({
        prompt,
        current: base,
        curriculumAnchor: toPayload(anchor),
        signal: ac.signal,
        imageBase64: shot ? shot.dataUrl : null,
      });
      const repaired = (res.repairs || []).length;
      const ok = applyModel(res.widget, repaired ? `已为你生成交互教具（自动修复 ${repaired} 处格式）` : '已为你生成交互教具');
      if (ok) {
        const shotData = shot ? { dataUrl: shot.dataUrl, name: shot.name || '原题图片' } : null;
        setQuestionImage(shotData);
        // 等舞台真实完成首帧（captureStageThumb 内部再等两帧并做像素校验）
        setTimeout(async () => {
          const thumb = await captureStageThumb();
          upsertWidget(res.widget, { thumb, thumbVersion: 2, image: shotData }).catch(() => {});
        }, 320);
      }
      if (ok && from === 'home') {
        setEntrySource('home');
        setView('teach');
        setHomePrompt('');
      }
      if (ok && from === 'dock') setDockPrompt('');
      if (ok) {
        if (from === 'home') setHomeImage(null);
        else setDockImage(null);
      }
    } catch (e) {
      if (e.name === 'AbortError') {
        notify('error', '已取消本次生成');
      } else if (e.code === 'NO_KEY') {
        const route = offlineRoute(prompt);
        if (route && PRESET_BY_KEY[route]) {
          loadPreset(PRESET_BY_KEY[route]);
          setView('teach');
          notify('error', '未配置 DeepSeek Key，已切到同主题离线预设');
        } else {
          notify('error', '未配置 DeepSeek Key，请在 .env.local 填写后重试');
        }
      } else {
        notify('error', e.message || '生成失败');
      }
    } finally {
      clearInterval(iv);
      abortRef.current = null;
      setGen((g) => ({ busy: false, elapsed: 0, from: null, prompt: g.prompt, startedAt: g.startedAt }));
    }
  };

  const cancelGenerate = () => {
    abortRef.current?.abort();
  };

  /* 调试 / 自动化入口：教具库读写（回归脚本与演示种子都用它，不污染 UI） */
  React.useEffect(() => {
    window.__LW_LIBRARY__ = {
      upsert: upsertWidget,
      list: listLibrary,
      remove: removeLibraryItem,
      rename: renameLibraryItem,
      open: (widget) => openWidget(widget),
      /* 自动化可直接驱动"抓帧"同一条代码路径做断言 */
      captureThumb: () => captureStageThumb(),
    };
    window.__LW_CAPTURE_THUMB__ = () => captureStageThumb();
    window.__LW_MODEL__ = () => model;
  });

  /* 小窗：Web 端先做页内画中画；同时把标准入口暴露给后续 Electron 置顶窗 */
  React.useEffect(() => {
    window.__LW_PIP__ = {
      open: () => {
        if (!pip && !pipWin) togglePip();
      },
      close: () => closePip(),
      toggle: () => togglePip(),
      isOpen: () => pip,
      /* Phase 3：Electron / Android 系统级置顶窗的挂载点。
         Web 端先暴露同一套接口，宿主就绪后只需注册实现，不改调用方。 */
      surface: null,
      registerSurface(next) {
        this.surface = next || null;
        return !!this.surface;
      },
      getSurfaceKind() {
        return this.surface?.kind || 'in-page';
      },
    };
  }, [pip]);

  const hasControls =
    model.template === 'AnatomyBlockStage'
      ? model.data.kind === 'anatomy'
        ? (model.data.variants || []).length > 1 || !!model.data.compare
        : true
      : model.template === 'InteractiveCanvasStage'
        ? (model.data.controls || []).length + (model.data.modes || []).length > 0
        : true;

  const questionCard = qm ? <QuestionCard qm={qm} onOpen={() => setQuestionOpen(true)} /> : null;
  const stageH = hasControls ? 682 : 785;

  if (orbOnly) {
    return (
      <div data-theme={theme} style={{ position: 'fixed', inset: 0, background: 'var(--canvas)' }}>
        <GenerationOverlay prompt="讲一下合成氨与勒夏特列原理，能拖动温度和压强看平衡移动" anchorLabel="自动识别" onCancel={() => {}} />
      </div>
    );
  }

  /* ?cover=1：隐藏顶栏 / 控件 / Dock / 遥测栏，只留主白卡内容区 —— 供封面裁切脚本按 2x 渲染 */
  if (cover) {
    return (
      <div data-theme={theme} style={{ position: 'fixed', inset: 0, background: 'var(--canvas)', overflow: 'hidden' }}>
        <div
          data-cover
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: W,
            height: H,
            transform: `scale(${scale}) translate(-50%, -50%)`,
            transformOrigin: '0 0',
            background: 'var(--canvas)',
          }}
        >
          <section
            className="absolute"
            style={{ left: 168, top: 135, width: 1584, height: 682, overflow: 'hidden', background: 'var(--surface)' }}
            data-cover-stage
          >
            <meta.Stage model={model} state={stageState} setState={() => {}} />
          </section>
        </div>
      </div>
    );
  }

  return (
    <div
      data-theme={theme}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100%',
        maxHeight: '100dvh',
        background: 'var(--canvas)',
        overflow: 'hidden',
      }}
    >
      {/* 全站贴边外壳：侧栏固定 240，主工作区 flex:1 流式伸展，不做整页缩放 */}
      <div
        style={{
          display: 'flex',
          width: '100%',
          height: '100%',
          minWidth: 0,
          background: 'var(--canvas)',
          color: 'var(--ink)',
          fontFamily: 'var(--font-ui)',
        }}
      >
        {view !== 'teach' && (
          <Sidebar view={view} onNavigate={setView} theme={theme} onTheme={setTheme} libraryCount={library ? library.length : null} />
        )}

        {view === 'home' && (
          <main key="home" className="lw-view relative min-w-0 flex-1" data-view="home">
            <HomeView
              anchor={anchor}
              onAnchorChange={changeAnchor}
              prompt={homePrompt}
              onPromptChange={setHomePrompt}
              onSubmit={(text, meta) => runGenerate(text, 'home', homeImage, meta)}
              image={homeImage}
              onImageChange={setHomeImage}
              onCancel={cancelGenerate}
              busy={gen.busy && gen.from === 'home'}
              elapsed={gen.from === 'home' ? gen.elapsed : 0}
              onOpenPreset={openPreset}
              onToast={({ kind, text }) => notify(kind, text)}
              theme={theme}
            />
          </main>
        )}

        {view === 'library' && (
          <main key="library" className="lw-view relative min-w-0 flex-1" data-view="library">
            <LibraryView
              items={library}
              onOpen={(rec) => {
                openWidget(rec.widget, 'library', rec);
                healThumb(rec.widget, rec.thumb, rec.thumbVersion);
              }}
              onRename={(rec, title) => renameLibraryItem(rec.id, title)}
              onDelete={(rec) => removeLibraryItem(rec.id)}
              onGoHome={() => setView('home')}
              theme={theme}
            />
          </main>
        )}

        {view === 'plaza' && (
          <main key="plaza" className="lw-view relative min-w-0 flex-1" data-view="plaza">
            <PlazaView onOpen={(w) => openWidget(w, 'plaza')} theme={theme} />
          </main>
        )}

        {view === 'teach' && (
          <main
            key="teach"
            className="lw-view min-w-0 flex-1"
            data-view="teach"
            data-accent={accent}
            style={{
              display: 'flex',
              flexDirection: 'column',
              height: '100%',
              minWidth: 0,
              paddingInline: 'clamp(20px, 3vw, 64px)',
              paddingTop: 20,
            }}
          >
            {/* 顶部信息栏：与主画板同一水平轨道（同宽、同中线），左右边缘像素级对齐 */}
            <div style={{ width: Math.max(0, Math.round(1584 * stageScale)), maxWidth: '100%', margin: '0 auto', minWidth: 0 }}>
            <header className="flex items-center" style={{ gap: 20, minWidth: 0 }}>
              <span style={{ fontSize: 18, lineHeight: 1.5, color: 'var(--accent)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                {model.meta.subject}
                {model.meta.grade ? `·${model.meta.grade}` : ''}
              </span>
              <h1
                style={{
                  margin: 0,
                  fontSize: 24,
                  fontWeight: 500,
                  lineHeight: 1.5,
                  color: 'var(--ink)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  minWidth: 0,
                  flexShrink: 1,
                }}
              >
                {model.meta.title}
              </h1>
              <p
                style={{
                  margin: '0 0 0 auto',
                  fontSize: 15,
                  lineHeight: 1.5,
                  color: 'var(--ink-2)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  minWidth: 0,
                  flexShrink: 2,
                  textAlign: 'right',
                }}
              >
                {model.caption.text}
              </p>
            </header>
            </div>

            {/* 主舞台：等比例适配容器（内部 1584×stageH 设计稿始终完整可见） */}
            <div style={{ flex: 1, minHeight: 0, marginTop: 14, display: 'flex', minWidth: 0 }}>
              <StageFit designW={1584} designH={stageH + (hasControls ? 95 : 0)} onScale={setStageScale}>
                <section
                  className="card overflow-hidden"
                  style={{ width: 1584, height: stageH, position: 'relative', flex: 'none' }}
                  data-stage-card
                >
                  <RailSlotProvider value={questionCard}>
                    <meta.Stage model={model} state={stageState} setState={setStageState} />
                  </RailSlotProvider>
                  <AnnotationLayer ref={annotationRef} active={annotating} color={penColor} />
                </section>
                {hasControls && (
                  <div
                    className="flex items-center"
                    style={{ width: 1584, height: 95, flex: 'none', borderTop: 'none', paddingTop: 8 }}
                  >
                    <meta.Controls model={model} state={stageState} setState={setStageState} />
                  </div>
                )}
              </StageFit>
            </div>

            <div style={{ paddingTop: 12, paddingBottom: 'clamp(14px, 2.4vh, 26px)', minWidth: 0, display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: Math.max(0, Math.round(1584 * stageScale)), maxWidth: '100%', minWidth: 0 }}>
              <Dock
                onBack={() => setView(entrySource)}
                backLabel={entrySource === 'library' ? '返回教具库' : entrySource === 'plaza' ? '返回广场' : '返回首页'}
                prompt={dockPrompt}
                onPromptChange={setDockPrompt}
                onSubmit={(text, meta) => runGenerate(text, 'dock', dockImage, meta)}
                originalImage={questionImage?.dataUrl || null}
                image={dockImage}
                onImageChange={setDockImage}
                onCancel={cancelGenerate}
                busy={gen.busy && gen.from === 'dock'}
                elapsed={gen.from === 'dock' ? gen.elapsed : 0}
                anchor={anchor}
                onAnchorChange={changeAnchor}
                onToast={({ kind, text }) => notify(kind, text)}
                onAnnotate={toggleAnnotate}
                annotating={annotating}
                penColor={penColor}
                onPen={setPenColor}
                onUndo={() => annotationRef.current?.undo()}
                onClear={() => annotationRef.current?.clear()}
                onReset={reset}
                onPip={togglePip}
                pip={pip || !!pipWin}
              />
            </div>
            </div>
          </main>
        )}

        {view === 'teach' && pip && (() => {
          /* 小窗内容区严格等于「舞台尺寸 × 精确缩放比」，四边零留白 */
          const STAGE_W = 1584;
          const previewW = 458;
          const pipScale = previewW / STAGE_W;
          const previewH = Math.round(stageH * pipScale);
          return (
            <div
              data-pip
              className="lw-pop absolute overflow-hidden"
              style={{
                right: 24,
                bottom: 'clamp(104px, 12vh, 128px)',
                width: previewW + 2,
                height: 44 + previewH + 2,
                borderRadius: 20,
                background: 'var(--surface)',
                boxShadow: 'var(--shadow-float)',
                border: '1px solid var(--hairline)',
              }}
            >
              <div className="flex items-center justify-between" style={{ height: 44, padding: '0 16px', borderBottom: '1px solid var(--hairline)' }}>
                <span style={{ fontSize: 14, color: 'var(--ink-2)' }}>小窗预览 · {model.meta.title}</span>
                <button type="button" onClick={closePip} aria-label="关闭小窗" style={{ fontSize: 14, color: 'var(--ink-3)' }}>
                  关闭
                </button>
              </div>
              <div data-pip-preview style={{ position: 'relative', width: previewW, height: previewH, padding: 0, overflow: 'hidden' }}>
                <div
                  data-pip-stage
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: STAGE_W,
                    height: stageH,
                    transform: `scale(${pipScale})`,
                    transformOrigin: 'top left',
                    pointerEvents: 'none',
                  }}
                >
                  <div className="card" style={{ width: '100%', height: '100%', overflow: 'hidden' }}>
                    <meta.Stage model={model} state={stageState} setState={() => {}} />
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* 系统级置顶小窗（Document PiP）：同一个 React 状态渲染到独立窗口，关闭后自动回到主页面 */}
        {pipWin
          ? createPortal(
              <div data-pip-doc style={{ position: 'fixed', inset: 0, background: 'var(--canvas)', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', inset: 0, display: 'flex' }}>
                  <StageFit designW={1584} designH={stageH} onScale={() => {}}>
                    <section
                      className="card overflow-hidden"
                      style={{ width: 1584, height: stageH, position: 'relative', flex: 'none' }}
                      data-pip-card
                    >
                      <meta.Stage model={model} state={stageState} setState={setStageState} />
                    </section>
                  </StageFit>
                </div>
              </div>,
              pipWin.document.body,
            )
          : null}

        {sheet && (
          <Sheet
            kind={sheet}
            model={model}
            onClose={() => setSheet(null)}
            onApply={(next, msg) => {
              if (applyModel(next, msg)) setSheet(null);
            }}
            setToast={setToast}
            onLoadPreset={(key) => {
              const p = PRESET_BY_KEY[key];
              if (p) loadPreset(p);
            }}
          />
        )}

        {questionOpen && qm && (
          <div className="lw-scrim fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(15,23,42,0.28)' }} onClick={() => setQuestionOpen(false)}>
            <div
              className="lw-modal rounded-[24px]"
              style={{ maxWidth: '76%', padding: '36px 40px', background: 'var(--surface)', boxShadow: '0 24px 80px rgba(15,23,42,0.22)' }}
              onClick={(e) => e.stopPropagation()}
              data-question-modal
            >
              <div className="flex items-start justify-between gap-6">
                <span className="label-xs">完整原题</span>
                <button onClick={() => setQuestionOpen(false)} className="text-[15px]" style={{ color: 'var(--ink-3)' }}>
                  ✕ 收起
                </button>
              </div>
              {questionImage?.dataUrl ? (
                <div
                  data-question-image
                  className="flex justify-center"
                  style={{ marginTop: 16, borderRadius: 16, overflow: 'hidden', background: 'var(--surface-2)' }}
                >
                  <img
                    src={questionImage.dataUrl}
                    alt={questionImage.name || '原题图片'}
                    style={{ display: 'block', maxWidth: '100%', maxHeight: '46vh', width: 'auto', height: 'auto', objectFit: 'contain' }}
                  />
                </div>
              ) : null}
              <p style={{ marginTop: 16, fontSize: 23, lineHeight: 1.75, color: 'var(--ink)' }}>{qm.rawText || qm.ask}</p>
              {qm.ask && (
                <div className="mt-6 flex items-center gap-3 pt-4" style={{ borderTop: '1px solid var(--hairline)' }}>
                  <span className="label-xs">核心所求</span>
                  <span className="rounded-full px-4 py-1.5 text-[15px]" style={{ background: 'var(--accent-weak)', color: 'var(--accent)' }}>
                    {qm.ask}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {overlayOpen && (
          <GenerationOverlay
            prompt={gen.prompt}
            anchorLabel={labelOf(anchor)}
            leaving={!gen.busy}
            onCancel={cancelGenerate}
          />
        )}

        {toast && (
          /* 全局 Toast：外层只负责"视口居中"，内层只负责自身透明度/位移，
             结构上杜绝 transform 覆盖导致整体偏移 */
          createPortal(
          <div className="lw-toast-host" data-toast-host>
            <div
              data-toast
              className="lw-toast rounded-full px-5 py-3 text-[14px]"
              style={{
                background: 'var(--surface)',
                border: `1px solid ${toast.kind === 'error' ? 'var(--warn-line)' : 'var(--hairline)'}`,
                color: toast.kind === 'error' ? 'var(--warn)' : 'var(--ink-2)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              {toast.text}
            </div>
          </div>,
          document.body,
          )
        )}
      </div>
    </div>
  );
}
