import React from 'react';
import Dock from './components/Dock.jsx';
import Sheet from './components/Sheet.jsx';
import AnnotationLayer from './components/AnnotationLayer.jsx';
import { Stage as TimelineStage, Controls as TimelineControls, makeInitialState as timelineInit } from './stages/TimelineMapStage.jsx';
import { Stage as CanvasStage, Controls as CanvasControls, makeInitialState as canvasInit } from './stages/InteractiveCanvasStage.jsx';
import { Stage as AnatomyStage, Controls as AnatomyControls, makeInitialState as anatomyInit } from './stages/AnatomyBlockStage.jsx';
import { PRESETS } from './lib/presets.js';
import { validateWidget } from '../../livewidget-pedagogy-skill/scripts/contract.mjs';
import schema from '../../livewidget-pedagogy-skill/schema.json';

const W = 1920;
const H = 1080;

const STAGE_META = {
  TimelineMapStage: { init: timelineInit, Stage: TimelineStage, Controls: TimelineControls, label: '时空叙事模板' },
  InteractiveCanvasStage: { init: canvasInit, Stage: CanvasStage, Controls: CanvasControls, label: '动态实验模板' },
  AnatomyBlockStage: { init: anatomyInit, Stage: AnatomyStage, Controls: AnatomyControls, label: '结构解剖模板' },
};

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

function readUrlState() {
  const q = new URLSearchParams(window.location.search);
  const presetKey = q.get('preset');
  const model = presetKey && PRESETS.find((p) => p.key === presetKey) ? PRESETS.find((p) => p.key === presetKey).model : PRESETS[0].model;
  const meta = STAGE_META[model.template];
  const base = meta.init(model);
  const theme = q.get('theme') === 'board' ? 'board' : 'paper';
  return {
    model,
    theme,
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

  const [theme, setTheme] = React.useState(boot.theme);
  const [model, setModel] = React.useState(boot.model);
  const [state, setState] = React.useState(boot.state);
  const [sheet, setSheet] = React.useState(null); // 'presets' | 'json' | 'prompt'
  const [annotating, setAnnotating] = React.useState(false);
  const [penColor, setPenColor] = React.useState('#18181B');
  const annotationRef = React.useRef(null);
  const [toast, setToast] = React.useState(null);
  const [questionOpen, setQuestionOpen] = React.useState(false);
  const qm = model && model.questionMeta && (model.questionMeta.givens || []).length >= 2 ? model.questionMeta : null;

  const meta = STAGE_META[model.template];
  const accent = model.meta.accent;

  const applyModel = (next, message) => {
    const check = validateWidget(schema, next);
    if (!check.ok) {
      setToast({ kind: 'error', text: `契约校验未通过：${check.errors[0]?.path} ${check.errors[0]?.message}` });
      return false;
    }
    setModel(next);
    setState(STAGE_META[next.template].init(next));
    if (message) setToast({ kind: 'ok', text: message });
    return true;
  };

  const loadPreset = (preset) => {
    setModel(preset.model);
    setState(STAGE_META[preset.model.template].init(preset.model));
    if (annotationRef.current) annotationRef.current.clear();
    setSheet(null);
  };

  const reset = () => {
    setState(meta.init(model));
    if (annotationRef.current) annotationRef.current.clear();
    setAnnotating(false);
    setToast({ kind: 'ok', text: '已重置当前教具状态' });
  };

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const hasControls =
    model.template === 'AnatomyBlockStage'
      ? model.data.kind === 'anatomy'
        ? (model.data.variants || []).length > 1 || !!model.data.compare
        : true
      : model.template === 'InteractiveCanvasStage'
        ? (model.data.controls || []).length + (model.data.modes || []).length > 0
        : true;

  return (
    <div
      data-theme={theme}
      data-accent={accent}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--canvas)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: W,
          height: H,
          // 先缩放再按自身尺寸平移回来：不依赖 grid/flex 居中，
          // 溢出时也不会被 Chromium 的 safe-alignment 退化到起点
          transform: `scale(${scale}) translate(-50%, -50%)`,
          transformOrigin: '0 0',
          display: 'flex',
          flexDirection: 'column',
          padding: '30px 56px 24px',
          boxSizing: 'border-box',
          background: 'var(--canvas)',
          color: 'var(--ink)',
          fontFamily: 'var(--font-ui)',
        }}
        className="paper-grain"
      >
        {/* ── 顶部：纯展示（无任何交互按钮） */}
        <header className="flex shrink-0 items-start justify-between" style={{ height: 92 }}>
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span
                className="rounded-full px-3 py-[7px] text-[14px] font-semibold"
                style={{ background: 'var(--accent-weak)', color: 'var(--accent)', letterSpacing: '0.08em' }}
              >
                {model.meta.subject}
              </span>
              <span className="text-[14px]" style={{ color: 'var(--ink-3)' }}>
                {model.meta.grade ? `${model.meta.grade} · ` : ''}
                {meta.label}
              </span>
            </div>
            <h1
              className="mt-2 truncate text-[46px] font-semibold leading-[1.06]"
              style={{ color: 'var(--ink)', letterSpacing: '-0.01em' }}
            >
              {model.meta.title}
            </h1>
          </div>

          <div className="w-[560px] shrink-0 pl-8 text-right">
            <span className="label-xs">教学提示</span>
            <p className="clamp-2 mt-2 text-[15px] leading-[1.65]" style={{ color: 'var(--ink-2)' }}>
              {model.caption.text}
            </p>
          </div>
        </header>

        {/* ── 中上部：UI 信息区（主视觉 / 直接操弄画布） */}
        <section className="card relative mt-[14px] min-h-0 flex-1 overflow-hidden">
          <meta.Stage model={model} state={state} setState={setState} />
          <AnnotationLayer ref={annotationRef} active={annotating} color={penColor} />
        </section>

        {/* ── 下半：控件交互区（无控件时自动折叠） */}
        {hasControls && (
          <div
            className="relative mt-1 flex shrink-0 items-center"
            style={{ height: 132, borderTop: '1px solid var(--hairline)', paddingTop: 8 }}
          >
            <meta.Controls model={model} state={state} setState={setState} />
          </div>
        )}

        <div style={{ height: hasControls ? 84 : 96 }} />

        {annotating && (
          <div
            data-annotation-toolbar
            className="rise absolute left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full pl-3 pr-2 py-2"
            style={{
              bottom: 104,
              background: 'var(--surface)',
              border: '1px solid var(--hairline)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            {[
              { v: '#18181B', label: '墨黑' },
              { v: '#E11D48', label: '重点红' },
              { v: '#4F46E5', label: '学科靛' },
            ].map((c) => (
              <button
                key={c.v}
                data-ink={c.v}
                aria-label={`笔色 ${c.label}`}
                onClick={() => setPenColor(c.v)}
                className="h-[36px] w-[36px] rounded-full transition-transform"
                style={{
                  background: c.v,
                  outline: penColor === c.v ? '2px solid var(--accent)' : '1px solid var(--hairline)',
                  outlineOffset: penColor === c.v ? 3 : 0,
                  transform: penColor === c.v ? 'scale(1.06)' : 'none',
                }}
              />
            ))}

            <span className="mx-1 h-6 w-px" style={{ background: 'var(--hairline)' }} />

            <button
              data-tool="undo"
              onClick={() => annotationRef.current && annotationRef.current.undo()}
              className="rounded-full px-4 py-2 text-[14px]"
              style={{ color: 'var(--ink-2)' }}
            >
              撤销一笔
            </button>
            <button
              data-tool="clear"
              onClick={() => annotationRef.current && annotationRef.current.clear()}
              className="rounded-full px-4 py-2 text-[14px]"
              style={{ color: 'var(--ink-2)' }}
            >
              清空笔迹
            </button>
            <button
              data-tool="done"
              onClick={() => setAnnotating(false)}
              className="rounded-full px-5 py-2 text-[14px] font-medium"
              style={{ background: 'var(--accent-weak)', color: 'var(--accent)' }}
            >
              完成批注
            </button>
          </div>
        )}

        <Dock
          theme={theme}
          presetLabel={model.meta.subject + ' · ' + model.meta.title}
          onToggleTheme={() => setTheme((t) => (t === 'paper' ? 'board' : 'paper'))}
          onOpenPresets={() => setSheet((s) => (s === 'presets' ? null : 'presets'))}
          onOpenJson={() => setSheet('json')}
          onOpenPrompt={() => setSheet('prompt')}
          onToggleAnnotate={() => {
            setAnnotating((a) => !a);
            setToast({
              kind: 'ok',
              text: annotating ? '已结束批注（笔迹保留，可直接操作控件）' : '批注模式：直接在画面上书写',
            });
          }}
          annotating={annotating}
          onReset={reset}
        />

        {/* 预设浮层 */}
        {sheet === 'presets' && (
          <div
            className="rise absolute left-1/2 z-30 w-[520px] -translate-x-1/2 rounded-2xl p-2"
            style={{ bottom: 92, background: 'var(--surface)', border: '1px solid var(--hairline)', boxShadow: 'var(--shadow-float)' }}
          >
            {PRESETS.map((p) => {
              const on = p.model.meta.title === model.meta.title;
              return (
                <button
                  key={p.key}
                  onClick={() => loadPreset(p)}
                  className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-left transition-colors"
                  style={{ background: on ? 'var(--accent-weak)' : 'transparent' }}
                >
                  <span>
                    <span className="block text-[16px] font-medium" style={{ color: on ? 'var(--accent)' : 'var(--ink)' }}>
                      {p.model.meta.title}
                    </span>
                    <span className="mt-0.5 block text-[14px]" style={{ color: 'var(--ink-3)' }}>
                      {p.hint}
                    </span>
                  </span>
                  {on && (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round">
                      <path d="m20 6-11 11-5-5" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {sheet && sheet !== 'presets' && (
          <Sheet
            kind={sheet}
            model={model}
            onClose={() => setSheet(null)}
            onApply={(next, msg) => {
              if (applyModel(next, msg)) setSheet(null);
            }}
            setToast={setToast}
            onLoadPreset={(key) => {
              const p = PRESETS.find((x) => x.key === key);
              if (p) loadPreset(p);
            }}
          />
        )}


        {qm && (
          <div
            className="absolute rounded-2xl px-5 py-4"
            style={{ right: 16, bottom: 16, width: 344, background: 'var(--surface-2)', border: '1px solid var(--hairline)', boxShadow: 'var(--shadow-card)' }}
            data-question-card
          >
            <div className="flex items-center justify-between">
              <span className="label-xs">原题条件</span>
              <button onClick={() => setQuestionOpen(true)} className="text-[13px]" style={{ color: 'var(--accent)' }}>
                查看完整原题 ↗
              </button>
            </div>
            <ul className="mt-2 space-y-1">
              {qm.givens.slice(0, 4).map((g, i) => (
                <li key={i} className="flex gap-2 text-[14px] leading-[1.5]" style={{ color: 'var(--ink-2)' }}>
                  <span className="shrink-0" style={{ color: 'var(--accent)' }}>·</span>
                  <span className="min-w-0">{g}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {questionOpen && qm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(15,23,42,0.28)' }} onClick={() => setQuestionOpen(false)}>
            <div
              className="rounded-[24px] px-10 py-9"
              style={{ maxWidth: '76%', background: 'var(--surface)', boxShadow: '0 24px 80px rgba(15,23,42,0.22)' }}
              onClick={(e) => e.stopPropagation()}
              data-question-modal
            >
              <div className="flex items-start justify-between gap-6">
                <span className="label-xs">完整原题</span>
                <button onClick={() => setQuestionOpen(false)} className="text-[15px]" style={{ color: 'var(--ink-3)' }}>✕ 收起</button>
              </div>
              <p className="mt-4" style={{ fontSize: 23, lineHeight: 1.75, color: 'var(--ink)' }}>
                {qm.rawText || qm.ask}
              </p>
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

        {toast && (
          <div
            className="rise absolute left-1/2 z-40 -translate-x-1/2 rounded-full px-5 py-3 text-[14px]"
            style={{
              top: 26,
              pointerEvents: 'none',
              background: 'var(--surface)',
              border: `1px solid ${toast.kind === 'error' ? 'var(--warn-line)' : 'var(--hairline)'}`,
              animation: 'toast-life 2500ms var(--ease-ios) forwards',
              color: toast.kind === 'error' ? 'var(--warn)' : 'var(--ink-2)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            {toast.text}
          </div>
        )}
      </div>
    </div>
  );
}
