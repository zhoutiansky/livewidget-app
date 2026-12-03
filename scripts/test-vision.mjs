import { readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:8796';
const MOCK = 'http://127.0.0.1:8790';
const png = `data:image/png;base64,${readFileSync('D:/agent工作区/livewidget-sandbox/build/icon.png').toString('base64').slice(0, 2000)}`;

const post = (body) =>
  fetch(`${BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then(async (r) => ({ status: r.status, json: await r.json() }));

console.log('--- 1) 纯文本（向后兼容）---');
const t1 = await post({ prompt: '苏轼的行迹与情绪变化' });
console.log('status', t1.status, 'ok', t1.json.ok);
const last1 = await fetch(`${MOCK}/last`).then((r) => r.json());
const c1 = last1.last?.messages?.at(-1)?.content;
console.log('last user content 类型:', Array.isArray(c1) ? 'array(多模态)' : typeof c1);

console.log('--- 2) 图片 + 空文字（自动补默认指令）---');
const t2 = await post({ prompt: '', imageBase64: png });
console.log('status', t2.status, '| ok', t2.json.ok, '| title', t2.json.widget?.meta?.title);
const last2 = await fetch(`${MOCK}/last`).then((r) => r.json());
const c2 = last2.last?.messages?.at(-1)?.content;
if (Array.isArray(c2)) {
  console.log('parts:', c2.map((x) => x.type).join(' + '));
  console.log('text:', (c2[0].text || '').split('\n')[0]);
  console.log('image url 前缀:', (c2[1].image_url?.url || '').slice(0, 30));
} else {
  console.log('!! 不是多模态数组:', String(c2).slice(0, 80));
}

console.log('--- 3) 图片 + 自定义指令 ---');
const t3 = await post({ prompt: '把这道题做成可拖动的几何画板', imageBase64: png });
const last3 = await fetch(`${MOCK}/last`).then((r) => r.json());
const c3 = last3.last?.messages?.at(-1)?.content;
console.log('status', t3.status, '| text:', (c3?.[0]?.text || '').split('\n')[0]);

console.log('--- 4) 非法图片字段（回退纯文本，不 500）---');
const t4 = await post({ prompt: '浮力与排开体积', imageBase64: 'not-a-data-url' });
const last4 = await fetch(`${MOCK}/last`).then((r) => r.json());
console.log('status', t4.status, '| content 类型:', Array.isArray(last4.last?.messages?.at(-1)?.content) ? 'array' : 'text');

console.log('--- 5) 空请求（无文字无图）---');
const t5 = await post({ prompt: '' });
console.log('status', t5.status, '| code', t5.json.code);

console.log('--- 6) 体积上限（构造 11MB 图片）---');
const big = `data:image/png;base64,${'A'.repeat(11 * 1024 * 1024)}`;
const t6 = await post({ prompt: '大图测试', imageBase64: big });
console.log('status', t6.status, '| code', t6.json.code, '| message', (t6.json.message || '').slice(0, 40));
