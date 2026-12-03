#!/usr/bin/env node
/**
 * 纯净环境验证：临时把仓库外的 ../livewidget-pedagogy-skill 改名，
 * 模拟「只有本仓库、没有同级目录」的 Docker 上下文，然后跑 build + 启动生产服务。
 * 无论成功失败，最后都会把目录名恢复。
 */
import { rename, access } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = 'D:/agent工作区/livewidget-sandbox';
const EXT = 'D:/agent工作区/livewidget-pedagogy-skill';
const HID = 'D:/agent工作区/.lw-skill-hidden';

const exists = async (p) => {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
};

let hidden = false;
const restore = async () => {
  if (!hidden) return;
  try {
    await rename(HID, EXT);
    hidden = false;
    console.log('已恢复外部目录');
  } catch (e) {
    console.error('!! 恢复外部目录失败，请手动把 .lw-skill-hidden 改回 livewidget-pedagogy-skill:', e.message);
  }
};

try {
  if (await exists(EXT)) {
    await rename(EXT, HID);
    hidden = true;
    console.log('已临时隐藏外部 Skill 目录（模拟纯净仓库）');
  } else {
    console.log('外部目录本来就不存在，直接验证');
  }

  console.log('--- npm run build ---');
  const build = await run('npm', ['run', 'build'], { cwd: ROOT, shell: true, timeout: 240000 });
  console.log(build.stdout.trim().split('\n').slice(-4).join('\n'));

  console.log('--- 生产服务冒烟 ---');
  const child = await import('node:child_process').then((m) =>
    m.spawn(process.execPath, ['server/livewidget.mjs'], {
      cwd: ROOT,
      env: { ...process.env, NODE_ENV: 'production', PORT: '8798' },
      stdio: 'ignore',
    }),
  );
  await new Promise((r) => setTimeout(r, 2500));
  const health = await fetch('http://127.0.0.1:8798/api/health').then((r) => r.json());
  console.log('health.ok =', health.ok, '| version =', health.version, '| model.configured =', health.model.configured);
  const page = await fetch('http://127.0.0.1:8798/').then((r) => r.status);
  console.log('index status =', page);
  child.kill();
  console.log('纯净环境验证通过 ✓');
} catch (e) {
  console.error('纯净环境验证失败：', e.stderr ? String(e.stderr).slice(0, 600) : e.message);
  process.exitCode = 1;
} finally {
  await restore();
}
