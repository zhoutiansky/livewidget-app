#!/usr/bin/env node
/**
 * 校验 4 份跨学科测试夹具（或传入的任意 JSON）：
 *   node livewidget-pedagogy-skill/scripts/validate-fixtures.mjs
 *   node livewidget-pedagogy-skill/scripts/validate-fixtures.mjs some.json
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateWidget } from './contract.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const skillRoot = join(here, '..');
const schema = JSON.parse(readFileSync(join(skillRoot, 'schema.json'), 'utf8'));

const args = process.argv.slice(2);
const files = args.length
  ? args
  : readdirSync(join(skillRoot, 'fixtures'))
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => join(skillRoot, 'fixtures', f));

const pad = (s, n) => {
  const width = [...s].reduce((w, ch) => w + (ch.codePointAt(0) > 0x2e80 ? 2 : 1), 0);
  return s + ' '.repeat(Math.max(0, n - width));
};

let failed = 0;
const rows = [];
for (const file of files) {
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const { ok, errors, semantic } = validateWidget(schema, doc);
  if (!ok) failed += 1;
  rows.push({ name: basename(file), ok, errors, semantic, doc });
}

for (const r of rows) {
  const badge = r.ok ? 'PASS' : 'FAIL';
  const tpl = r.doc?.template ?? '?';
  const controls =
    tpl === 'TimelineMapStage'
      ? 1
      : tpl === 'AnatomyBlockStage'
        ? r.doc.data.compare ? 1 : 0
        : (r.doc.data.controls?.length || 0) + (r.doc.data.modes?.length || 0);
  const extra = r.ok
    ? `${tpl} · 标题「${r.doc.meta.title}」${[...r.doc.meta.title].length}字 · 底部控件 ${controls} 个`
    : `${r.errors.length + r.semantic.length} 处问题`;
  console.log(`${badge}  ${pad(r.name, 26)} ${extra}`);
  for (const e of [...r.errors, ...r.semantic]) {
    console.log(`      ✗ ${e.path}  ${e.message}`);
  }
}

console.log('');
console.log(`${rows.length - failed}/${rows.length} 份夹具通过 Schema + 语义校验`);
process.exit(failed === 0 ? 0 : 1);
