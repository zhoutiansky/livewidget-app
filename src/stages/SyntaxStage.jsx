import React from 'react';
import { RailFooter } from '../lib/railSlot.jsx';
import { resolveTree } from '../lib/graph.js';

/**
 * SyntaxStage — Apple Books 风格「纯净原句 + 阶梯树」（fallbackMode: syntax）
 *
 *   去箭头化 + 大屏教学尺度：
 *   · 上半区：无框大号原句，选中淡彩胶囊 + 底部强调线，被修饰词虚线下划线
 *   · 下半区：主干卡片横排（占主舞台 72% 宽），修饰层用「垂直首尾连杆 + 胶囊标签」挂在正下方
 *   · 连杆严格起于父卡片底边、止于子卡片顶边，不用 border-left 长线
 */

export function makeSyntaxState(model) {
  const blocks = model.data.blocks || [];
  const first = blocks.find((b) => b.main) || blocks[0];
  return { selected: first ? first.id : null, mainOnly: false };
}

const LINE = 'var(--hairline-strong)';

/** 首尾精确锚定的垂直连杆（正常文档流，无绝对定位） */
function Connector({ label, active }) {
  return (
    <div className="flex shrink-0 flex-col items-center" data-connector>
      <span style={{ width: 1.5, height: 9, background: LINE }} />
      {label ? (
        <span
          className="my-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px]"
          style={{
            background: 'var(--surface)',
            border: `1px solid ${active ? 'var(--accent-line)' : 'var(--hairline)'}`,
            color: active ? 'var(--accent)' : 'var(--ink-3)',
            boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 3px 8px rgba(0,0,0,0.05)',
          }}
        >
          {label}
        </span>
      ) : null}
      <span style={{ width: 1.5, height: 9, background: LINE }} />
      <span style={{ width: 3.5, height: 3.5, borderRadius: 999, background: 'var(--accent)', opacity: 0.5, marginBottom: 1 }} />
    </div>
  );
}

export default function SyntaxStage({ model, state, setState }) {
  /* 层级唯一真源 = linkTo：顶层只由「无有效父节点」派生，
     不再用 main 与 linkTo 两套条件各挂一次，杜绝同一 id 渲染两遍。 */
  const tree = React.useMemo(() => resolveTree(model.data.blocks || [], { parentKey: 'linkTo', mainKey: 'main' }), [model.data.blocks]);
  const blocks = tree.list;
  const mainOnly = !!state.mainOnly;
  const selected = blocks.find((b) => b.id === state.selected) || null;
  const linkTargetId = selected && selected.linkTo ? selected.linkTo : null;

  const kidsOf = React.useMemo(() => {
    const map = {};
    for (const [parent, kids] of tree.kidsOf.entries()) map[parent] = kids;
    return map;
  }, [tree]);

  /* 唯一性由结构保证 + renderedIds 兜底：
     在 useMemo 里做一次纯 DFS，把树摊平成「节点 + 子节点」的不可变结构；
     同一个 id 只可能被收进去一次，渲染阶段不再有任何可变状态。 */
  const visible = React.useMemo(() => {
    const renderedIds = new Set();
    const walk = (node, depth) => {
      if (!node || node.id == null || renderedIds.has(node.id)) return null;
      renderedIds.add(node.id);
      const kids = mainOnly ? [] : (kidsOf[node.id] || []).map((k) => walk(k, depth + 1)).filter(Boolean);
      return { node, depth, kids };
    };
    return tree.roots.map((r) => walk(r, 0)).filter(Boolean);
  }, [tree, kidsOf, mainOnly]);

  const select = (id) => setState((s) => ({ ...s, selected: s.selected === id ? null : id }));

  // 学科化文案：化学看「反应/变价」，其余看「句式/主干」
  const isChem = /化学/.test((model.meta && model.meta.subject) || '') || model.data.mode === 'formula';
  const labelFull = isChem ? '完整反应' : '完整句式';
  const labelCore = isChem ? '核心变价' : '只看主干';

  const roles =
    model.data.roles && model.data.roles.length
      ? model.data.roles
      : [...new Set(blocks.map((b) => b.role))].map((r) => ({ id: r, label: r }));

  function LadderNode({ item }) {
    const { node: block, depth, kids } = item;
    const on = block.id === state.selected;
    return (
      <div className="flex flex-col items-center" data-tree-id={block.id}>
        <button
          onClick={() => select(block.id)}
          aria-pressed={on}
          className="rounded-2xl px-6 py-4 text-left"
          style={{
            /* 弹性自适应：顶层卡片保底 216px（> encouragement 整词宽 + 内边距），
               子级按内容收缩；最大 320px，超出只可能在空格处换行 */
            width: 'fit-content',
            minWidth: depth === 0 ? 240 : 140,
            maxWidth: 320,
            flexShrink: 0,
            background: on ? 'var(--accent-weak)' : 'var(--surface)',
            border: `1.5px solid ${on ? 'var(--accent-line)' : 'var(--hairline)'}`,
            boxShadow: on ? '0 2px 8px var(--accent-weak), 0 10px 22px var(--accent-weak)' : 'var(--shadow-card)',
            transition: 'all 240ms var(--ease-ios)',
          }}
        >
          <span className="block text-[13px] font-medium tracking-wide" style={{ color: on ? 'var(--accent)' : 'var(--ink-3)' }}>
            {block.role}
          </span>
          <span
            className="mt-1 block text-[21px] font-medium leading-snug"
            style={{ color: 'var(--ink)', overflowWrap: 'break-word', wordBreak: 'normal', hyphens: 'none' }}
          >
            {block.text}
          </span>
        </button>

        {kids.length > 0 && (
          <div className="flex items-start justify-center gap-8">
            {kids.map((k) => (
              <div key={k.node.id} className="flex flex-col items-center">
                <Connector label={k.node.linkLabel} active={k.node.id === state.selected} />
                <LadderNode item={k} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col px-10 pb-2 pt-5">
        {/* 上半区：纯净原句 */}
        <div className="flex shrink-0 flex-col items-center" style={{ minHeight: 158 }}>
          <div className="flex w-full items-baseline justify-between">
            <span className="label-xs">{model.data.mode === 'formula' ? '原式 · 点击任意成分' : '原句 · 点击任意成分'}</span>
            <span className="text-[13px]" style={{ color: 'var(--ink-3)' }}>
              {mainOnly ? labelCore : labelFull} · {blocks.length} 个成分
            </span>
          </div>
          <div className="mt-5 flex flex-wrap items-baseline justify-center gap-x-2 gap-y-2">
            {blocks.map((b) => {
              const on = b.id === state.selected;
              const isTarget = b.id === linkTargetId;
              return (
                <button
                  key={b.id}
                  data-block-id={b.id}
                  onClick={() => select(b.id)}
                  aria-pressed={on}
                  className="relative rounded-[14px] px-2 py-1"
                  style={{
                    fontSize: 34,
                    lineHeight: 1.3,
                    fontWeight: b.main ? 600 : 500,
                    color: 'var(--ink)',
                    background: on ? 'var(--accent-weak)' : 'transparent',
                    border: 0,
                    boxShadow: 'none',
                    transition: 'background 220ms var(--ease-ios)',
                  }}
                >
                  {b.text}
                  {isTarget && (
                    <span
                      aria-hidden="true"
                      style={{ position: 'absolute', left: 10, right: 10, bottom: 4, height: 0, borderBottom: '1.5px dashed var(--accent)', opacity: 0.45 }}
                    />
                  )}
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: 10,
                      right: 10,
                      bottom: 2,
                      height: 3,
                      borderRadius: 999,
                      background: on ? 'var(--accent)' : 'transparent',
                      transition: 'background 220ms var(--ease-ios)',
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* 下半区：阶梯树（占主舞台 72% 宽，大屏教学尺度） */}
        <div className="mt-4 flex min-h-0 flex-1 justify-center overflow-auto pb-2">
          <div className="flex w-[92%] flex-wrap items-start justify-center gap-x-7 gap-y-6" data-ladder>
            {visible.map((item) => (
              <LadderNode key={item.node.id} item={item} />
            ))}
          </div>
        </div>
      </div>

      <aside className="flex w-[360px] shrink-0 flex-col overflow-y-auto px-8 py-7" style={{ borderLeft: '1px solid var(--hairline)' }}>
        <span className="label-xs">成分解析</span>
        <div className="mt-3 flex items-baseline gap-3">
          <span className="text-[27px] font-semibold" style={{ color: 'var(--ink)' }}>
            {selected ? selected.role : '—'}
          </span>
          {selected && selected.main && (
            <span className="rounded-full px-3 py-1 text-[12px]" style={{ background: 'var(--accent-weak)', color: 'var(--accent)' }}>
              主干
            </span>
          )}
        </div>
        <p className="mt-3 text-[17px] leading-[1.6]" style={{ color: 'var(--ink-2)' }}>
          {selected ? selected.text : '点击上面任意成分查看解析'}
        </p>
        {selected && selected.note && (
          <p className="clamp-2 mt-3 text-[14px] leading-[1.7]" style={{ color: 'var(--ink-3)' }}>
            {selected.note}
          </p>
        )}
        {selected && selected.linkTo && (
          <div className="mt-4 rounded-xl px-4 py-3 text-[14px]" style={{ background: 'var(--accent-weak)', color: 'var(--accent)' }}>
            修饰 → {blocks.find((b) => b.id === selected.linkTo)?.text || selected.linkTo}
          </div>
        )}

        <div className="mt-auto pt-8">
          <span className="label-xs">成分图例</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {roles.map((r) => (
              <span key={r.id} className="rounded-full px-3 py-1.5 text-[13px]" style={{ background: 'var(--fill)', color: 'var(--ink-2)' }}>
                {r.label}
              </span>
            ))}
          </div>
        </div>
        <RailFooter />
      </aside>
    </div>
  );
}

export function SyntaxControls({ model, state, setState }) {
  const blocks = model.data.blocks || [];
  const isChem = /化学/.test((model.meta && model.meta.subject) || '') || model.data.mode === 'formula';
  const labelFull = isChem ? '完整反应' : '完整句式';
  const labelCore = isChem ? '核心变价' : '只看主干';
  const roles = [...new Set(blocks.map((b) => b.role))];
  const selected = blocks.find((b) => b.id === state.selected);

  return (
    <div className="flex h-full w-full items-center gap-5 overflow-hidden">
      <div className="seg shrink-0" role="group" aria-label="显示模式">
        <button data-active={!state.mainOnly} onClick={() => setState((s) => ({ ...s, mainOnly: false }))}>
          {labelFull}
        </button>
        <button data-active={!!state.mainOnly} onClick={() => setState((s) => ({ ...s, mainOnly: true }))}>
          {labelCore}
        </button>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
        {roles.map((r) => {
          const on = selected && selected.role === r;
          const first = blocks.find((b) => b.role === r);
          return (
            <button
              key={r}
              onClick={() => {
                if (!first) return;
                setState((s) => ({ ...s, selected: first.id }));
                // 等选中态渲染完再把对应卡片滚到画布中央
                requestAnimationFrame(() => {
                  requestAnimationFrame(() => {
                    const el = document.querySelector(`[data-tree-id="${first.id}"]`);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
                  });
                });
              }}
              aria-pressed={!!on}
              className="shrink-0 rounded-full px-4 text-[14px]"
              style={{
                height: 46,
                background: on ? 'var(--accent-weak)' : 'transparent',
                border: 0,
                color: on ? 'var(--accent)' : 'var(--ink-2)',
                transition: 'all 220ms var(--ease-ios)',
              }}
            >
              {r}
            </button>
          );
        })}
      </div>
    </div>
  );
}
