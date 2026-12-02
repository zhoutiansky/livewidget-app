/**
 * 就地补丁器：绕过 Windows 上 ReplaceFileW 的句柄占用（EIO 32/1175）。
 * 读取同目录 patch-data.mjs 的补丁数组，逐条做字面量替换并原地写回。
 *
 *   node scripts/lw-patch.mjs <patch-data.mjs>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const dataPath = resolve(process.argv[2] || 'scripts/patch-data.mjs');
const patches = (await import(pathToFileURL(dataPath).href)).default;

let ok = 0;
let miss = 0;
for (const p of patches) {
  let src;
  try {
    src = readFileSync(p.file, 'utf8');
  } catch (e) {
    console.log(`READ-FAIL ${p.file} — ${e.message}`);
    miss += 1;
    continue;
  }
  if (!src.includes(p.old)) {
    console.log(`MISS  ${p.file} — ${JSON.stringify(p.old.slice(0, 48))}`);
    miss += 1;
    continue;
  }
  writeFileSync(p.file, src.split(p.old).join(p.new));
  ok += 1;
  console.log(`OK    ${p.file}`);
}
console.log(`\n${ok} applied, ${miss} missed`);
process.exit(miss ? 1 : 0);
