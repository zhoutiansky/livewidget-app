#!/usr/bin/env node
/**
 * Windows 桌面包出包：npm run build:win
 *
 * 1. 构建桌面端前端（相对路径 + 生产 API 注入，见 build-desktop.mjs）；
 * 2. 调 electron-builder 产出 NSIS 安装版 + portable 便携版 + zip 绿色包；
 * 3. 校验 release/ 下三个产物均存在并打印体积。
 *
 * 缓存默认放在仓库外（Windows：%LOCALAPPDATA%\electron-builder\Cache），
 * 避免仓库内堆积数百 MB 且被 Vite watcher 监听。
 *
 * 国内网络：默认使用 npmmirror 的 Electron / electron-builder 二进制镜像。
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ROOT, buildDesktop, run } from './build-desktop.mjs';

const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;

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

/** 仓库外的下载缓存目录：Windows 用 %LOCALAPPDATA%，其他平台用 ~/.cache */
function externalCacheDir(kind) {
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
    return join(base, kind, 'Cache');
  }
  return join(homedir(), '.cache', kind);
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

  // 生成 SHA256SUMS-<version>.txt（逐文件 64 位十六进制 + 文件名）
  const sums = artifacts
    .slice()
    .sort((a, b) => a.file.localeCompare(b.file))
    .map((item) => {
      const hash = createHash('sha256').update(readFileSync(item.file)).digest('hex');
      return `${hash}  ${item.file.split(/[\\/]/).pop()}`;
    })
    .join('\n');
  const sumsPath = join(releaseDir, `SHA256SUMS-${VERSION}.txt`);
  writeFileSync(sumsPath, sums + '\n', 'utf8');
  console.log(`\n[win] 校验文件：${sumsPath}`);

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
  env.ELECTRON_CACHE = process.env.ELECTRON_CACHE || externalCacheDir('electron');
  env.ELECTRON_BUILDER_CACHE = process.env.ELECTRON_BUILDER_CACHE || externalCacheDir('electron-builder');
  env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';

  console.log(`[win] Electron 缓存：${env.ELECTRON_CACHE}`);
  console.log(`[win] electron-builder 缓存：${env.ELECTRON_BUILDER_CACHE}`);

  console.log('[win] electron-builder --win（nsis + portable + zip）…');
  await run(process.execPath, [resolveBuilderCli(), '--win', '--publish', 'never'], { env });
  reportArtifacts();
}

main().catch((error) => {
  console.error('[win] 打包失败：', error.message);
  process.exit(1);
});
