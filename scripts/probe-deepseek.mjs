/**
 * DeepSeek 连通性探针（只读，不落盘任何密钥）
 *   DEEPSEEK_API_KEY=... node scripts/probe-deepseek.mjs
 * 输出永远不含明文 Key。
 */
const key = process.env.DEEPSEEK_API_KEY || '';
const base = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/$/, '');

const mask = (k) => (k ? `sk-****（长度 ${k.length}）` : '未提供');
console.log('key:', mask(key), '| base:', base);

if (!key) {
  console.log('缺少 DEEPSEEK_API_KEY，退出');
  process.exit(1);
}

const auth = { Authorization: `Bearer ${key}` };

/* 1. 模型清单 */
const t0 = Date.now();
const res = await fetch(`${base}/models`, { headers: auth, signal: AbortSignal.timeout(20000) });
const ms = Date.now() - t0;
console.log(`GET /models → ${res.status} (${ms}ms)`);
if (!res.ok) {
  console.log('body:', (await res.text()).slice(0, 200));
  process.exit(1);
}
const data = await res.json();
const ids = (data.data || []).map((m) => m.id);
console.log('可用模型:', ids.join(', ') || '(empty)');

/* 2. 最小 chat 调用（json_object 模式） */
const candidate = process.env.DEEPSEEK_MODEL || ids[0];
const t1 = Date.now();
const cres = await fetch(`${base}/chat/completions`, {
  method: 'POST',
  headers: { ...auth, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    model: candidate,
    max_tokens: 64,
    temperature: 0,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: '只输出 JSON。' },
      { role: 'user', content: '输出 {"ok":true,"model":"<你的模型名>"} ，不要别的字段。' },
    ],
  }),
  signal: AbortSignal.timeout(60000),
});
const cms = Date.now() - t1;
console.log(`POST /chat/completions (model=${candidate}) → ${cres.status} (${cms}ms)`);
const body = await cres.text();
if (!cres.ok) {
  console.log('body:', body.slice(0, 300));
  process.exit(1);
}
const payload = JSON.parse(body);
const content = payload?.choices?.[0]?.message?.content || '';
console.log('返回内容:', content.slice(0, 160));
console.log('usage:', JSON.stringify(payload.usage || {}));
