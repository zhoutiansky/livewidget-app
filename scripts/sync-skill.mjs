#!/usr/bin/env node
/**
 * 把 ../livewidget-pedagogy-skill 同步进本仓库的 skill/ 目录。
 *
 * 为什么需要：本地开发时服务端读的是同级目录，但部署到 GitHub / Zeabur / Railway 时
 * 只有本仓库会被打包，同级目录不在上下文里。skill/ 是构建用的自包含副本，
 * 由 npm run skill:sync 保持同步，qa-regression 里有一条断言防止漂移。
 */
import { cp, mkdir, readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const SRC = resolve(ROOT, '..', 'livewidget-pedagogy-skill');
const DST = join(ROOT, 'skill');

const SKIP = new Set(['node_modules', '.git']);

async function copyDir(from, to) {
  await mkdir(to, { recursive: true });
  const entries = await readdir(from, { withFileTypes: true });
  for (const e of entries) {
    if (SKIP.has(e.name)) continue;
    const f = join(from, e.name);
    const t = join(to, e.name);
    if (e.isDirectory()) await copyDir(f, t);
    else if (e.isFile()) await cp(f, t);
  }
}

const info = await stat(SRC).catch(() => null);
if (!info || !info.isDirectory()) {
  console.error(`找不到源 Skill 目录：${SRC}`);
  process.exit(1);
}
await copyDir(SRC, DST);
console.log(`已同步 skill/ ← ${SRC}`);
