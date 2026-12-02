import React from 'react';
import { dedupeById } from '../lib/graph.js';
import { RailFooter } from '../lib/railSlot.jsx';

/**
 * FlowStage — Apple Freeform 风格「双行跑道」循环视图（fallbackMode: flow）
 *
 *   彻底去箭头化：
 *   · 无任何圆形方向徽章、无 45° 旋转尖角
 *   · 循环数据自动均分上下两行（上行 01→05，下行 06→10），两端大半径半圆弯道闭合
 *   · 顺序靠「左上角等宽序号 + 轨道流光」表达，不靠箭头
 *   · 层级严格：底层轨道 → 中层不透明卡片 → 顶层序号
 */

const VB = { w: 1000, h: 460 };
const CARD = { w: 158, h: 74, r: 18 };
const ROW = { top: 148, bottom: 332, pad: 96 };
const GAP_MIN = 32;

export function makeFlowState(model, prev) {
  const nodes = model.data.nodes || [];
  const seed = prev && Number.isFinite(prev.active) ? prev.active : 0;
  return { active: Math.max(0, Math.min(nodes.length - 1, seed)) };
}

function buildGraph(model) {
  const nodes = model.data.nodes || [];
  const ids = nodes.map((n) => n.id);
  const edges = (model.data.edges && model.data.edges.length
    ? model.data.edges
    : ids.slice(0, -1).map((id, i) => ({ from: id, to: ids[i + 1] }))
  ).slice();
  if (model.data.layout === 'cycle' && ids.length > 2) {
    const first = edges[0];
    const last = edges[edges.length - 1];
    if (!(first && last && last.to === first.from)) edges.push({ from: ids[ids.length - 1], to: ids[0] });
  }
  return { nodes, edges };
}

/** 双行跑道排布：上行左→右，下行右→左 */
function layout(model, nodes) {
  const n = nodes.length;
  const isCycle = (model.data.layout || 'cycle') === 'cycle' && n > 2;
  const perRow = n > 5 ? Math.ceil(n / 2) : n; // 双行均分：6→3+3，7→4+3，8→4+4
  const rows = n > 5 ? 2 : 1;
  const x0 = ROW.pad;
  const x1 = VB.w - ROW.pad;
  const placed = [];

  const rowXs = (count) => {
    if (count <= 1) return [(x0 + x1) / 2];
    const step = (x1 - x0) / (count - 1);
    return Array.from({ length: count }, (_, i) => x0 + i * step);
  };

  if (isCycle && rows === 2) {
    const topCount = perRow;
    const bottomCount = n - topCount;
    const topXs = rowXs(topCount);
    const botXs = rowXs(bottomCount);
    nodes.forEach((nd, i) => {
      if (i < topCount) placed.push({ ...nd, x: topXs[i], y: ROW.top, row: 0 });
      else placed.push({ ...nd, x: botXs[bottomCount - 1 - (i - topCount)], y: ROW.bottom, row: 1 });
    });
  } else if (rows === 1) {
    const xs = rowXs(n);
    nodes.forEach((nd, i) => placed.push({ ...nd, x: xs[i], y: VB.h / 2, row: 0 }));
  } else {
    nodes.forEach((nd, i) => {
      const r = Math.floor(i / perRow);
      const c = i % perRow;
      const count = Math.min(perRow, n - r * perRow);
      const xs = rowXs(count);
      placed.push({ ...nd, x: xs[c], y: r === 0 ? ROW.top + 20 : ROW.bottom - 20, row: r });
    });
  }

  const gap = placed.length > 1
    ? Math.min(...placed.filter((p, i) => i > 0 && placed[i - 1].row === p.row).map((p, i) => 1e9))
    : 1e9;
  void gap;
  return { placed, isCycle: isCycle && rows === 2 };
}

export default function FlowStage({ model, state, setState }) {
  const { edges } = buildGraph(model);
  const { placed, isCycle } = layout(model, dedupeById(model.data.nodes || []));
  const byId = Object.fromEntries(placed.map((p) => [p.id, p]));
  const total = placed.length;

  const raw = Number.isFinite(state.active) ? state.active : 0;
  const activeIdx = Math.max(0, Math.min(total - 1, raw));
  const activeNode = placed[activeIdx];

  const neighbors = React.useMemo(() => {
    const out = new Set([activeIdx]);
    edges.forEach((e) => {
      const fi = placed.findIndex((p) => p.id === e.from);
      const ti = placed.findIndex((p) => p.id === e.to);
      if (fi === activeIdx) out.add(ti);
      if (ti === activeIdx) out.add(fi);
    });
    return out;
  }, [edges, placed, activeIdx]);

  const select = (i) => setState((s) => ({ ...s, active: i }));

  /* ── 轨道：双行跑道 ── */
  const topYs = ROW.top;
  const botYs = ROW.bottom;
  const leftX = ROW.pad;
  const rightX = VB.w - ROW.pad;
  const radius = (botYs - topYs) / 2;

  const stadiumPath = `M ${leftX} ${topYs} L ${rightX} ${topYs} A ${radius} ${radius} 0 0 1 ${rightX} ${botYs} L ${leftX} ${botYs} A ${radius} ${radius} 0 0 1 ${leftX} ${topYs}`;

  /* 每段可高亮的轨道 */
  const segments = React.useMemo(() => {
    const segs = [];
    if (!isCycle) {
      for (let i = 0; i < total - 1; i += 1) {
        const a = placed[i];
        const b = placed[i + 1];
        segs.push({ i, from: i, to: i + 1, d: `M ${a.x} ${a.y} L ${b.x} ${b.y}` });
      }
      return segs;
    }
    const half = Math.ceil(total / 2);
    for (let i = 0; i < total; i += 1) {
      const j = (i + 1) % total;
      const a = placed[i];
      const b = placed[j];
      let d;
      if (a.row === b.row) {
        d = `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
      } else if (isCycle) {
        // 闭环：与底轨 stadium 完全相同的左右半圆，保证"灰弯 = 绿弯"，零重影
        d = `M ${a.x} ${a.y} A ${radius} ${radius} 0 0 1 ${b.x} ${b.y}`;
      } else {
        // 线性 S 形折返：U 形弯道（同列时退化为竖直连线）
        const midY = (a.y + b.y) / 2;
        if (Math.abs(b.x - a.x) < 2) d = `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
        else {
          const r = Math.min(28, Math.abs(b.x - a.x) / 2);
          const dir = b.x > a.x ? 1 : -1;
          d = `M ${a.x} ${a.y} L ${a.x} ${midY - r} Q ${a.x} ${midY} ${a.x + dir * r} ${midY} L ${b.x - dir * r} ${midY} Q ${b.x} ${midY} ${b.x} ${midY + r} L ${b.x} ${b.y}`;
        }
      }
      segs.push({ i, from: i, to: j, d });
    }
    void half;
    return segs;
  }, [placed, total, isCycle, radius]);

  const activeSeg = (s) => s.from === activeIdx || s.to === activeIdx;

  return (
    <div className="flex h-full min-h-0">
      <div className="relative min-h-0 min-w-0 flex-1">
        <svg viewBox={`0 0 ${VB.w} ${VB.h}`} preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full" role="img" aria-label="流程关系图">
          <defs>
            <filter id="flow-card-shadow" x="-30%" y="-30%" width="160%" height="180%">
              <feDropShadow dx="0" dy="2" stdDeviation="7" floodColor="#000" floodOpacity="0.07" />
            </filter>
            <linearGradient id="flow-light" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
              <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.85" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* 底层：完整柔和跑道 */}
          {isCycle ? (
            <path d={stadiumPath} fill="none" stroke="#E5E5EA" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" data-track="base" />
          ) : (
            <polyline
              points={placed.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#E5E5EA"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              data-track="base"
            />
          )}

          {/* 中层：高亮段 + 流动光轨 */}
          {segments.map((s) =>
            activeSeg(s) ? (
              <g key={`hl-${s.i}`}>
                <path d={s.d} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" opacity="0.9" />
                <path
                  d={s.d}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray="10 26"
                  opacity="0.85"
                  style={{ animation: 'flow-dash 1.1s linear infinite' }}
                />
              </g>
            ) : null,
          )}

          {/* 卡片遮罩晕：轨道绝不触及文字 */}
          {placed.map((p) => (
            <rect
              key={`halo-${p.id}`}
              x={p.x - CARD.w / 2 - 2}
              y={p.y - CARD.h / 2 - 2}
              width={CARD.w + 4}
              height={CARD.h + 4}
              rx={CARD.r + 2}
              fill="var(--surface)"
            />
          ))}

          {/* 顶层：纯白卡片 + 序号 */}
          {placed.map((p, i) => {
            const on = i === activeIdx;
            const inPath = neighbors.has(i);
            const dim = !inPath;
            return (
              <g
                key={p.id}
                className="lw-node cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={p.label}
                aria-pressed={on}
                data-flow-index={i}
                data-flow-active={on ? 'true' : 'false'}
                opacity={dim ? 0.94 : 1}
                onClick={() => select(i)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && select(i)}
              >
                <rect
                  x={p.x - CARD.w / 2}
                  y={p.y - CARD.h / 2}
                  width={CARD.w}
                  height={CARD.h}
                  rx={CARD.r}
                  fill={on ? 'var(--accent-weak)' : 'var(--surface)'}
                  stroke={on ? 'var(--accent-line)' : 'var(--hairline)'}
                  strokeWidth={on ? 1.5 : 1}
                  filter="url(#flow-card-shadow)"
                />
                {/* 序号独立成行（垂直文档流，绝不与标题争位） */}
                <text
                  x={p.x - CARD.w / 2 + 14}
                  y={p.y - CARD.h / 2 + 17}
                  fontSize="10.5"
                  fontWeight="600"
                  letterSpacing="0.08em"
                  fill={on ? 'var(--accent)' : 'var(--ink-3)'}
                  fillOpacity={dim ? 0.85 : 1}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {String(i + 1).padStart(2, '0')}
                </text>
                <text
                  x={p.x}
                  y={p.y - CARD.h / 2 + (p.sub ? 40 : 42)}
                  textAnchor="middle"
                  fontSize="18"
                  fontWeight="600"
                  fill={on ? 'var(--accent)' : 'var(--ink)'}
                  fillOpacity={dim ? 0.82 : 1}
                >
                  {p.label}
                </text>
                {p.sub && (
                  <text x={p.x} y={p.y - CARD.h / 2 + 59} textAnchor="middle" fontSize="12.5" fill="var(--ink-3)" fillOpacity={dim ? 0.72 : 1}>
                    {p.sub}
                  </text>
                )}
                <circle className="lw-focus-ring" cx={p.x} cy={p.y} r="40" fill="none" stroke="var(--accent)" strokeWidth="2" strokeOpacity="0.5" />
              </g>
            );
          })}
        </svg>
      </div>

      <aside className="flex w-[380px] shrink-0 flex-col overflow-y-auto px-8 py-7" style={{ borderLeft: '1px solid var(--hairline)' }}>
        <span className="label-xs">节点解析</span>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="num text-[15px] font-semibold" style={{ color: 'var(--accent)' }}>
            {String(activeIdx + 1).padStart(2, '0')}
          </span>
          <span className="text-[28px] font-semibold leading-tight" style={{ color: 'var(--ink)' }}>
            {activeNode ? activeNode.label : '—'}
          </span>
        </div>
        {activeNode && activeNode.sub && (
          <div className="mt-1 text-[15px]" style={{ color: 'var(--accent)' }}>
            {activeNode.sub}
          </div>
        )}
        <p className="clamp-2 mt-3 text-[14px] leading-[1.65]" style={{ color: 'var(--ink-2)' }}>
          {(activeNode && activeNode.note) || '—'}
        </p>

        <div className="mt-4 space-y-1.5 text-[13.5px]" style={{ color: 'var(--ink-3)' }}>
          <div>
            上游：
            {edges
              .filter((e) => e.to === activeNode.id)
              .map((e) => byId[e.from] && byId[e.from].label)
              .filter(Boolean)
              .join('、') || '—'}
          </div>
          <div>
            下游：
            {edges
              .filter((e) => e.from === activeNode.id)
              .map((e) => byId[e.to] && byId[e.to].label)
              .filter(Boolean)
              .join('、') || '—'}
          </div>
        </div>

        <div className="mt-auto pt-6">
          <span className="label-xs">推演进度</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="num text-[22px] font-semibold" style={{ color: 'var(--accent)' }}>
              {activeIdx + 1} / {total}
            </span>
            <span className="text-[14px]" style={{ color: 'var(--ink-3)' }}>
              {activeNode ? activeNode.label : ''}
            </span>
          </div>
        </div>
        <RailFooter />
      </aside>
    </div>
  );
}

export function FlowControls({ model, state, setState }) {
  const total = (model.data.nodes || []).length;
  const active = Math.max(0, Math.min(total - 1, Number.isFinite(state.active) ? state.active : 0));
  const go = (i) => {
    setState((s) => ({ ...s, active: Math.max(0, Math.min(total - 1, i)) }));
    // 切步骤后把当前节点滚进视野（画布可滚动时才有意义）
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.querySelector('[data-flow-active="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      });
    });
  };

  const pill = (label, disabled, onClick, primary) => (
    <button
      onClick={onClick}
      disabled={disabled}
      className="shrink-0 rounded-full px-6 text-[15px]"
      style={{
        height: 56,
        background: primary ? 'var(--accent-weak)' : 'var(--surface)',
        border: `1px solid ${primary ? 'var(--accent-line)' : 'var(--hairline)'}`,
        color: disabled ? 'var(--ink-3)' : primary ? 'var(--accent)' : 'var(--ink)',
        opacity: disabled ? 0.45 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
        boxShadow: 'var(--shadow-card)',
        transition: 'all 240ms var(--ease-ios)',
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="flex h-full w-full items-center gap-5">
      <div className="flex shrink-0 flex-col gap-1">
        <span className="label-xs">逐步推演</span>
        <span className="num text-[22px] font-medium" style={{ color: 'var(--ink)' }}>
          {active + 1} / {total}
        </span>
      </div>
      {pill('上一步', active <= 0, () => go(active - 1))}
      {pill('下一步', active >= total - 1, () => go(active + 1), true)}

      <div className="min-w-0 flex-1">
        <div className="h-[6px] w-full overflow-hidden rounded-full" style={{ background: 'var(--fill)' }}>
          <div
            className="h-full rounded-full"
            style={{ width: `${((active + 1) / Math.max(total, 1)) * 100}%`, background: 'var(--accent)', transition: 'width 420ms var(--ease-ios)' }}
          />
        </div>
      </div>

      <span className="shrink-0 text-[14px]" style={{ color: 'var(--ink-3)' }}>
        点击节点可高亮上下游
      </span>
    </div>
  );
}
