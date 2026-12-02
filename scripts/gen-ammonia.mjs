#!/usr/bin/env node
/** 生成「合成氨 · 勒夏特列」教具，用于验证卡片文字锚点修复 */
import { writeFile, mkdir } from 'node:fs/promises';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const OUT = 'D:/agent工作区/livewidget-sandbox/docs/generated';
const PROMPT =
  '讲一下合成氨反应与勒夏特列原理，能拖动温度和压强看平衡如何移动，底部要有温度、压强两张圆角卡片';

await mkdir(OUT, { recursive: true });
const t0 = Date.now();
const r = await fetch(`${BASE}api/generate`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ prompt: PROMPT, current: null, curriculumAnchor: { grade: '高中', subject: '化学' } }),
  signal: AbortSignal.timeout(180000),
});
const data = await r.json();
if (!data.ok) {
  console.log('FAIL', data.code, data.message);
  process.exit(1);
}
await writeFile(`${OUT}/ammonia.json`, JSON.stringify(data.widget, null, 2));
console.log(`ok ${((Date.now() - t0) / 1000).toFixed(1)}s · ${data.widget.meta.subject} · ${data.widget.meta.title} · ${data.widget.data.kind}`);
