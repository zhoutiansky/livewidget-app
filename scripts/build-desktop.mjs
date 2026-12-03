#!/usr/bin/env node
/**
 * 桌面端（Electron）前端构建
 *
 * 关键点：
 *  1. 用 `vite build --mode desktop`，vite.config.js 据此输出 base: './'（相对路径）；
 *  2. 显式注入 VITE_API_BASE_URL=https://157826.xyz，包内不落任何 .env / 服务端密钥；
 *  3. 构建后自检：相对路径 + 生产地址确实进了产物，否则直接失败。
 */

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
/**
 * 以“当前工作目录”为项目根：npm script 必定在仓库根执行。
 * 这样通过 ASCII 路径联接（junction）构建时，传给 NSIS 的路径也是 ASCII，
 * 可绕开 makensis 在含中文路径下无法创建临时文件 / 写出安装包的问题。
 */
export const ROOT = existsSync(join(process.cwd(), 'package.json')) ? process.cwd() : SCRIPT_ROOT;
export const API_BASE_URL = 'https://157826.xyz';

/** 统一的子进程封装：继承 stdio，非 0 退出即失败 */
export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: ROOT, stdio: 'inherit', ...options });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} 退出码 ${code}${signal ? ` (${signal})` : ''}`));
    });
  });
}

/** 校验 dist 产物满足桌面端要求 */
export function verifyDist() {
  const index = join(ROOT, 'dist', 'index.html');
  if (!existsSync(index)) throw new Error('dist/index.html 不存在，前端构建失败');

  const html = readFileSync(index, 'utf8');
  if (!html.includes('./assets/')) {
    throw new Error('dist/index.html 未使用相对资源路径（desktop mode 的 base 应为 ./）');
  }
  if (/(?:src|href)="\/assets\//.test(html)) {
    throw new Error('dist/index.html 仍存在绝对 /assets 路径，Electron 下会 404');
  }

  const assetsDir = join(ROOT, 'dist', 'assets');
  if (!existsSync(assetsDir)) throw new Error('dist/assets 不存在，前端构建失败');
  const bundle = readdirSync(assetsDir)
    .filter((file) => file.endsWith('.js'))
    .map((file) => readFileSync(join(assetsDir, file), 'utf8'))
    .join('\n');
  if (!bundle.includes(API_BASE_URL)) {
    throw new Error(`产物中未找到 ${API_BASE_URL}，VITE_API_BASE_URL 未注入`);
  }

  // 包内不得出现任何 .env / 私钥文件
  const forbidden = ['.env', '.env.local', '.env.production', '.env.desktop'];
  for (const name of forbidden) {
    if (existsSync(join(ROOT, 'dist', name))) throw new Error(`dist 内混入 ${name}，禁止打包`);
  }

  const total = readdirSync(assetsDir).reduce((sum, file) => sum + statSync(join(assetsDir, file)).size, 0);
  console.log(`[desktop] 校验通过：相对资源路径 + 生产 API 已注入（assets ${(total / 1024).toFixed(1)} KB）`);
}

export async function buildDesktop() {
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    VITE_API_BASE_URL: API_BASE_URL,
  };
  console.log(`[desktop] 构建前端：VITE_API_BASE_URL=${API_BASE_URL}`);
  await run(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--mode', 'desktop'], { env });
  verifyDist();
}

const isMain = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isMain) {
  buildDesktop().catch((error) => {
    console.error('[desktop] 构建失败：', error.message);
    process.exit(1);
  });
}
