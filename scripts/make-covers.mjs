#!/usr/bin/env node
/**
 * 真实封面采集：对「首页 4 张 + 广场 10 件」做双主题 2x 纯净渲染。
 *
 *   ?cover=1       只渲染主白卡（隐藏顶栏 / 控件 / Dock / 右侧遥测栏）
 *   ?theme=board   黑板主题，避免深色卡片上出现白块封面
 *   dpr=2          物理像素，310×138 的卡面上依然锐利
 *
 *   node scripts/make-covers.mjs
 */
import { connect, openPage, goto, screenshot } from './cdp.mjs';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const OUT = 'D:/agent工作区/livewidget-sandbox/.shots/covers-raw';

/** 首页 4 张 + 广场其余，合起来覆盖全部可点开的静态教具 */
const KEYS = ['sushi', 'refraction', 'cell', 'syntax', 'projectile', 'photosynthesis', 'profit', 'solar', 'buoyancy', 'supply'];
const THEMES = ['paper', 'board'];

const cdp = await connect();
const page = await openPage(cdp, { width: 1920, height: 1080, dpr: 2 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const theme of THEMES) {
  for (const key of KEYS) {
    const url = `${BASE}?preset=${key}&cover=1${theme === 'board' ? '&theme=board' : ''}`;
    await goto(page, url, 1100);
    await sleep(500);
    await screenshot(page, `${OUT}/${key}-${theme}.png`);
    console.log(`${key}-${theme}`);
  }
}

cdp.close();
setTimeout(() => process.exit(0), 60);
