#!/usr/bin/env node
/** 本地假 ASR 上游：模拟硅基流动 /audio/transcriptions，返回带标记的文本用于验证清洗 */
import { createServer } from 'node:http';

const PORT = Number(process.env.MOCK_ASR_PORT) || 8792;

const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const size = Buffer.concat(chunks).length;
  // eslint-disable-next-line no-console
  console.log(`[mock-asr] ${req.method} ${req.url} bytes=${size} auth=${req.headers.authorization ? 'yes' : 'no'} ct=${req.headers['content-type']}`);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ text: '<|zh|><|NEUTRAL|><|Speech|> 讲讲浮力与排开体积的关系。 ' }));
});

server.listen(PORT, '127.0.0.1', () => {
  // eslint-disable-next-line no-console
  console.log(`[mock-asr] on http://127.0.0.1:${PORT}`);
});
