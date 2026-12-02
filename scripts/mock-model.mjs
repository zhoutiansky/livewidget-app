#!/usr/bin/env node
/**
 * 本地假上游：模拟 OpenAI 兼容的 /chat/completions，返回一个**真实合规**的教具 JSON。
 * 支持 MOCK_DELAY_MS（模拟慢模型）与 GET /stats（统计被客户端中断的请求），
 * 用来验证「取消生成」是否真的掐断了上游请求。仅测试用。
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const PORT = Number(process.env.MOCK_PORT) || 8790;
const DELAY = Number(process.env.MOCK_DELAY_MS) || 0;
const widget = JSON.parse(readFileSync(new URL('../skill/fixtures/sushi-timeline.json', import.meta.url), 'utf8'));

const stats = { total: 0, completed: 0, aborted: 0 };

const server = createServer(async (req, res) => {
  if (req.url === '/stats') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify(stats));
  }

  const chunks = [];
  for await (const c of req) chunks.push(c);
  stats.total += 1;
  req.on('aborted', () => {
    stats.aborted += 1;
  });
  res.on('close', () => {
    if (!res.writableEnded) stats.aborted += 1;
  });

  if (DELAY) await new Promise((r) => setTimeout(r, DELAY));

  if (res.writableEnded || req.destroyed) return undefined;

  const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  const hasResponseFormat = !!body.response_format;
  const payload = {
    id: 'mock-1',
    object: 'chat.completion',
    model: body.model || 'mock',
    choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(widget) }, finish_reason: 'stop' }],
    usage: hasResponseFormat
      ? { prompt_tokens: 1832, completion_tokens: 967, total_tokens: 2799 }
      : { prompt_tokens: 900, completion_tokens: 400, total_tokens: 1300 },
  };
  stats.completed += 1;
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
  // eslint-disable-next-line no-console
  console.log(`[mock] ${req.method} ${req.url} → 200`);
  return undefined;
});

server.listen(PORT, '127.0.0.1', () => {
  // eslint-disable-next-line no-console
  console.log(`[mock] fake model on http://127.0.0.1:${PORT} delay=${DELAY}ms`);
});
