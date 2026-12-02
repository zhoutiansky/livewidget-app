#!/usr/bin/env node
/**
 * 本地假上游：模拟 OpenAI 兼容的 /chat/completions，返回一个**真实合规**的教具 JSON。
 * 用途：在没有真实 Key 的机器上验证生产链路（限流 → 调用 → 契约校验 → 响应 → 埋点）。
 * 仅测试用，不参与运行时。
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const PORT = Number(process.env.MOCK_PORT) || 8790;
const widget = JSON.parse(readFileSync(new URL('../skill/fixtures/sushi-timeline.json', import.meta.url), 'utf8'));

const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  const hasResponseFormat = !!body.response_format;
  const payload = {
    id: 'mock-1',
    object: 'chat.completion',
    model: body.model || 'mock',
    choices: [
      {
        index: 0,
        message: { role: 'assistant', content: JSON.stringify(widget) },
        finish_reason: 'stop',
      },
    ],
    usage: hasResponseFormat
      ? { prompt_tokens: 1832, completion_tokens: 967, total_tokens: 2799 }
      : { prompt_tokens: 900, completion_tokens: 400, total_tokens: 1300 },
  };
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
  // eslint-disable-next-line no-console
  console.log(`[mock] ${req.method} ${req.url} → 200`);
});

server.listen(PORT, '127.0.0.1', () => {
  // eslint-disable-next-line no-console
  console.log(`[mock] fake model on http://127.0.0.1:${PORT}`);
});
