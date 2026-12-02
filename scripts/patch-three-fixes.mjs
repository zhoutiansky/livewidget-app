import { readFileSync, writeFileSync } from 'node:fs';

/* ── 1. 契约：drawScript 用解构写 api 也应通过 ── */
{
  const p = 'livewidget-pedagogy-skill/scripts/contract.mjs';
  let s = readFileSync(p, 'utf8');
  s = s.replace(
    "      if (data.drawScript && !/api\\.(draw|theme|width|height|params)/.test(data.drawScript)) add('data.drawScript', '未使用宿主注入的 api（必须通过 api.draw/theme 作画）');",
    "      if (data.drawScript && !/\\bapi\\b/.test(data.drawScript)) add('data.drawScript', '未使用宿主注入的 api（必须通过 api.draw/theme 作画）');",
  );
  writeFileSync(p, s);
  console.log('contract api check relaxed:', s.includes('/\\bapi\\b/'));
}

/* ── 2. Flow：高亮改为直接上下游（闭环图不会全亮） ── */
{
  const p = 'src/stages/FlowStage.jsx';
  let s = readFileSync(p, 'utf8');
  const start = s.indexOf('  const highlight = React.useMemo(() => {');
  const end = s.indexOf('  const stepNode = nodes[');
  if (start < 0 || end < 0) throw new Error('highlight block not found');
  const block = `  // 只高亮直接上下游：闭环图（血液循环）做全图传递会变成"全都亮"，失去指示意义
  const highlight = React.useMemo(() => {
    if (!selected) return null;
    const set = new Set([selected]);
    for (const nxt of adj[selected] || []) set.add(nxt);
    for (const prev of adj[selected + '|in'] || []) set.add(prev);
    return set;
  }, [selected, adj]);

`;
  s = s.slice(0, start) + block + s.slice(end);
  writeFileSync(p, s);
  console.log('flow highlight:', s.includes('只高亮直接上下游'));
}

/* ── 3. Syntax：visible 记忆化 + 状态回写防抖 + 边框简写冲突 ── */
{
  const p = 'src/stages/SyntaxStage.jsx';
  let s = readFileSync(p, 'utf8');

  s = s.replace(
    '  const mainOnly = !!state.mainOnly;\n  const visible = mainOnly ? blocks.filter((b) => b.main) : blocks;',
    '  const mainOnly = !!state.mainOnly;\n  const visible = React.useMemo(() => (mainOnly ? blocks.filter((b) => b.main) : blocks), [blocks, mainOnly]);',
  );

  s = s.replace(
    '      setBox({ w, h });\n      setArcs(next);',
    '      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));\n      setArcs((prev) => (prev.length === next.length && prev.every((a, i) => a.d === next[i].d && a.active === next[i].active) ? prev : next));',
  );

  s = s.replace(
    "                  border: `1px solid ${on ? 'var(--accent)' : 'var(--hairline)'}`,\n                  borderBottom: isMain ? `2px solid var(--accent-line)` : '1px solid var(--hairline)',",
    "                  borderTop: `1px solid ${on ? 'var(--accent)' : 'var(--hairline)'}`,\n                  borderLeft: `1px solid ${on ? 'var(--accent)' : 'var(--hairline)'}`,\n                  borderRight: `1px solid ${on ? 'var(--accent)' : 'var(--hairline)'}`,\n                  borderBottom: isMain ? '2px solid var(--accent-line)' : `1px solid ${on ? 'var(--accent)' : 'var(--hairline)'}`,",
  );

  writeFileSync(p, s);
  console.log('syntax memo:', s.includes('React.useMemo(() => (mainOnly'), '| border split:', s.includes('borderTop: `1px'), '| guard:', s.includes('prev.w === w'));
}
