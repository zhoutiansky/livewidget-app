/**
 * 服务端逻辑自测（不启动 dev server）：
 *   1) 未配置 Key → NO_KEY
 *   2) 假 Key → DeepSeek 401 → BAD_KEY
 *   3) validateAndRepair 对超长标题/多余字段/超量节点的确定性修复
 */
import { Readable } from 'node:stream';
import { handleGenerate, validateAndRepair, readDotEnv } from '../server/livewidget.mjs';
import schema from '../../livewidget-pedagogy-skill/schema.json' with { type: 'json' };
import { readFileSync } from 'node:fs';

const ROOT = process.cwd();

function call(body, env) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = 'POST';
  let status = 0;
  let payload = '';
  const res = {
    set statusCode(v) {
      status = v;
    },
    get statusCode() {
      return status;
    },
    setHeader() {},
    end(d) {
      payload = d;
    },
  };
  return handleGenerate({ req, res, env, root: ROOT }).then(() => ({ status, body: JSON.parse(payload) }));
}

/* 1. 没有 Key */
const noKey = await call({ prompt: '讲一下苏轼的豁达' }, {});
console.log('1) NO_KEY →', noKey.status, noKey.body.code, '|', noKey.body.message.slice(0, 46) + '…');

/* 2. 假 Key（真实打到 DeepSeek，预期 401） */
const badKey = await call({ prompt: '讲一下苏轼的豁达' }, { DEEPSEEK_API_KEY: 'sk-invalid-key-for-test' });
console.log('2) BAD_KEY →', badKey.status, badKey.body.code, '|', (badKey.body.message || '').slice(0, 60) + '…');

/* 3. 确定性修复 */
const broken = JSON.parse(readFileSync('../livewidget-pedagogy-skill/fixtures/sushi-timeline.json', 'utf8'));
broken.meta.title = '苏轼行迹与诗词情绪图谱完整课件'; // 16 字，超 12
broken.caption.text = '这是一段故意写得非常非常长的解析文案，用来验证服务端会把超过五十六个字符的卡片正文自动截断到合规长度，而不是把整份教具退回。';
broken.style = { color: 'red' }; // 多余字段
broken.data.nodes = [...broken.data.nodes, ...broken.data.nodes.map((n, i) => ({ ...n, id: 'x' + i, year: String(1101 + i) }))]; // 12 个节点，超 6
broken.data.nodes[0].emotion = 140; // 超上限

const fixed = validateAndRepair(broken, schema);
console.log('3) 修复后校验通过：', fixed.ok, '| 修复条目', fixed.repairs.length);
for (const r of fixed.repairs.slice(0, 6)) console.log('   ·', r);
console.log('   标题 →', fixed.widget.meta.title, `(${[...fixed.widget.meta.title].length} 字)`);
console.log('   节点数 →', fixed.widget.data.nodes.length, '| 首节点情绪 →', fixed.widget.data.nodes[0].emotion);
console.log('   多余字段 style →', 'style' in fixed.widget ? '仍在（失败）' : '已删除');
process.exit(0);
