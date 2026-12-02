import React from 'react';
import { dedupeById } from '../lib/graph.js';
import { RailFooter } from '../lib/railSlot.jsx';
import SyntaxStage, { SyntaxControls, makeSyntaxState } from './SyntaxStage.jsx';
import FlowStage, { FlowControls, makeFlowState } from './FlowStage.jsx';

/**
 * AnatomyBlockStage — 结构解剖 / 拆解模板（生物 / 语言 / 逻辑）
 *  - 可点选高亮的细胞结构图（命中区 ≥ 56px）
 *  - 局部放大镜 + 解析文案（严格 2 行）
 *  - 动物 / 植物 / 对比 三种视图
 *
 * 统一接口：makeInitialState(model) / Stage({model,state,setState}) / Controls(同)
 */

export function makeInitialState(model) {
  if (model.data.kind === 'syntax') return makeSyntaxState(model);
  if (model.data.kind === 'flow') return makeFlowState(model);
  const first = (model.data.structures && model.data.structures[0]) || null;
  return {
    selected: first ? first.id : 'nucleus',
    variant: (model.data.variants && model.data.variants[0] && model.data.variants[0].id) || 'animal',
    compare: !!model.data.compare,
  };
}

const VB = { w: 660, h: 470 };

function hit(children) {
  return children;
}

/* 结构图形：统一以 (cx,cy) 为中心，scale 缩放，供细胞图与放大镜复用 */
function Organelle({ id, cx, cy, r = 1, active, ghost, onSelect, name }) {
  const stroke = active ? 'var(--accent)' : 'var(--ink-3)';
  const fill = ghost ? 'none' : active ? 'var(--accent-weak)' : 'var(--surface-2)';
  const sw = active ? 2.2 : 1.4;
  const common = {
    onClick: onSelect,
    style: { cursor: 'pointer', transition: 'opacity 160ms ease', outline: 'none' },
    opacity: ghost ? 0.25 : 1,
    role: 'button',
    'aria-label': name,
  };

  const shapes = {
    nucleus: (
      <>
        <circle cx={cx} cy={cy} r={46 * r} fill={fill} stroke={stroke} strokeWidth={sw} />
        <circle cx={cx - 10 * r} cy={cy - 8 * r} r={14 * r} fill={active ? 'var(--accent)' : 'var(--ink-3)'} opacity="0.45" />
        <circle cx={cx + 16 * r} cy={cy + 12 * r} r={6 * r} fill={stroke} opacity="0.25" />
      </>
    ),
    mitochondrion: (
      <>
        <ellipse cx={cx} cy={cy} rx={42 * r} ry={18 * r} fill={fill} stroke={stroke} strokeWidth={sw} transform={`rotate(-16 ${cx} ${cy})`} />
        <path
          d={`M ${cx - 30 * r} ${cy} q ${8 * r} ${-11 * r} ${16 * r} 0 q ${8 * r} ${11 * r} ${16 * r} 0 q ${8 * r} ${-11 * r} ${16 * r} 0`}
          fill="none"
          stroke={stroke}
          strokeWidth={sw * 0.75}
          opacity="0.75"
          transform={`rotate(-16 ${cx} ${cy})`}
        />
      </>
    ),
    er: (
      <>
        {[-10, 4, 18].map((dy, i) => (
          <path
            key={i}
            d={`M ${cx - 36 * r} ${cy + dy * r} q ${12 * r} ${-10 * r} ${24 * r} 0 q ${12 * r} ${10 * r} ${24 * r} 0`}
            fill="none"
            stroke={stroke}
            strokeWidth={active ? 2.4 : 1.6}
          />
        ))}
      </>
    ),
    golgi: (
      <>
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={`M ${cx - 34 * r} ${cy + i * 9 * r - 12 * r} q ${34 * r} ${-14 * r} ${68 * r} 0`}
            fill="none"
            stroke={stroke}
            strokeWidth={active ? 2.4 : 1.6}
          />
        ))}
      </>
    ),
    ribosome: (
      <>
        {[[-18, -10], [4, -16], [20, 2], [-8, 12], [12, 18]].map(([dx, dy], i) => (
          <circle key={i} cx={cx + dx * r} cy={cy + dy * r} r={4.2 * r} fill={active ? 'var(--accent)' : 'var(--ink-3)'} />
        ))}
      </>
    ),
    lysosome: (
      <>
        <circle cx={cx} cy={cy} r={30 * r} fill={fill} stroke={stroke} strokeWidth={sw} />
        {[[-9, -4], [7, -9], [3, 9], [-6, 9]].map(([dx, dy], i) => (
          <circle key={i} cx={cx + dx * r} cy={cy + dy * r} r={3 * r} fill={stroke} opacity="0.6" />
        ))}
      </>
    ),
    membrane: (
      <>
        <path d={`M ${cx - 46 * r} ${cy} L ${cx + 46 * r} ${cy}`} stroke={stroke} strokeWidth={active ? 5 : 3} />
        <path d={`M ${cx - 46 * r} ${cy + 9 * r} L ${cx + 46 * r} ${cy + 9 * r}`} stroke={stroke} strokeWidth={active ? 5 : 3} opacity="0.5" />
      </>
    ),
    cellWall: (
      <>
        <path d={`M ${cx - 46 * r} ${cy} L ${cx + 46 * r} ${cy}`} stroke={stroke} strokeWidth={active ? 7 : 5} />
        <path d={`M ${cx - 46 * r} ${cy + 14 * r} L ${cx + 46 * r} ${cy + 14 * r}`} stroke={stroke} strokeWidth={active ? 7 : 5} opacity="0.65" />
        <path d={`M ${cx - 30 * r} ${cy} L ${cx - 20 * r} ${cy + 14 * r} M ${cx - 4 * r} ${cy} L ${cx + 6 * r} ${cy + 14 * r} M ${cx + 22 * r} ${cy} L ${cx + 32 * r} ${cy + 14 * r}`} stroke={stroke} strokeWidth="1.2" opacity="0.5" />
      </>
    ),
    chloroplast: (
      <>
        <ellipse cx={cx} cy={cy} rx={38 * r} ry={22 * r} fill={fill} stroke={stroke} strokeWidth={sw} />
        {[-18, -6, 6, 18].map((dx, i) => (
          <ellipse key={i} cx={cx + dx * r} cy={cy} rx={5 * r} ry={11 * r} fill={active ? 'var(--accent)' : 'var(--ink-3)'} opacity="0.32" />
        ))}
      </>
    ),
    vacuole: (
      <>
        <ellipse cx={cx} cy={cy} rx={56 * r} ry={46 * r} fill={fill} stroke={stroke} strokeWidth={sw} />
        <ellipse cx={cx - 14 * r} cy={cy - 12 * r} rx={12 * r} ry={7 * r} fill={stroke} opacity="0.15" />
      </>
    ),
  };

  return <g {...common}>{hit(shapes[id] || shapes.nucleus)}</g>;
}

const ANIMAL_PATH =
  'M 310 52 C 424 52 506 128 506 234 C 506 340 424 416 310 416 C 196 416 114 340 114 234 C 114 128 196 52 310 52 Z';
const ANIMAL_INNER =
  'M 310 62 C 418 62 496 134 496 234 C 496 334 418 406 310 406 C 202 406 124 334 124 234 C 124 134 202 62 310 62 Z';

function AnimalCell({ selected, setSelected, structures }) {
  const has = (id) => structures.some((s) => s.id === id);
  const pick = (id) => () => setSelected(id);
  const membraneOn = selected === 'membrane';

  return (
    <g>
      {membraneOn && (
        <path d={ANIMAL_PATH} fill="none" stroke="var(--accent)" strokeOpacity="0.16" strokeWidth="16" />
      )}
      <path
        d={ANIMAL_PATH}
        fill="var(--surface-2)"
        stroke={membraneOn ? 'var(--accent)' : 'var(--ink-3)'}
        strokeWidth={membraneOn ? 3.8 : 2}
        opacity="0.96"
      />
      <path
        d={ANIMAL_INNER}
        fill="none"
        stroke={membraneOn ? 'var(--accent)' : 'var(--ink-3)'}
        strokeWidth={membraneOn ? 1.6 : 1}
        strokeOpacity={membraneOn ? 0.55 : 0.4}
      />
      {has('membrane') && (
        <path
          d={ANIMAL_PATH}
          fill="none"
          stroke="transparent"
          strokeWidth="28"
          pointerEvents="stroke"
          onClick={pick('membrane')}
          style={{ cursor: 'pointer' }}
          role="button"
          aria-label="细胞膜"
        >
          <title>细胞膜</title>
        </path>
      )}
      {has('er') && (
        <Organelle id="er" cx={372} cy={196} r={1.15} active={selected === 'er'} onSelect={pick('er')} name="内质网" />
      )}
      {has('golgi') && (
        <Organelle id="golgi" cx={368} cy={300} r={1.1} active={selected === 'golgi'} onSelect={pick('golgi')} name="高尔基体" />
      )}
      {has('mitochondrion') && (
        <>
          <Organelle id="mitochondrion" cx={206} cy={160} r={0.95} active={selected === 'mitochondrion'} onSelect={pick('mitochondrion')} name="线粒体" />
          <Organelle id="mitochondrion" cx={236} cy={344} r={0.85} active={selected === 'mitochondrion'} onSelect={pick('mitochondrion')} name="线粒体" />
        </>
      )}
      {has('lysosome') && (
        <Organelle id="lysosome" cx={430} cy={240} r={0.95} active={selected === 'lysosome'} onSelect={pick('lysosome')} name="溶酶体" />
      )}
      {has('ribosome') && (
        <Organelle id="ribosome" cx={330} cy={120} r={0.9} active={selected === 'ribosome'} onSelect={pick('ribosome')} name="核糖体" />
      )}
      {has('nucleus') && (
        <Organelle id="nucleus" cx={268} cy={244} r={1.05} active={selected === 'nucleus'} onSelect={pick('nucleus')} name="细胞核" />
      )}
    </g>
  );
}

const WALL_RECT = { x: 96, y: 56, w: 428, h: 368, rx: 46 };
const MEMBRANE_RECT = { x: 108, y: 68, w: 404, h: 344, rx: 38 };

function PlantCell({ selected, setSelected, structures }) {
  const has = (id) => structures.some((s) => s.id === id);
  const pick = (id) => () => setSelected(id);
  const wallOn = selected === 'cellWall';
  const membraneOn = selected === 'membrane';
  const W = WALL_RECT;
  const M = MEMBRANE_RECT;

  return (
    <g>
      {wallOn && <rect x={W.x} y={W.y} width={W.w} height={W.h} rx={W.rx} fill="none" stroke="var(--accent)" strokeOpacity="0.16" strokeWidth="18" />}
      <rect
        x={W.x}
        y={W.y}
        width={W.w}
        height={W.h}
        rx={W.rx}
        fill="none"
        stroke={wallOn ? 'var(--accent)' : 'var(--ink-3)'}
        strokeWidth={wallOn ? 7 : 6}
        opacity={wallOn ? 1 : 0.65}
      />
      {membraneOn && <rect x={M.x} y={M.y} width={M.w} height={M.h} rx={M.rx} fill="none" stroke="var(--accent)" strokeOpacity="0.16" strokeWidth="12" />}
      <rect
        x={M.x}
        y={M.y}
        width={M.w}
        height={M.h}
        rx={M.rx}
        fill="var(--surface-2)"
        stroke={membraneOn ? 'var(--accent)' : 'var(--ink-3)'}
        strokeWidth={membraneOn ? 3.6 : 1.4}
        opacity="0.96"
      />
      {has('cellWall') && (
        <rect
          x={W.x}
          y={W.y}
          width={W.w}
          height={W.h}
          rx={W.rx}
          fill="none"
          stroke="transparent"
          strokeWidth="26"
          pointerEvents="stroke"
          onClick={pick('cellWall')}
          style={{ cursor: 'pointer' }}
          role="button"
          aria-label="细胞壁"
        >
          <title>细胞壁</title>
        </rect>
      )}
      {has('membrane') && (
        <rect
          x={M.x}
          y={M.y}
          width={M.w}
          height={M.h}
          rx={M.rx}
          fill="none"
          stroke="transparent"
          strokeWidth="20"
          pointerEvents="stroke"
          onClick={pick('membrane')}
          style={{ cursor: 'pointer' }}
          role="button"
          aria-label="细胞膜"
        >
          <title>细胞膜</title>
        </rect>
      )}
      {has('vacuole') && (
        <Organelle id="vacuole" cx={330} cy={244} r={1.35} active={selected === 'vacuole'} onSelect={pick('vacuole')} name="液泡" />
      )}
      {has('chloroplast') && (
        <>
          <Organelle id="chloroplast" cx={168} cy={128} r={0.82} active={selected === 'chloroplast'} onSelect={pick('chloroplast')} name="叶绿体" />
          <Organelle id="chloroplast" cx={452} cy={150} r={0.82} active={selected === 'chloroplast'} onSelect={pick('chloroplast')} name="叶绿体" />
          <Organelle id="chloroplast" cx={178} cy={352} r={0.82} active={selected === 'chloroplast'} onSelect={pick('chloroplast')} name="叶绿体" />
          <Organelle id="chloroplast" cx={452} cy={340} r={0.82} active={selected === 'chloroplast'} onSelect={pick('chloroplast')} name="叶绿体" />
        </>
      )}
      {has('mitochondrion') && (
        <Organelle id="mitochondrion" cx={200} cy={244} r={0.8} active={selected === 'mitochondrion'} onSelect={pick('mitochondrion')} name="线粒体" />
      )}
      {has('er') && (
        <Organelle id="er" cx={428} cy={252} r={0.85} active={selected === 'er'} onSelect={pick('er')} name="内质网" />
      )}
      {has('golgi') && (
        <Organelle id="golgi" cx={420} cy={300} r={0.8} active={selected === 'golgi'} onSelect={pick('golgi')} name="高尔基体" />
      )}
      {has('nucleus') && (
        <Organelle id="nucleus" cx={210} cy={160} r={0.9} active={selected === 'nucleus'} onSelect={pick('nucleus')} name="细胞核" />
      )}
    </g>
  );
}

function StructDots({ kind, tone }) {
  const main = tone === 'accent' ? 'var(--accent)' : 'var(--ink-3)';
  const dot = (color) => ({ width: 5, height: 5, borderRadius: 999, background: color });
  const ring = (color) => ({ width: 5, height: 5, borderRadius: 999, border: `1.5px solid ${color}`, background: 'transparent' });
  return (
    <span className="flex shrink-0 items-center gap-[3px]" aria-hidden="true">
      {kind === 'shared' ? (
        <>
          <span style={dot(main)} />
          <span style={dot(main)} />
        </>
      ) : (
        <>
          <span style={ring('var(--ink-3)')} />
          <span style={dot(main)} />
        </>
      )}
    </span>
  );
}

/** 顶层调度：不同 kind 走不同引擎，调度器本身不持有 hook */
export function Stage({ model, state, setState }) {
  const kind = model.data.kind;
  if (kind === 'syntax') return <SyntaxStage model={model} state={state} setState={setState} />;
  if (kind === 'flow') return <FlowStage model={model} state={state} setState={setState} />;
  return <AnatomyBody model={model} state={state} setState={setState} />;
}

function AnatomyBody({ model, state, setState }) {
  const structures = dedupeById(model.data.structures || []);
  const variant = state.variant || 'animal';
  const compare = !!state.compare;
  const animalMode = !compare && variant === 'animal';
  const selected = structures.find((s) => s.id === state.selected) || structures[0];

  // 动物细胞模式下若选中的是植物特有结构，自动回退到细胞膜
  React.useEffect(() => {
    if (!animalMode) return;
    const cur = structures.find((s) => s.id === state.selected);
    if (!cur || !(cur.present.length === 1 && cur.present[0] === 'plant')) return;
    const fallback =
      structures.find((s) => s.id === 'membrane') || structures.find((s) => s.present.includes('animal')) || structures[0];
    if (fallback) setState((prev) => ({ ...prev, selected: fallback.id }));
  }, [animalMode, state.selected, structures, setState]);

  if (!structures.length) {
    return (
      <div className="flex h-full items-center justify-center px-10 text-center text-[16px]" style={{ color: 'var(--ink-3)' }}>
        这份教具还没有结构节点，请在 JSON 抽屉里补充 data.structures
      </div>
    );
  }

  const setSelected = (id) => {
    setState((s) => ({ ...s, selected: id }));
    requestAnimationFrame(() => {
      document.querySelector(`[data-struct-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    });
  };
  const visible = structures.filter((s) => s.present.includes(variant));
  const plantOnly = selected.present.length === 1 && selected.present[0] === 'plant';

  return (
    <div className="flex h-full min-h-0">
      {compare ? (
        <div className="grid min-h-0 min-w-0 flex-1 grid-cols-2 gap-6 px-7 py-5">
          <div className="flex min-h-0 flex-col">
            <div className="mb-1 text-center text-[15px]" style={{ color: 'var(--ink-3)' }}>
              动物细胞
            </div>
            <div className="relative min-h-0 flex-1">
              <svg viewBox="84 22 452 424" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full" role="img" aria-label="动物细胞">
                <AnimalCell selected={state.selected} setSelected={setSelected} structures={structures} />
              </svg>
            </div>
          </div>
          <div className="flex min-h-0 flex-col">
            <div className="mb-1 text-center text-[15px]" style={{ color: 'var(--ink-3)' }}>
              植物细胞
            </div>
            <div className="relative min-h-0 flex-1">
              <svg viewBox="66 26 488 428" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full" role="img" aria-label="植物细胞">
                <PlantCell selected={state.selected} setSelected={setSelected} structures={structures} />
              </svg>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative min-h-0 min-w-0 flex-1">
          <svg viewBox={`0 0 ${VB.w} ${VB.h}`} className="absolute inset-0 h-full w-full" role="img" aria-label="细胞结构图">
            {variant === 'animal' ? (
              <g transform="translate(0, 8)">
                <AnimalCell selected={state.selected} setSelected={setSelected} structures={structures} />
              </g>
            ) : (
              <g transform="translate(0, 8)">
                <PlantCell selected={state.selected} setSelected={setSelected} structures={structures} />
              </g>
            )}
          </svg>
        </div>
      )}

      <aside className="flex w-[420px] shrink-0 flex-col py-7 pl-9 pr-7" style={{ borderLeft: '1px solid var(--hairline)' }}>
        {/* 上部：纯展示解析（后排可读） */}
        <div>
          <span className="label-xs">结构解析</span>
          <div className="mt-3 flex items-baseline gap-3">
            <span data-structure-name className="text-[30px] font-semibold leading-tight" style={{ color: 'var(--ink)' }}>
              {selected.name}
            </span>
            <span className="rounded-full px-3 py-1 text-[14px] font-medium" style={{ background: 'var(--accent-weak)', color: 'var(--accent)' }}>
              {plantOnly ? '植物特有' : '动植物共有'}
            </span>
          </div>
          <p className="clamp-2 mt-3 text-[17px] leading-[1.6]" style={{ color: 'var(--ink-2)' }}>
            {selected.blurb}
          </p>
          {compare && (
            <p className="mt-3 text-[14px] leading-[1.6]" style={{ color: 'var(--ink-3)' }}>
              对比模式：两变体同步高亮，缺失该结构的一侧保持灰态。
            </p>
          )}
          {animalMode && (
            <p className="mt-3 text-[14px] leading-[1.6]" style={{ color: 'var(--ink-3)' }}>
              灰色项只存在于植物细胞，切到「植物细胞」或「对比模式」即可选中。
            </p>
          )}
        </div>

        {/* 下部：2×4 触控网格，重力吸附到底端 */}
        <div className="mt-auto pt-6">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="label-xs">结构清单</span>
            <span className="num text-[14px]" style={{ color: 'var(--ink-3)' }}>
              {visible.length} / {structures.length}
            </span>
          </div>

          <div className="mb-2.5 flex items-center gap-4 text-[14px]" style={{ color: 'var(--ink-3)' }}>
            <span className="flex items-center gap-1.5">
              <StructDots kind="shared" />
              动植物共有
            </span>
            <span className="flex items-center gap-1.5">
              <StructDots kind="plant" />
              仅植物
            </span>
          </div>

          <div className={`grid grid-cols-2 gap-2 ${structures.length > 8 ? 'lw-scroll max-h-[268px] overflow-y-auto pr-1' : ''}`}>
            {structures.map((s) => {
              const on = s.id === state.selected;
              const plantOnly = s.present.length === 1 && s.present[0] === 'plant';
              const disabled = plantOnly && animalMode;
              return (
                <button
                  key={s.id}
                  data-struct-id={s.id}
                  onClick={() => setSelected(s.id)}
                  disabled={disabled}
                  aria-pressed={on}
                  title={disabled ? `${s.name}（仅存在于植物细胞）` : s.name}
                  className="flex h-[56px] items-center gap-2 rounded-xl pl-3 pr-2 text-left transition-colors"
                  style={{
                    background: on ? 'var(--accent-weak)' : 'var(--surface)',
                    // 苹果式激活：1.5px 同色半透明描边 + 轻上浮 + 柔和同色环境影（不套 2px 粗重深框）
                    border: `1.5px solid ${on ? 'var(--accent-line)' : 'var(--hairline)'}`,
                    color: on ? 'var(--accent)' : disabled ? 'var(--ink-3)' : 'var(--ink)',
                    cursor: disabled ? 'not-allowed' : 'pointer',
                    opacity: disabled ? 0.55 : 1,
                    transform: on ? 'translateY(-2px)' : 'none',
                    boxShadow: on ? '0 2px 6px var(--accent-weak), 0 10px 22px var(--accent-weak)' : 'none',
                    transition: 'transform 240ms var(--ease-ios), box-shadow 240ms var(--ease-ios), background 200ms var(--ease-ios), border-color 200ms var(--ease-ios)',
                  }}
                >
                  <StructDots kind={plantOnly ? 'plant' : 'shared'} tone={on ? 'accent' : 'muted'} />
                  <span className="truncate text-[16px]" style={{ fontWeight: on ? 600 : 500 }}>
                    {s.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <RailFooter />
      </aside>
    </div>
  );
}

export function Controls({ model, state, setState }) {
  const kind = model.data.kind;
  if (kind === 'syntax') return <SyntaxControls model={model} state={state} setState={setState} />;
  if (kind === 'flow') return <FlowControls model={model} state={state} setState={setState} />;
  return <AnatomyControls model={model} state={state} setState={setState} />;
}

function AnatomyControls({ model, state, setState }) {
  const variants = model.data.variants || [];
  if (!variants.length) return <div className="h-full w-full" />;
  return (
    <div className="flex h-full items-center justify-between gap-8">
      <div className="flex items-center gap-4">
        <span className="label-xs shrink-0">物种</span>
        <div className="seg" role="group" aria-label="物种切换">
          {variants.map((v) => (
            <button
              key={v.id}
              data-active={!state.compare && state.variant === v.id}
              onClick={() => setState((s) => ({ ...s, compare: false, variant: v.id }))}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {variants.length > 1 && (
        <div className="seg" role="group" aria-label="对比模式">
          <button
            data-active={!!state.compare}
            onClick={() => setState((s) => ({ ...s, compare: !s.compare }))}
          >
            对比模式
          </button>
        </div>
      )}

      <div className="flex items-center gap-3 pr-1" style={{ color: 'var(--ink-3)' }}>
        <span className="text-[14px]">点击画布或清单选择结构</span>
      </div>
    </div>
  );
}
