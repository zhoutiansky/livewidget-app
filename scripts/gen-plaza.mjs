#!/usr/bin/env node
/**
 * 广场候选生成：用真实模型补 3 个跨学科教具（浮力 / 警车追及 / 供需曲线），
 * 结果落到 docs/plaza-gen/*.json，人工过目后再固化进内置广场库。
 *
 *   node scripts/gen-plaza.mjs
 */
import { writeFile, mkdir } from 'node:fs/promises';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const OUT = 'D:/agent工作区/livewidget-sandbox/docs/plaza-gen';

const JOBS = [
  { key: 'buoyancy', prompt: '演示浮力与阿基米德原理，能拖动排开液体的体积和液体密度看浮力变化，讲初中物理' },
  { key: 'pursuit', prompt: '讲解警车追及问题的位移时间图像，能拖动警车加速度和二者初速度差，看何时追上' },
  { key: 'supply', prompt: '政治经济学供需曲线：拖动供给量和需求量，看均衡价格如何移动' },
];

await mkdir(OUT, { recursive: true });

for (const job of JOBS) {
  const t0 = Date.now();
  try {
    const r = await fetch(`${BASE}api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: job.prompt, current: null, curriculumAnchor: null }),
      signal: AbortSignal.timeout(150000),
    });
    const data = await r.json();
    if (!data.ok) {
      console.log(`${job.key} FAIL ${data.code} ${data.message}`);
      continue;
    }
    await writeFile(`${OUT}/${job.key}.json`, JSON.stringify(data.widget, null, 2));
    console.log(`${job.key} ok ${((Date.now() - t0) / 1000).toFixed(1)}s · ${data.widget.meta.subject} · ${data.widget.meta.title} · ${data.widget.data.kind}`);
  } catch (e) {
    console.log(`${job.key} ERR ${e.message}`);
  }
}
