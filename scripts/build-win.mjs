#!/usr/bin/env node
/**
 * Windows 桌面包出包：npm run build:win
 *
 * 1. 构建桌面端前端（相对路径 + 生产 API 注入，见 build-desktop.mjs）；
 * 2. 调 electron-builder 产出 NSIS 安装版 + portable 便携版；
 * 3. 校验 release/ 下两个 .exe 均存在并打印体积。
 *
 * 国内网络：默认使用 npmmirror 的 Electron / electron-builder 二进制镜像。
 */

import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, buildDesktop, run } from './build-desktop.mjs';

const MIRRORS = {
  ELECTRON_MIRROR: 'https://npmmirror.com/mirrors/electron/',
  ELECTRON_BUILDER_BINARIES_MIRROR: 'https://npmmirror.com/mirrors/electron-builder-binaries/',
};

/** 解析 electron-builder 的 CLI 入口（bin 字段可能是 string 或 map） */
function resolveBuilderCli() {
  const pkgPath = join(ROOT, 'node_modules', 'electron-builder', 'package.json');
  if (!existsSync(pkgPath)) throw new Error('未安装 electron-builder，请先执行 npm install');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.['electron-builder'];
  if (!bin) throw new Error('无法定位 electron-builder CLI 入口');
  return join(ROOT, 'node_modules', 'electron-builder', bin);
}

function humanSize(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB (${bytes.toLocaleString('en-US')} bytes)`;
}

function reportArtifacts() {
  const releaseDir = join(ROOT, 'release');
  const artifacts = existsSync(releaseDir)
    ? readdirSync(releaseDir)
        .filter((file) => /\.(exe|zip)$/i.test(file))
        .map((file) => {
          const full = join(releaseDir, file);
          return { file: full, size: statSync(full).size };
        })
    : [];

  if (artifacts.length < 3) {
    throw new Error(`release/ 下应产出 3 个产物（安装版 + 便携版 + 绿色 zip），实际 ${artifacts.length} 个`);
  }

  console.log('\n[win] 出包完成：');
  for (const item of artifacts.sort((a, b) => a.file.localeCompare(b.file))) {
    console.log(`  - ${item.file}\n    ${humanSize(item.size)}`);
  }
}

async function main() {
  await buildDesktop();

  const env = { ...process.env };
  for (const [key, value] of Object.entries(MIRRORS)) {
    env[key] = process.env[key] || value;
  }
  env.ELECTRON_CACHE = process.env.ELECTRON_CACHE || join(ROOT, '.cache', 'electron');
  env.ELECTRON_BUILDER_CACHE = process.env.ELECTRON_BUILDER_CACHE || join(ROOT, '.cache', 'electron-builder');
  env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';

  console.log('[win] electron-builder --win（nsis + portable）…');
  await run(process.execPath, [resolveBuilderCli(), '--win', '--publish', 'never'], { env });
  reportArtifacts();
}

main().catch((error) => {
  console.error('[win] 打包失败：', error.message);
  process.exit(1);
});
