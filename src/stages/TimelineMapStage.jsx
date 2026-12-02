import React from 'react';
import { dedupeById } from '../lib/graph.js';
import { RailFooter } from '../lib/railSlot.jsx';

/**
 * TimelineMapStage — 时空叙事模板（语文 / 历史 / 地理）
 *
 * 几何原则：
 *  1) 轨迹只算一次：每一段的贝塞尔字符串预先生成，背景虚线与前景实线
 *     共享同一组 segment 字符串，因此像素级完全重合。
 *  2) 曲线带按容器实测宽度布局；节点过多时自动降级为横向滚动（最小间距 130px），
 *     并保证左右内边距对称、首末节点与年份永不被裁切。
 *  3) 所有 AI 坐标先钳制进安全区，边缘标签自动改锚点方向。
 */

const MAP = { w: 1000, h: 420 };
const SAFE = { x0: 0.12, x1: 0.88, y0: 0.16, y1: 0.92 };

export function makeInitialState() {
  return { active: 0 };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));

function safePoint(n) {
  return {
    x: clamp(Number(n.x), MAP.w * SAFE.x0, MAP.w * SAFE.x1),
    y: clamp(Number(n.y), MAP.h * SAFE.y0, MAP.h * SAFE.y1),
  };
}

/** 单一路径数据源：full 与 upTo(i) 共用同一批 segment 字符串 */
function buildRoute(points, tension = 0.9) {
  const start = points.length ? `M ${points[0].x} ${points[0].y}` : '';
  const segs = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1x = p1.x + ((p2.x - p0.x) / 6) * tension;
    const c1y = p1.y + ((p2.y - p0.y) / 6) * tension;
    const c2x = p2.x - ((p3.x - p1.x) / 6) * tension;
    const c2y = p2.y - ((p3.y - p1.y) / 6) * tension;
    segs.push(`C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x} ${p2.y}`);
  }
  return {
    start,
    segs,
    full: start + (segs.length ? ` ${segs.join(' ')}` : ''),
    upTo: (i) => start + (i > 0 ? ` ${segs.slice(0, i).join(' ')}` : ''),
  };
}

function smoothPath(points, tension = 1) {
  if (points.length < 2) return '';
  const { start, segs } = buildRoute(points, tension);
  return start + (segs.length ? ` ${segs.join(' ')}` : '');
}

export function Stage({ model, state, setState }) {
  const nodes = dedupeById(model.data.nodes || []);
  // 指标名必须跟着教具走：历史课的「半殖民地程度」不能被写死成「情绪」
  const curves = model.data.curveLabel || '趋势';
  const last = Math.max(nodes.length - 1, 0);
  const cur = clamp(state.active ?? 0, 0, last);
  const node = nodes[cur];
  const select = (i) => setState((s) => ({ ...s, active: clamp(i, 0, last) }));

  const points = nodes.map(safePoint);
  const route = buildRoute(points);
  const travelled = route.upTo(cur);

  const n = nodes.length;
  const denom = n > 1 ? n - 1 : 1;
  const pctX = (i) => (n === 1 ? 50 : (i / denom) * 100);
  // 逻辑坐标：viewBox 0 0 1000 100，y ∈ [12, 88]
  const yOf = (emotion) => 88 - (clamp(emotion, 0, 100) / 100) * 76;

  const scrollMode = n >= 8; // ≥8 个节点切横向滚动，其余铺满
  const trackMin = scrollMode ? (n - 1) * 140 + 80 : undefined;

  const linePath = n > 1 ? smoothPath(nodes.map((nd, i) => ({ x: pctX(i) * 10, y: yOf(nd.emotion) })), 1) : '';
  const areaPath = n > 1 ? `${linePath} L 1000 100 L 0 100 Z` : '';

  const activeRef = React.useRef(null);
  React.useEffect(() => {
    if (!scrollMode) return;
    const el = activeRef.current;
    if (el && el.scrollIntoView) el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [cur, scrollMode]);

  const labelAnchor = (x) => (x < MAP.w * 0.18 ? 'start' : x > MAP.w * 0.82 ? 'end' : 'middle');
  const anchorDx = (x) => (x < MAP.w * 0.18 ? -10 : x > MAP.w * 0.82 ? 10 : 0);

  if (!nodes.length) {
    return (
      <div className="flex h-full items-center justify-center px-10 text-center text-[16px]" style={{ color: 'var(--ink-3)' }}>
        这份教具还没有时间轴节点，请在 JSON 抽屉里补充 data.nodes
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1">
        {/* ── 左：行迹图 */}
        <div className="relative min-h-0 min-w-0 flex-1">
          <svg viewBox={`0 0 ${MAP.w} ${MAP.h}`} preserveAspectRatio="xMidYMid meet" className="h-full w-full" role="img" aria-label={`${model.meta.title} 行迹地图`}>
            <defs>
              <linearGradient id="lw-tl-route" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.4" />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.92" />
              </linearGradient>
              <pattern id="lw-grid" width="26" height="26" patternUnits="userSpaceOnUse">
                <circle cx="1.5" cy="1.5" r="1.5" fill="var(--accent)" opacity="0.14" />
              </pattern>
            </defs>

            <rect x="0" y="0" width={MAP.w} height={MAP.h} fill="url(#lw-grid)" opacity="0.4" />

            {n > 1 && (
              <>
                <path d={route.full} fill="none" stroke="var(--accent)" strokeOpacity="0.22" strokeWidth="2" strokeDasharray="5 7" />
                <path d={travelled} fill="none" stroke="url(#lw-tl-route)" strokeWidth="2.8" strokeLinecap="round" />
              </>
            )}

            {nodes.map((nd, i) => {
              const p = points[i];
              const isActive = i === cur;
              const above = p.y > MAP.h * 0.55;
              const anchor = labelAnchor(p.x);
              const dx = anchorDx(p.x);
              return (
                <g
                  key={nd.id || i}
                  onClick={() => select(i)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && select(i)}
                  className="lw-node cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`${nd.year} 年 ${nd.place}：${nd.title}`}
                  aria-pressed={isActive}
                >
                  {isActive && (
                    <>
                      <circle cx={p.x} cy={p.y} r="30" fill="var(--accent)" fillOpacity="0.08" />
                      <circle cx={p.x} cy={p.y} r="18" fill="none" stroke="var(--accent)" strokeOpacity="0.38" strokeWidth="1" />
                    </>
                  )}
                  <circle cx={p.x} cy={p.y} r="28" fill="transparent" />
                  <circle cx={p.x} cy={p.y} r={isActive ? 8.5 : 6} fill={isActive ? 'var(--accent)' : 'var(--surface)'} stroke="var(--accent)" strokeWidth={isActive ? 2 : 1.8} strokeOpacity={i <= cur ? 1 : 0.45} />
                  <circle className="lw-focus-ring" cx={p.x} cy={p.y} r="22" fill="none" stroke="var(--accent)" strokeWidth="2" strokeOpacity="0.55" />
                  <text
                    x={p.x + dx}
                    y={above ? p.y - 20 : p.y + 48}
                    textAnchor={anchor}
                    fontSize="16"
                    fontWeight="600"
                    fill={isActive ? 'var(--accent)' : 'var(--ink)'}
                    fillOpacity={isActive ? 1 : 0.85}
                    stroke="var(--surface)"
                    strokeWidth="5"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    {nd.place}
                  </text>
                  <text
                    x={p.x + dx}
                    y={above ? p.y - 38 : p.y + 30}
                    textAnchor={anchor}
                    fontSize="13"
                    fill="var(--ink-3)"
                    stroke="var(--surface)"
                    strokeWidth="5"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    style={{ fontFamily: 'var(--font-num)', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {nd.year}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* ── 右：文本信息栏（内部滚动，绝不撑破画布） */}
        <aside className="flex w-[404px] shrink-0 flex-col overflow-y-auto px-8 py-6" style={{ borderLeft: '1px solid var(--hairline)' }}>
          <div className="flex items-baseline justify-between">
            <span className="label-xs">节点 {String(cur + 1).padStart(2, '0')}</span>
            <span className="num text-[14px]" style={{ color: 'var(--ink-3)' }}>
              {node.year} · {node.place}
            </span>
          </div>

          <p key={`${node.id}-poem`} className="rise mt-5 text-[28px] font-medium leading-[1.42]" style={{ color: 'var(--ink)', wordBreak: 'break-word' }}>
            {node.poem.text}
          </p>
          <p className="mt-3 text-[14px]" style={{ color: 'var(--accent)' }}>
            {node.poem.source}
          </p>

          <div className="my-5 h-px w-full shrink-0" style={{ background: 'var(--hairline)' }} />

          <div className="text-[19px] font-medium" style={{ color: 'var(--ink)' }}>
            {node.title}
          </div>
          <p className="mt-2 text-[14px] leading-[1.7]" style={{ color: 'var(--ink-2)' }}>
            {node.place} · {node.year} 年
          </p>

          <div className="mt-auto pt-5">
            <div className="mb-2 flex items-baseline justify-between">
              <span className="label-xs">{curves}</span>
              <span className="num text-[15px] font-semibold" style={{ color: 'var(--accent)' }}>
                {node.emotion}
              </span>
            </div>
            <div className="h-[4px] w-full overflow-hidden rounded-full" style={{ background: 'var(--track)' }}>
              <div className="h-full rounded-full" style={{ width: `${clamp(node.emotion, 0, 100)}%`, background: 'var(--accent)', transition: 'width 280ms ease' }} />
            </div>

            <div className="mt-6 h-px w-full" style={{ background: 'var(--hairline)' }} />
            <div className="mt-4">
              <span className="label-xs">教学要点</span>
              <p className="clamp-2 mt-2 text-[14px] leading-[1.7]" style={{ color: 'var(--ink-2)' }}>
                {model.pedagogy.keyPoint}
              </p>
            </div>
            <RailFooter />
          </div>
        </aside>
      </div>

      {/* ── 下：指标曲线 × 时间轴（零测量，纯百分比；标题随 curveLabel 动态） ── */}
      <div data-curve className="relative shrink-0 px-10 pb-3 pt-3" style={{ borderTop: '1px solid var(--hairline)' }}>
        <div className="mb-2 flex items-center justify-between">
          <span className="label-xs">{curves} × 时间轴</span>
          <span className="text-[14px]" style={{ color: 'var(--ink-3)' }}>
            {scrollMode ? '节点较多 · 可左右滑动，点击自动居中' : '点击节点或拖动下方时间轴'}
          </span>
        </div>

        <div className="relative">
          {scrollMode && (
            <>
              <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8" style={{ background: 'linear-gradient(to right, var(--surface), rgba(255,255,255,0))' }} />
              <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8" style={{ background: 'linear-gradient(to left, var(--surface), rgba(255,255,255,0))' }} />
            </>
          )}

          <div className={scrollMode ? 'lw-hscroll overflow-x-auto overflow-y-hidden' : ''}>
            <div style={{ minWidth: trackMin }}>
              {/* 折线层：固定逻辑坐标 + 非等比拉伸，只有线，没有文字 */}
              <div className="relative" style={{ height: 92 }}>
                <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" role="img" aria-label={`${curves}曲线`}>
                  <defs>
                    <linearGradient id="lw-tl-area" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.1" />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <line x1="0" y1="88" x2="1000" y2="88" stroke="var(--hairline)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                  {n > 1 && (
                    <>
                      <path d={areaPath} fill="url(#lw-tl-area)" />
                      <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                      <line
                        x1={pctX(cur) * 10}
                        y1="8"
                        x2={pctX(cur) * 10}
                        y2="88"
                        stroke="var(--accent)"
                        strokeOpacity="0.42"
                        strokeWidth="1"
                        strokeDasharray="3 4"
                        vectorEffect="non-scaling-stroke"
                      />
                    </>
                  )}
                </svg>

                {nodes.map((nd, i) => {
                  const isActive = i === cur;
                  return (
                    <button
                      key={`dot-${nd.id || i}`}
                      ref={i === cur ? activeRef : null}
                      onClick={() => select(i)}
                      aria-label={`跳到 ${nd.year} 年`}
                      aria-pressed={isActive}
                      className="lw-node absolute flex h-[56px] w-[56px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
                      style={{ left: `${pctX(i)}%`, top: `${yOf(nd.emotion)}%`, outline: 'none' }}
                    >
                      <span
                        className="block shrink-0 rounded-full"
                        style={{
                          width: isActive ? 14 : 10,
                          height: isActive ? 14 : 10,
                          background: isActive ? 'var(--accent)' : 'var(--surface)',
                          border: '2px solid var(--accent)',
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              {/* 年份层：HTML 百分比定位，与节点共享同一 x */}
              <div className="relative mt-1" style={{ height: 28 }}>
                {nodes.map((nd, i) => (
                  <span
                    key={`year-${nd.id || i}`}
                    data-year={nd.year}
                    className="num absolute -translate-x-1/2 whitespace-nowrap"
                    style={{
                      left: `${pctX(i)}%`,
                      top: 0,
                      fontSize: 14,
                      lineHeight: '18px',
                      color: i === cur ? 'var(--accent)' : 'var(--ink-3)',
                      fontWeight: i === cur ? 600 : 400,
                    }}
                  >
                    {nd.year}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}

export function Controls({ model, state, setState }) {
  const nodes = dedupeById(model.data.nodes || []);
  const last = Math.max(nodes.length - 1, 0);
  const active = clamp(state.active ?? 0, 0, last);
  const metric = model.data.curveLabel || '指数';
  /* 原生 range 的 thumb 圆心活动区间是 [r, 100% - r]，
     刻度点 / 文字 / 填充 / 自定义圆心必须全部用同一套内缩坐标，否则必然错位。 */
  const ratio = (i) => (last === 0 ? 0 : i / last);
  const pos = (i) => `calc(var(--thumb-r) + (100% - var(--thumb-r) * 2) * ${ratio(i)})`;

  return (
    <div className="flex h-full w-full items-center gap-10">
      <div className="flex shrink-0 flex-col gap-1">
        <span className="label-xs">时间轴</span>
        <span className="num text-[24px] font-medium" style={{ color: 'var(--ink)' }}>
          {nodes[active] ? nodes[active].year : '—'}
        </span>
      </div>

      <div className="relative min-w-0 flex-1">
        <div className="lw-slider">
          <div className="lw-slider__track">
            <div className="lw-slider__fill" style={{ width: pos(active) }} />
          </div>
          {/* 节点刻度：与下方地名同一百分比坐标系，可点击、hover 放大 */}
          {nodes.map((nd, i) => (
            <button
              key={`tick-${nd.id || i}`}
              type="button"
              data-tl-tick={i}
              data-on={i === active ? 'true' : 'false'}
              aria-label={`跳到 ${nd.year} 年`}
              onClick={() => setState((s) => ({ ...s, active: i }))}
              className="lw-tick"
              style={{ left: pos(i) }}
            />
          ))}
          <input
            type="range"
            min={0}
            max={last}
            step={1}
            value={active}
            disabled={last === 0}
            aria-label="时间轴位置"
            onChange={(e) => setState((s) => ({ ...s, active: Number(e.target.value) }))}
          />
          {/* 自绘圆心：与刻度 / 文字共用同一 ratio，几何上不可能错位 */}
          <span className="lw-slider__thumb" data-tl-thumb style={{ left: pos(active) }} />
        </div>
        <div className="relative mt-1 h-4">
          {nodes.map((nd, i) => {
            // 首尾节点贴边对齐，避免文字被裁；中间节点严格居中于刻度点
            const first = i === 0;
            const lastOne = i === nodes.length - 1 && nodes.length > 1;
            const align = first ? 'translateX(0)' : lastOne ? 'translateX(-100%)' : 'translateX(-50%)';
            return (
              <span
                key={(nd.id || i) + '-tick'}
                data-tl-label={i}
                className="tick-label absolute whitespace-nowrap"
                style={{
                  left: pos(i),
                  transform: align,
                  color: i === active ? 'var(--accent)' : 'var(--ink-3)',
                  fontWeight: i === active ? 600 : 400,
                }}
              >
                {nd.place}
              </span>
            );
          })}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 rounded-full px-5 py-2.5" style={{ background: 'var(--accent-weak)' }}>
        <span className="label-xs" style={{ color: 'var(--accent)' }}>
          {metric}
        </span>
        <span className="num text-[22px] font-semibold" style={{ color: 'var(--accent)' }}>
          {nodes[active] ? nodes[active].emotion : '—'}
        </span>
      </div>
    </div>
  );
}
