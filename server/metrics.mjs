/**
 * 生成耗时 / token 成本埋点
 *
 * 每次生成或微调结束时落一行结构化记录：

 *   { ts, ip?（可选脱敏）, subject, kind, ms, prompt_tokens, completion_tokens,
 *     retried, ok, code }
 *
 * 存储策略：
 *  - 内存环形缓冲（默认 500 行）供 /api/metrics 直接读取；
 *  - 若配置 METRICS_FILE，则同时追加 JSONL，方便导出真实成本报表。
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const num = (v, d) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : d;
};

export function createMetrics(env = process.env) {
  const cap = num(env.METRICS_BUFFER, 500);
  const file = env.METRICS_FILE || '';
  const rows = [];
  let fileReady = false;

  const push = (row) => {
    rows.push(row);
    if (rows.length > cap) rows.shift();
    if (!file) return;
    try {
      if (!fileReady) {
        mkdirSync(dirname(file), { recursive: true });
        fileReady = true;
      }
      appendFileSync(file, JSON.stringify(row) + '\n', 'utf8');
    } catch {
      fileReady = false; // 写不进去就只保留内存，绝不影响主流程
    }
  };

  return {
    file,
    record(row) {
      push({
        ts: new Date().toISOString(),
        ...row,
      });
    },

    list(limit = 200) {
      return rows.slice(-Math.max(1, Math.min(limit, cap)));
    },

    summary() {
      const bySubject = {};
      const byKind = {};
      let prompt = 0;
      let completion = 0;
      let ms = 0;
      let ok = 0;
      let retried = 0;
      for (const r of rows) {
        prompt += Number(r.prompt_tokens) || 0;
        completion += Number(r.completion_tokens) || 0;
        ms += Number(r.ms) || 0;
        if (r.ok) ok += 1;
        if (r.retried) retried += 1;
        const s = r.subject || '未标注';
        bySubject[s] = bySubject[s] || { n: 0, tokens: 0 };
        bySubject[s].n += 1;
        bySubject[s].tokens += (Number(r.prompt_tokens) || 0) + (Number(r.completion_tokens) || 0);
        const k = r.kind || 'unknown';
        byKind[k] = byKind[k] || { n: 0, tokens: 0 };
        byKind[k].n += 1;
        byKind[k].tokens += (Number(r.prompt_tokens) || 0) + (Number(r.completion_tokens) || 0);
      }
      return {
        total: rows.length,
        ok,
        failed: rows.length - ok,
        retried,
        successRate: rows.length ? +(ok / rows.length).toFixed(3) : null,
        avgMs: rows.length ? Math.round(ms / rows.length) : 0,
        tokens: { prompt, completion, total: prompt + completion },
        bySubject,
        byKind,
      };
    },
  };
}

let singleton = null;
export function getMetrics(env) {
  if (!singleton) singleton = createMetrics(env);
  return singleton;
}
