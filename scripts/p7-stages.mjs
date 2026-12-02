const S = 'D:/agent工作区/livewidget-sandbox/src';
const TL = `${S}/stages/TimelineMapStage.jsx`;
const CB = `${S}/stages/InteractiveCanvasStage.jsx`;
const PG = `${S}/stages/ProgrammableStage.jsx`;
const SY = `${S}/stages/SyntaxStage.jsx`;

export default [
  /* ══════════ 时间轴 1：指标名动态化 ══════════ */
  { file: TL, old: `  const curves = model.data.curveLabel || '情绪曲线';`, new: `  // 指标名必须跟着教具走：历史课的「半殖民地程度」不能被写死成「情绪」
  const curves = model.data.curveLabel || '趋势';` },
  { file: TL, old: `          <span className="label-xs">情绪曲线 × 时间轴</span>`, new: `          <span className="label-xs">{curves} × 时间轴</span>` },

  /* ══════════ 时间轴 2：底栏刻度点 + 边缘对齐 ══════════ */
  {
    file: TL,
    old: `export function Controls({ model, state, setState }) {
  const nodes = model.data.nodes || [];
  const last = Math.max(nodes.length - 1, 0);
  const active = clamp(state.active ?? 0, 0, last);
  const pct = last === 0 ? 0 : (active / last) * 100;`,
    new: `export function Controls({ model, state, setState }) {
  const nodes = model.data.nodes || [];
  const last = Math.max(nodes.length - 1, 0);
  const active = clamp(state.active ?? 0, 0, last);
  const pct = last === 0 ? 0 : (active / last) * 100;
  const metric = model.data.curveLabel || '指数';
  const at = (i) => (last === 0 ? 50 : (i / last) * 100);`,
  },
  {
    file: TL,
    old: `          <input
            type="range"
            min={0}
            max={last}
            step={1}
            value={active}
            disabled={last === 0}
            aria-label="时间轴位置"
            onChange={(e) => setState((s) => ({ ...s, active: Number(e.target.value) }))}
          />`,
    new: `          {/* 节点刻度：与下方地名同一百分比坐标系，可点击、hover 放大 */}
          {nodes.map((nd, i) => (
            <button
              key={\`tick-\${nd.id || i}\`}
              type="button"
              data-tl-tick={i}
              data-on={i === active ? 'true' : 'false'}
              aria-label={\`跳到 \${nd.year} 年\`}
              onClick={() => setState((s) => ({ ...s, active: i }))}
              className="lw-tick"
              style={{ left: \`\${at(i)}%\` }}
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
          />`,
  },
  {
    file: TL,
    old: `          {nodes.map((nd, i) => (
            <span
              key={(nd.id || i) + '-tick'}
              className="tick-label absolute -translate-x-1/2 whitespace-nowrap"
              style={{
                left: \`\${last === 0 ? 50 : (i / last) * 100}%\`,
                color: i === active ? 'var(--accent)' : 'var(--ink-3)',
                fontWeight: i === active ? 600 : 400,
              }}
            >
              {nd.place}
            </span>
          ))}`,
    new: `          {nodes.map((nd, i) => {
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
                  left: \`\${at(i)}%\`,
                  transform: align,
                  color: i === active ? 'var(--accent)' : 'var(--ink-3)',
                  fontWeight: i === active ? 600 : 400,
                }}
              >
                {nd.place}
              </span>
            );
          })}`,
  },
  {
    file: TL,
    old: `      <div className="flex shrink-0 items-center gap-2 rounded-full px-5 py-2.5" style={{ background: 'var(--accent-weak)' }}>
        <span className="label-xs" style={{ color: 'var(--accent)' }}>
          情绪
        </span>`,
    new: `      <div className="flex shrink-0 items-center gap-2 rounded-full px-5 py-2.5" style={{ background: 'var(--accent-weak)' }}>
        <span className="label-xs" style={{ color: 'var(--accent)' }}>
          {metric}
        </span>`,
  },

  /* ══════════ 时间轴 3：右栏防截断 ══════════ */
  {
    file: TL,
    old: `        <aside className="flex w-[404px] shrink-0 flex-col overflow-y-auto px-9 py-8" style={{ borderLeft: '1px solid var(--hairline)' }}>`,
    new: `        <aside className="flex w-[404px] shrink-0 flex-col overflow-y-auto px-8 py-6" style={{ borderLeft: '1px solid var(--hairline)' }}>`,
  },
  {
    file: TL,
    old: `          <p key={\`\${node.id}-poem\`} className="rise mt-6 text-[30px] font-medium leading-[1.45]" style={{ color: 'var(--ink)', wordBreak: 'break-word' }}>`,
    new: `          <p key={\`\${node.id}-poem\`} className="rise mt-5 text-[28px] font-medium leading-[1.42]" style={{ color: 'var(--ink)', wordBreak: 'break-word' }}>`,
  },
  {
    file: TL,
    old: `          <div className="my-7 h-px w-full shrink-0" style={{ background: 'var(--hairline)' }} />`,
    new: `          <div className="my-5 h-px w-full shrink-0" style={{ background: 'var(--hairline)' }} />`,
  },
  {
    file: TL,
    old: `          <div className="mt-auto pt-8">`,
    new: `          <div className="mt-auto pt-5">`,
  },
  {
    file: TL,
    old: `            <div className="mt-8 h-px w-full" style={{ background: 'var(--hairline)' }} />
            <div className="mt-5">`,
    new: `            <div className="mt-6 h-px w-full" style={{ background: 'var(--hairline)' }} />
            <div className="mt-4">`,
  },

  /* ══════════ 句式积木 1：长单词不溢出 ══════════ */
  {
    file: SY,
    old: `          <span className="mt-1 block text-[21px] font-medium leading-snug" style={{ color: 'var(--ink)' }}>
            {block.text}
          </span>`,
    new: `          <span
            className="mt-1 block text-[21px] font-medium leading-snug"
            style={{ color: 'var(--ink)', overflowWrap: 'anywhere', wordBreak: 'break-word', hyphens: 'auto' }}
          >
            {block.text}
          </span>`,
  },
  {
    file: SY,
    old: `          className={\`rounded-2xl px-6 py-4 text-left \${depth === 0 ? 'w-full' : ''}\`}
          style={{
            minWidth: 156,`,
    new: `          className={\`rounded-2xl px-6 py-4 text-left \${depth === 0 ? 'w-full' : ''}\`}
          style={{
            minWidth: 156,
            maxWidth: 380,`,
  },

  /* ══════════ 句式积木 2：点成分胶囊 → 平滑滚入视野 ══════════ */
  {
    file: SY,
    old: `              onClick={() => first && setState((s) => ({ ...s, selected: first.id }))}`,
    new: `              onClick={() => {
                if (!first) return;
                setState((s) => ({ ...s, selected: first.id }));
                // 等选中态渲染完再把对应卡片滚到画布中央
                requestAnimationFrame(() => {
                  requestAnimationFrame(() => {
                    const el = document.querySelector(\`[data-tree-id="\${first.id}"]\`);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
                  });
                });
              }}`,
  },

  /* ══════════ 画布字号底线 ══════════ */
  {
    file: PG,
    old: `      const size = Math.max(13, num(opts.size, 15)); // 大屏：标签不低于 13px，轴刻度同理`,
    new: `      // 大屏后排视距：结构标注 / 坐标点名称不低于 14px
      const size = Math.max(14, num(opts.size, 15));`,
  },
  {
    file: PG,
    old: `      const size = Math.max(11, num(opts.size, 14));`,
    new: `      // 数值胶囊属于"关键读数"，下限抬到 14、默认 15
      const size = Math.max(14, num(opts.size, 15));`,
  },
  {
    file: CB,
    old: `function label(ctx, text, x, y, color, size, overrideColor, align) {
  ctx.save();
  ctx.fillStyle = overrideColor || color;
  ctx.font = \`500 \${size}px Inter, "Segoe UI", system-ui, sans-serif\`;`,
    new: `function label(ctx, text, x, y, color, size, overrideColor, align) {
  ctx.save();
  ctx.fillStyle = overrideColor || color;
  // 大屏可读性底线：任何画布标注不小于 14px
  ctx.font = \`500 \${Math.max(14, size)}px Inter, "Segoe UI", system-ui, sans-serif\`;`,
  },

  /* ══════════ 临界状态卡：折叠进出场 ══════════ */
  {
    file: CB,
    old: `        <div className="mt-auto">
          {showCritical && (`,
    new: `        <div className="mt-auto">
          <div className="lw-collapse" data-open={showCritical ? 'true' : 'false'}>
            <div className="lw-collapse-inner">
          {showCritical && (`,
  },
  {
    file: CB,
    old: `                {model.data.critical.message}
              </p>
            </div>
          )}
        </div>`,
    new: `                {model.data.critical.message}
              </p>
            </div>
          )}
            </div>
          </div>
        </div>`,
  },
  {
    file: PG,
    old: `        <div className="mt-auto">
          {telemetry.warn && (`,
    new: `        <div className="mt-auto">
          <div className="lw-collapse" data-open={telemetry.warn ? 'true' : 'false'}>
            <div className="lw-collapse-inner">
          {telemetry.warn && (`,
  },
  {
    file: PG,
    old: `                {telemetry.note || '已越过临界条件'}
              </p>
            </div>
          )}
        </div>`,
    new: `                {telemetry.note || '已越过临界条件'}
              </p>
            </div>
          )}
            </div>
          </div>
        </div>`,
  },

  /* ══════════ 规范同步：字号底线 ══════════ */
  {
    file: 'D:/agent工作区/livewidget-visual-craft/SKILL.md',
    old: `- 大屏最小字号 14px；正文/解析 ≥ 15px；标题 44–48px`,
    new: `- 大屏最小字号 14px；正文/解析 ≥ 15px；标题 44–48px
- **画布内文字底线（适配教室后排视距）**：结构标注 / 坐标点名称 ≥ **14px** 且 500–600 字重；关键数值胶囊与公式标签 **15–16px**。\`draw.label\` 与 \`draw.pill\` 的宿主下限已提到 14px，生成侧不要再写更小的字号；防碰撞引擎按实际字号测量包围盒。`,
  },
];
