/**
 * LiveWidget 服务端：契约校验 + 确定性自愈 + DeepSeek 调用。
 * 同一份逻辑被 Vite 中间件（本地开发）与 api/generate.js（Vercel）复用。
 *
 * 安全约定：DEEPSEEK_API_KEY 只在此文件读取，永不下发到浏览器。
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { validateWidget } from '../skill/scripts/contract.mjs';
import { dedupeById, resolveTree } from '../src/lib/graph.js';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getAsrLimiter, getLimiter } from './limits.mjs';
import { getMetrics } from './metrics.mjs';

const DEFAULTS = {
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-flash',
};

/* ────────────────────────── 环境变量 ────────────────────────── */

/** 每次请求都重新读 .env.local，改完不用重启 dev server */
export function readDotEnv(root) {
  const file = join(root, '.env.local');
  if (!existsSync(file)) return {};
  const out = {};
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([A-Za-z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    out[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}

function resolveConfig(env) {
  return {
    apiKey: env.DEEPSEEK_API_KEY || '',
    baseUrl: (env.DEEPSEEK_BASE_URL || DEFAULTS.baseUrl).replace(/\/$/, ''),
    model: env.DEEPSEEK_MODEL || DEFAULTS.model,
  };
}

/* ────────────────────── 确定性修复（不猜语义） ────────────────────── */

function deref(schema, root) {
  let s = schema;
  let guard = 0;
  while (s && s.$ref && guard < 10) {
    const path = s.$ref.replace(/^#\//, '').split('/');
    let node = root;
    for (const p of path) node = node?.[p];
    s = node;
    guard += 1;
  }
  return s;
}

/** 在 oneOf 中挑出最贴合当前数据的那个分支（按 kind 常量 + 字段重合度打分） */
function pickOneOf(input, s, root) {
  const branches = (s.oneOf || []).map((b) => deref(b, root)).filter(Boolean);
  let best = null;
  let bestScore = -1;
  for (const b of branches) {
    let score = 0;
    const kindSchema = b.properties && b.properties.kind;
    if (kindSchema && input && typeof input.kind === 'string') {
      const consts = kindSchema.const !== undefined ? [kindSchema.const] : kindSchema.enum || [];
      if (consts.includes(input.kind)) score += 100;
    }
    for (const k of Object.keys(input || {})) if (b.properties && b.properties[k]) score += 1;
    if (b.required) score += b.required.filter((r) => input && r in input).length * 2;
    if (score > bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}

const cpLen = (s) => [...String(s)].length;
const cut = (s, n) => [...String(s)].slice(0, n).join('');

/**
 * 只做「删多余 / 截超长 / 夹数值 / 裁超量」这类可证明等价目标结构的修复，
 * 绝不臆造内容（枚举错误、缺失必填项一律留给模型重试）。
 */
export function repairDoc(input, schema, root = schema, repairs = [], path = '$') {
  let s = deref(schema, root);
  if (s === undefined || s === true) return input;
  if (input === null || input === undefined) return input;

  // 联合类型：先选分支，再按分支修复
  if (s.oneOf || s.anyOf) {
    const branch = pickOneOf(input, s, root);
    if (branch) return repairDoc(input, branch, root, repairs, path);
    return input;
  }

  // 对象
  if (s.type === 'object' && typeof input === 'object' && !Array.isArray(input)) {
    const out = {};
    const props = s.properties || {};
    for (const [k, v] of Object.entries(input)) {
      if (!props[k] && s.additionalProperties === false) {
        repairs.push(`${path}.${k} 多余字段，已删除`);
        continue;
      }
      out[k] = props[k] ? repairDoc(v, props[k], root, repairs, `${path}.${k}`) : v;
    }
    return out;
  }

  // 数组
  if (Array.isArray(input)) {
    let arr = input;
    if (s.maxItems !== undefined && arr.length > s.maxItems) {
      repairs.push(`${path} 有 ${arr.length} 项，超出上限 ${s.maxItems}，已截断`);
      arr = arr.slice(0, s.maxItems);
    }
    if (s.items) arr = arr.map((v, i) => repairDoc(v, s.items, root, repairs, `${path}[${i}]`));
    return arr;
  }

  // 字符串
  if (typeof input === 'string') {
    let str = input;
    if (s.maxLength !== undefined && cpLen(str) > s.maxLength) {
      repairs.push(`${path} 长度 ${cpLen(str)} 超出 ${s.maxLength}，已截断`);
      str = cut(str, s.maxLength);
    }
    if (s.enum && !s.enum.includes(str)) {
      repairs.push(`${path} 取值 "${str}" 不在枚举内（需模型重试）`);
    }
    return str;
  }

  // 数值
  if (typeof input === 'number') {
    let n = input;
    if (s.minimum !== undefined && n < s.minimum) {
      repairs.push(`${path} ${n} 低于最小值 ${s.minimum}`);
      n = s.minimum;
    }
    if (s.maximum !== undefined && n > s.maximum) {
      repairs.push(`${path} ${n} 高于最大值 ${s.maximum}`);
      n = s.maximum;
    }
    return n;
  }

  return input;
}

/** 校验 + 修复 + 复检 */
export function validateAndRepair(widget, schema) {
  const repairs = [];
  let doc = widget;
  try {
    doc = repairDoc(widget, schema, schema, repairs);
  } catch (e) {
    repairs.push(`修复过程异常：${e.message}`);
  }
  try {
    doc = normalizeGraphs(doc, repairs);
  } catch (e) {
    repairs.push(`图结构归一异常：${e.message}`);
  }
  const check = validateWidget(schema, doc);
  return {
    ok: check.ok,
    widget: doc,
    repairs,
    errors: [...check.errors, ...check.semantic],
  };
}

/* ────────────────────────── Skill 读取 ────────────────────────── */

/**
 * 图 / 树结构确定性归一（与前端共用同一套语义）
 *  - 列表按 id 去重（同一 id 只保留首次出现）
 *  - syntax 的 linkTo 是层级唯一真源：有父节点就不再当主干
 *  - flow 的边只保留两端都存在、且非自环的
 */
function normalizeGraphs(widget, repairs) {
  if (!widget || typeof widget !== 'object' || !widget.data) return widget;
  const d = widget.data;

  for (const field of ['nodes', 'structures', 'cards', 'blocks']) {
    if (Array.isArray(d[field])) {
      const before = d[field].length;
      d[field] = dedupeById(d[field]);
      if (d[field].length !== before) {
        repairs.push(`data.${field}: 重复 id 已去重（${before} → ${d[field].length}）`);
      }
    }
  }

  if (d.kind === 'syntax' && Array.isArray(d.blocks)) {
    const { list, dropped } = resolveTree(d.blocks, { parentKey: 'linkTo', mainKey: 'main' });
    d.blocks = list;
    dropped.forEach((msg) => repairs.push(`data.blocks: ${msg}`));
  }

  if (d.kind === 'flow' && Array.isArray(d.nodes)) {
    const ids = new Set(d.nodes.map((n) => n.id));
    const before = (d.edges || []).length;
    d.edges = (d.edges || []).filter((e) => e && e.from && e.to && e.from !== e.to && ids.has(e.from) && ids.has(e.to));
    if (d.edges.length !== before) {
      repairs.push(`data.edges: 清理 ${before - d.edges.length} 条悬空/自环边`);
    }
  }

  return widget;
}

/**
 * 解析 Skill 目录：SKILL_DIR 环境变量 → 仓库内 skill/（部署用）→ 同级目录（本地开发）
 * @returns {string}
 */
export function resolveSkillDir(root, env = {}) {
  const candidates = [];
  if (env.SKILL_DIR) candidates.push(resolve(env.SKILL_DIR));
  candidates.push(join(root, 'skill'));
  for (const dir of candidates) {
    try {
      if (statSync(join(dir, 'SKILL.md')).isFile()) return dir;
    } catch {
      /* 继续试下一个 */
    }
  }
  return candidates[candidates.length - 1];
}

export function readSkill(skillDir) {
  return {
    skill: readFileSync(join(skillDir, 'SKILL.md'), 'utf8'),
    schema: JSON.parse(readFileSync(join(skillDir, 'schema.json'), 'utf8')),
  };
}

/* ────────────────────────── DeepSeek ────────────────────────── */

function buildMessages({ skill, schema, prompt, current, curriculumAnchor, feedback, imageBase64 }) {
  const system = [
    skill,
    '',
    '## 机器可读契约（必须严格满足，字段一个都不能多）',
    '```json',
    JSON.stringify(schema),
    '```',
    '',
    '只输出一个 JSON 对象，不要解释、不要 Markdown 代码块。',
  ].join('\n');

  const userLines = [`教师需求：${prompt}`];
  /* 原题图片的多问几何题：只做第 (1) 问是常见退化，这里显式纠偏 */
  if (imageBase64) {
    userLines.push(
      '',
      '【原图题目建模规则（重要）】',
      '1. 若图片中的题目包含多个小问（如 (1)(2)(3)）并配有几何/物理示意图，不要只停留在第 (1) 问的静态求解。',
      '2. 必须优先还原配图中的核心动态几何/物理关系（通常是压轴问或动点轨迹问）：例如动直线绕定点旋转、交点轨迹追踪、定直线／定值验证、参数变化下的不变量。',
      '3. 第 (1) 问的结论可以作为已知参数或初始状态展示（例如先给出已求得的坐标、长度、角度），让课堂从结论继续推进到动态过程。',
      '4. 若题目没有多问，则按题目本身的求解目标建模，不要虚构额外条件。',
    );
  }
  // 课标锚点是「软兜底」：只在输入未指明学段/学科时补齐上下文；
  // 输入自带明确跨学科特征（英文句 / 化学式 / 朝代）时以输入为准，锚点不得串台。
  if (curriculumAnchor && curriculumAnchor.grade && curriculumAnchor.subject) {
    userLines.push(
      '',
      `课标锚点（软兜底，仅在需求未指明学段/学科、或课标深浅有歧义时遵循）：${curriculumAnchor.grade} · ${curriculumAnchor.subject}`,
    );
  }
  if (current) {
    userLines.push('', '在下面这份现有教具上做微调（保持结构合法）：', JSON.stringify(current));
  }
  if (feedback) {
    userLines.push('', '上一次输出未通过契约校验，错误如下，请只输出修正后的完整 JSON：', feedback);
  }
  const userText = userLines.join('\n');
  /* 有图时最后一条 user 消息改成标准多模态格式（文字在前、图片在后） */
  const userContent = imageBase64
    ? [
        { type: 'text', text: userText },
        { type: 'image_url', image_url: { url: imageBase64 } },
      ]
    : userText;
  return [
    { role: 'system', content: system },
    { role: 'user', content: userContent },
  ];
}

async function callModel({ apiKey, baseUrl, model, messages, signal: outer }) {
  // reasoning_tokens 计入 completion_tokens：8k 对复杂图表会只出推理不出正文，
  // 先用 16k，若上游拒绝（部分模型上限 8k）自动回落到 8k。
  const send = (maxTokens, signal) =>
    fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages,
      }),
      signal: signal || AbortSignal.timeout(120000),
    });

  const t0 = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error('MODEL_TIMEOUT')), 45000);
  /* 客户端点了「取消生成」→ 立刻掐断上游，别把额度烧在一段没人要的回答上 */
  if (outer) {
    const kill = () => ac.abort(new Error('CLIENT_ABORTED'));
    if (outer.aborted) kill();
    else outer.addEventListener('abort', kill, { once: true });
  }
  let res;
  try {
    res = await send(16384, ac.signal);
    if (res.status === 400) {
      const probe = await res.clone().text();
      if (/max_tokens|too\s*large|invalid/i.test(probe)) res = await send(8192, ac.signal);
    }
  } catch (e) {
    clearTimeout(timer);
    throw Object.assign(new Error(e?.name === 'AbortError' || /MODEL_TIMEOUT/.test(String(e?.message)) ? '模型请求超时（45s 硬超时已中断）' : `请求失败：${e.message}`), {
      code: 'TIMEOUT',
      ms: Date.now() - t0,
    });
  }
  clearTimeout(timer);
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`DeepSeek ${res.status}: ${text.slice(0, 200)}`);
    err.status = res.status;
    err.body = text.slice(0, 400);
    throw err;
  }
  const data = JSON.parse(text);
  const content = data?.choices?.[0]?.message?.content ?? '';
  let cleaned = content
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  // 兜底：模型偶尔返回「好的，以下是 JSON：{...}」这类包裹，取最外层对象
  if (cleaned && !cleaned.startsWith('{')) {
    const s0 = cleaned.indexOf('{');
    const e0 = cleaned.lastIndexOf('}');
    if (s0 >= 0 && e0 > s0) cleaned = cleaned.slice(s0, e0 + 1);
  }
  return { raw: cleaned, usage: data?.usage || null, ms: Date.now() - t0, finishReason: data?.choices?.[0]?.finish_reason || null };
}

/* ────────────────────────── 主处理 ────────────────────────── */

/** 从响应体里挑出 token 用量（成功路径在顶层，失败路径在 attempts[] 里） */
function pickUsage(payload) {
  if (payload && payload.usage && typeof payload.usage === 'object') return payload.usage;
  const attempts = (payload && payload.attempts) || [];
  const sum = { prompt_tokens: 0, completion_tokens: 0 };
  for (const a of attempts) {
    if (a && a.usage) {
      sum.prompt_tokens += Number(a.usage.prompt_tokens) || 0;
      sum.completion_tokens += Number(a.usage.completion_tokens) || 0;
    }
  }
  return sum;
}

export function send(res, status, payload) {
  const ctx = res.__lwCtx;
  if (ctx && ctx.metrics) {
    ctx.metrics = false; // 一次请求只落一行
    const usage = pickUsage(payload);
    const widget = payload && payload.widget;
    try {
      getLimiter(ctx.env).addTokens(usage);
      getMetrics(ctx.env).record({
        ms: Date.now() - ctx.t0,
        subject: widget?.meta?.subject || null,
        kind: widget?.data?.kind || null,
        prompt_tokens: Number(usage.prompt_tokens) || 0,
        completion_tokens: Number(usage.completion_tokens) || 0,
        retried: ((payload && payload.attempts) || []).length > 1,
        ok: !!(payload && payload.ok),
        code: (payload && payload.code) || ((payload && payload.ok) ? 'OK' : 'ERROR'),
        status,
      });
    } catch {
      /* 埋点绝不拖垮主流程 */
    }
  }
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

/* 多模态请求会带 Base64 图片，默认放到 10MB（MAX_BODY_MB 可覆盖） */
export const MAX_BODY_BYTES = Math.max(1, Number(process.env.MAX_BODY_MB) || 10) * 1024 * 1024;

async function readBody(req) {
  if (req.body) return req.body; // Vercel 已解析
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY_BYTES) {
      chunks.length = 0;
      return { __tooLarge: true, size };
    }
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return { __parseError: true };
  }
}

/** 校验并归一 imageBase64：只收 png/jpeg/webp 的 DataURL，超限视为非法（不阻断纯文本请求） */
export function normalizeImage(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(s);
  if (!m) return null;
  // Base64 字符数 ≈ 二进制 × 4/3；上限 12M 字符（约 9MB 图片）
  if (m[2].length > 12 * 1024 * 1024) return null;
  return s;
}

/** 只接受 {grade, subject} 两个短字符串，其余字段一律丢弃（防止前端塞任意上下文进来） */
function normAnchor(v) {
  if (!v || typeof v !== 'object') return null;
  const grade = typeof v.grade === 'string' ? v.grade.trim().slice(0, 8) : '';
  const subject = typeof v.subject === 'string' ? v.subject.trim().slice(0, 8) : '';
  return grade && subject ? { grade, subject } : null;
}

/**
 * 判断输入是否天然无法变成课堂教具。
 * 只拦"私人事务 / 明显乱码"，不拦学科转化（贪吃蛇→队列、午餐→营养搭配 都要放行）。
 * @returns {string|null} 命中时返回给用户看的温和提示
 */
export function classifyOutOfScope(prompt) {
  const text = String(prompt || '').trim();
  const compact = text.replace(/\s+/g, '');

  // 1) 纯乱码：没有汉字 / 数字，且拉丁串不像一个词
  const hasCjk = /[\u4e00-\u9fa5]/.test(compact);
  const hasDigit = /\d/.test(compact);
  const vowels = (compact.match(/[aeiouAEIOU]/g) || []).length;
  const consonantRun = Math.max(0, ...(compact.match(/[bcdfghjklmnpqrstvwxzBCDFGHJKLMNPQRSTVWXZ]+/g) || []).map((s) => s.length));
  // 像一个真词：元音 ≥ 3 个，且没有 5 连辅音
  const looksLikeWord = vowels >= 3 && consonantRun < 5;
  if (!hasCjk && !hasDigit && /^[a-zA-Z]+$/.test(compact) && !looksLikeWord) {
    return '这段内容我没读懂。可以写一句具体的知识点，比如「浮力与排开体积的关系」？';
  }
  if (!hasCjk && !hasDigit && !looksLikeWord && compact.length >= 3) {
    return '这段内容我没读懂。可以写一句具体的知识点，比如「浮力与排开体积的关系」？';
  }

  // 2) 私人事务 / 非教学内容
  const privateTasks = /(辞职信|辞职报告|请假条|简历|求职信|情书|表白|道歉信|购物清单|菜谱|财务报销|周报|年终总结|合同|起诉状|剧本杀|抖音文案|小红书文案)/;
  if (privateTasks.test(compact)) {
    return '这属于个人事务，不是课堂讲解内容。想练写作的话，可以换成「书信体范文的格式与礼仪」这样的知识点。';
  }

  // 3) 与教学完全无关的对话诉求
  const chatOnly = /^(你好|你是谁|在吗|测试|test|hello|hi|随便|再来一次|继续)$/i;
  if (chatOnly.test(compact)) {
    return '我在。写一个具体的知识点，我就能把它变成可拖动的课堂教具。';
  }

  return null;
}

/** 取客户端 IP：兼容 Cloudflare / Zeabur / Railway / Nginx 反代 */
export function clientIp(req) {
  const h = req.headers || {};
  const fwd = String(h['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || h['x-real-ip'] || h['cf-connecting-ip'] || req.socket?.remoteAddress || 'unknown';
}

function safeHost(url) {
  try {
    return new URL(String(url)).host;
  } catch {
    return '(invalid)';
  }
}

let pkgVersion = null;
function readVersion(root) {
  if (pkgVersion) return pkgVersion;
  try {
    pkgVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version || '0.0.0';
  } catch {
    pkgVersion = '0.0.0';
  }
  return pkgVersion;
}

/** GET /api/health：状态 + 版本 + 模型配置（只暴露"是否配置"，绝不返回 Key） */
export function healthPayload({ env, root }) {
  const cfg = resolveConfig(env);
  const limiter = getLimiter(env);
  const metrics = getMetrics(env);
  return {
    ok: true,
    service: 'livewidget',
    version: readVersion(root),
    phase: 'phase1-freeze',
    uptime: Math.round(process.uptime()),
    node: process.version,
    env: process.env.NODE_ENV || 'development',
    model: { configured: !!cfg.apiKey, model: cfg.model, baseUrlHost: safeHost(cfg.baseUrl) },
    features: {
      /* 前端 PromptBar 只读这一处：features.asr */
      asr: asrConfig(env).enabled,
      vision: true,
      metrics: true,
      limits: true,
    },
    asr: {
      model: asrConfig(env).model,
      base: asrConfig(env).base.replace(/^https?:\/\//, ''),
      maxSeconds: MAX_SECONDS,
      maxBytes: MAX_AUDIO,
      ratePerMin: getAsrLimiter(env).config.perMin,
    },
    limits: limiter.config,
    usage: limiter.stats(),
    metrics: { jsonl: !!metrics.file, buffered: metrics.summary().total },
  };
}

/** GET /api/metrics?token=xxx：受保护的成本报表（token 未配置则该接口关闭） */
export function handleMetrics({ req, res, env }) {
  if (applyCors(req, res, env)) return undefined;
  const expect = String(env.METRICS_TOKEN || '').trim();
  let token = '';
  try {
    token = new URL(req.url || '/', 'http://localhost').searchParams.get('token') || '';
  } catch {
    token = '';
  }
  if (!token) token = String(req.headers?.['x-metrics-token'] || '');
  if (!expect) {
    return send(res, 503, { ok: false, code: 'METRICS_DISABLED', message: '未配置 METRICS_TOKEN，报表接口已关闭' });
  }
  if (token !== expect) {
    return send(res, 401, { ok: false, code: 'UNAUTHORIZED', message: 'token 不正确' });
  }
  let limit = 200;
  try {
    limit = Number(new URL(req.url || '/', 'http://localhost').searchParams.get('limit')) || 200;
  } catch {
    limit = 200;
  }
  const metrics = getMetrics(env);
  return send(res, 200, {
    ok: true,
    summary: metrics.summary(),
    limits: getLimiter(env).stats(),
    jsonl: metrics.file || null,
    rows: metrics.list(limit),
  });
}

/* ────────────────────────── CORS ────────────────────────── */

/* 默认放行：网页同域（无 Origin）、Electron / Capacitor 桌面与移动壳子 */
const DEFAULT_CORS_ORIGINS = [
  'capacitor://localhost',
  'ionic://localhost',
  'https://localhost',
  'http://localhost',
  'app://.',
  'file://',
];

export function corsConfig(env = {}) {
  const raw = String(env.CORS_ORIGINS || '').trim();
  const extra = raw ? raw.split(',').map((x) => x.trim()).filter(Boolean) : [];
  return {
    allowAll: extra.includes('*'),
    origins: new Set([...DEFAULT_CORS_ORIGINS, ...extra.filter((x) => x !== '*')]),
  };
}

/**
 * 统一写 CORS 头；返回 true 表示这是预检请求、已经处理完毕。
 * 只有命中白名单才回 Origin（不命中就不发头，浏览器自然拦截）。
 */
export function applyCors(req, res, env) {
  const origin = req.headers?.origin;
  const { allowAll, origins } = corsConfig(env);
  if (origin) {
    if (allowAll || origins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', allowAll ? '*' : origin);
      res.setHeader('Vary', 'Origin');
      if (!allowAll) res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Metrics-Token, X-Audio-Seconds, Accept',
  );
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }
  return false;
}

/* ────────────────────────── 云端语音识别（硅基流动 SenseVoice） ────────────────────────── */

const MAX_AUDIO = 10 * 1024 * 1024; // 10MB
const MAX_SECONDS = 60;
const AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mp4',
  'audio/m4a',
  'audio/mpeg',
  'audio/aac',
]);

/** ASR 配置：ASR_API_BASE（新）与 ASR_ENDPOINT（2.1 旧名）都认，不新增重复变量 */
export function asrConfig(env = {}) {
  const base = String(env.ASR_API_BASE || env.ASR_ENDPOINT || 'https://api.siliconflow.cn/v1')
    .trim()
    .replace(/\/+$/, '');
  return {
    base,
    key: String(env.ASR_API_KEY || '').trim(),
    model: String(env.ASR_MODEL || 'FunAudioLLM/SenseVoiceSmall').trim(),
    lang: String(env.ASR_LANG || 'zh-CN').trim(),
    enabled: !!String(env.ASR_API_KEY || '').trim(),
  };
}

function audioExt(mime) {
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('wav') || mime.includes('wave')) return 'wav';
  if (mime.includes('mpeg')) return 'mp3';
  return 'webm';
}

/** 清理识别结果：去掉时间戳标记、多余空白与前后标点 */
export function cleanTranscript(raw) {
  return String(raw || '')
    .replace(/<\|[^|]*\|>/g, '')
    .replace(/\[[^\]]{0,20}\]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,，.。:：;；]+/, '')
    .trim()
    .slice(0, 600);
}

/**
 * POST /api/asr：接收 MediaRecorder 上传的音频，转发给硅基流动
 *   POST {ASR_API_BASE}/audio/transcriptions  (multipart: model + file)
 * 未配置 Key 时返回 501，前端自动回退浏览器识别。
 */
export async function handleAsr({ req, res, env }) {
  if (applyCors(req, res, env)) return undefined;
  if (req.method !== 'POST') return send(res, 405, { ok: false, code: 'METHOD', message: '只接受 POST' });

  const ip = clientIp(req);
  /* ASR 用独立配额（默认 30/min），避免边说边传触发生成接口的 6/min */
  const gate = getAsrLimiter(env).check(ip);
  if (!gate.ok) {
    if (gate.retryAfter) res.setHeader('Retry-After', String(gate.retryAfter));
    const msg =
      gate.code === 'RATE_LIMIT'
        ? `语音识别请求有点密集（每分钟上限 ${getAsrLimiter(env).config.perMin} 次），等 ${gate.retryAfter || 1} 秒再试，也可以直接打字。`
        : gate.message;
    return send(res, 429, { ok: false, code: gate.code, message: msg, retryAfter: gate.retryAfter || null });
  }

  const cfg = asrConfig(env);
  if (!cfg.enabled) {
    return send(res, 501, {
      ok: false,
      code: 'ASR_UNAVAILABLE',
      message: '云端语音识别尚未开通，可以直接打字输入，或在浏览器里用语音识别。',
    });
  }

  const seconds = Number(req.headers?.['x-audio-seconds'] || 0);
  if (Number.isFinite(seconds) && seconds > MAX_SECONDS) {
    return send(res, 413, { ok: false, code: 'TOO_LONG', message: `录音超过 ${MAX_SECONDS} 秒，请分段说或缩短内容` });
  }

  const chunks = [];
  let size = 0;
  try {
    for await (const c of req) {
      size += c.length;
      if (size > MAX_AUDIO) {
        return send(res, 413, { ok: false, code: 'TOO_LARGE', message: '录音超过 10MB，请缩短说话时长' });
      }
      chunks.push(c);
    }
  } catch {
    return send(res, 400, { ok: false, code: 'READ_FAILED', message: '录音上传中断，请重试' });
  }
  const audio = Buffer.concat(chunks);
  if (!audio.length) return send(res, 400, { ok: false, code: 'EMPTY_AUDIO', message: '没有收到音频数据，请重新录音' });

  const mime = String(req.headers['content-type'] || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (!AUDIO_TYPES.has(mime)) {
    return send(res, 415, { ok: false, code: 'UNSUPPORTED_AUDIO', message: `不支持的音频格式：${mime}` });
  }

  const form = new FormData();
  form.append('model', cfg.model);
  form.append('file', new Blob([audio], { type: mime }), `audio.${audioExt(mime)}`);

  try {
    const upstream = await fetch(`${cfg.base}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.key}` },
      body: form,
      signal: AbortSignal.timeout(45000),
    });
    const text = await upstream.text();
    if (!upstream.ok) {
      return send(res, 502, {
        ok: false,
        code: upstream.status === 401 ? 'ASR_BAD_KEY' : 'ASR_UPSTREAM',
        message:
          upstream.status === 401
            ? '语音服务拒绝了这枚 Key，请检查 ASR_API_KEY'
            : `语音服务返回 ${upstream.status}，稍后再试或直接打字输入`,
        detail: text.slice(0, 200),
      });
    }
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
    const raw =
      payload?.text ??
      payload?.result ??
      payload?.data?.text ??
      (typeof payload === 'string' ? payload : '') ??
      text;
    const clean = cleanTranscript(raw);
    if (!clean) {
      return send(res, 200, { ok: true, text: '', empty: true, message: '没有识别到语音内容' });
    }
    return send(res, 200, { ok: true, text: clean, model: cfg.model, seconds: Number.isFinite(seconds) ? seconds : null });
  } catch (e) {
    return send(res, 502, { ok: false, code: 'ASR_UPSTREAM', message: `语音服务不可达：${e.message}` });
  }
}

export async function handleGenerate({ req, res, env, root }) {
  if (applyCors(req, res, env)) return undefined;
  if (req.method !== 'POST') return send(res, 405, { ok: false, code: 'METHOD', message: '只接受 POST' });

  const cfg = resolveConfig(env);
  const envPath = join(root, '.env.local');

  /* 防刷：按 IP 的分钟/小时窗口 + 全站日额度熔断（阈值见环境变量） */
  const ip = clientIp(req);
  const gate = getLimiter(env).check(ip);
  if (!gate.ok) {
    if (gate.retryAfter) res.setHeader('Retry-After', String(gate.retryAfter));
    return send(res, 429, { ok: false, code: gate.code, message: gate.message, retryAfter: gate.retryAfter || null });
  }
  res.__lwCtx = { t0: Date.now(), ip, env, metrics: true };

  const body = await readBody(req);
  if (body.__tooLarge) {
    return send(res, 413, {
      ok: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: `图片太大了（请求体超过 ${Math.round(MAX_BODY_BYTES / 1024 / 1024)}MB），请换一张小一点的截图`,
    });
  }
  if (body.__parseError) return send(res, 400, { ok: false, code: 'BAD_JSON', message: '请求体不是合法 JSON' });

  const imageBase64 = normalizeImage(body.imageBase64);
  const typed = String(body.prompt || '').trim();
  // 只传图不写字：服务端补默认指令（前端也有同一句，保证 API 直连同样可用）
  const prompt = typed || (imageBase64 ? '请识别图片中的题目，并生成适合大屏课堂讲解的交互式教学教具' : '');
  if (!prompt) return send(res, 400, { ok: false, code: 'EMPTY_PROMPT', message: '请先写一句教学需求，或上传一张题目图片' });

  /* 边界引导：明显不属于"可以被老师搬进教室讲解"的输入，直接温和拒绝，
     不做无谓的模型重试（重试只会把错误拖成 30 秒后的一句生硬提示） */
  // 带图时不套用文本越界规则：图片内容本身就是要教化的题目
  const boundary = imageBase64 ? null : classifyOutOfScope(prompt);
  if (boundary) {
    return send(res, 422, {
      ok: false,
      code: 'OUT_OF_SCOPE',
      message: boundary,
    });
  }

  /* 带图时允许用一个视觉模型（环境变量 DEEPSEEK_VISION_MODEL），不影响纯文本链路 */
  const modelForRequest = imageBase64 ? String(env.DEEPSEEK_VISION_MODEL || cfg.model) : cfg.model;
  cfg.model = modelForRequest;

  if (!cfg.apiKey) {
    return send(res, 400, {
      ok: false,
      code: 'NO_KEY',
      message: `未配置 DeepSeek API Key。请在 ${envPath} 填写 DEEPSEEK_API_KEY=sk-... 后重试（保存即生效，无需重启）。`,
      envPath,
      envKeys: ['DEEPSEEK_API_KEY', 'DEEPSEEK_BASE_URL（可选）', 'DEEPSEEK_MODEL（可选）'],
    });
  }

  let skill;
  let schema;
  try {
    ({ skill, schema } = readSkill(resolveSkillDir(root, env)));
  } catch (e) {
    return send(res, 500, { ok: false, code: 'SKILL_MISSING', message: `读取 Skill 失败：${e.message}` });
  }

  // 服务端预编译：把跑不起来的脚本挡在模型侧，决不交给前端
  const precompileScripts = (w) => {
    if (!w || !w.data || w.data.kind !== 'programmable') return [];
    const errs = [];
    for (const [field, argNames] of [['drawScript', ['ctx', 'api']], ['telemetryScript', ['params']]]) {
      const src = w.data[field];
      if (!src) continue;
      try {
        // eslint-disable-next-line no-new-func
        new Function(...argNames, '"use strict";\n' + src);
      } catch (e) {
        errs.push({ path: `data.${field}`, message: `语法错误：${e.message}` });
      }
    }
    return errs;
  };

  getLimiter(env).consumeDaily();

  /* 浏览器 AbortController 断开 → 同步中止上游模型请求 */
  const clientAbort = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) clientAbort.abort(new Error('CLIENT_ABORTED'));
  };
  req.once('close', onClose);

  const attempts = [];
  let feedback = '';
  const chain0 = Date.now();

  for (let i = 0; i < 2; i += 1) {
    if (Date.now() - chain0 > 80000) {
      attempts.push({ attempt: i + 1, ok: false, reason: 'CHAIN_TIMEOUT', hint: '整条链路超过 80s，已中止' });
      return send(res, 504, { ok: false, code: 'TIMEOUT', message: '生成超时（链路 80s 上限），请简化需求后重试', attempts });
    }
    if (clientAbort.signal.aborted) {
      return send(res, 499, { ok: false, code: 'CLIENT_ABORTED', message: '已取消生成' });
    }
    try {
      const { raw, usage, ms, finishReason } = await callModel({
        ...cfg,
        signal: clientAbort.signal,
        messages: buildMessages({
          skill,
          schema,
          prompt,
          current: body.current,
          curriculumAnchor: normAnchor(body.curriculumAnchor),
          feedback,
          imageBase64,
        }),
      });

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        const empty = !raw || raw.trim().length < 2;
        feedback = empty
          ? '上一次返回的是空内容（推理耗尽输出额度）。请直接输出完整 JSON，不要在正文里做长篇推理，也不要输出任何解释性文字。'
          : `输出不是合法 JSON：${raw.slice(0, 200)}`;
        attempts.push({
          attempt: i + 1,
          ms,
          finishReason,
          usage,
          ok: false,
          reason: empty ? 'EMPTY_OUTPUT' : 'BAD_JSON',
          sample: raw.slice(0, 200) || '(empty)',
          hint: empty ? 'reasoning 占满 max_tokens，正文为空；已提高上限并重试' : 'JSON 结构不合法',
        });
        continue;
      }

      const result = validateAndRepair(parsed, schema);
      if (result.ok) {
        const pre = precompileScripts(result.widget);
        if (pre.length) {
          attempts.push({ attempt: i + 1, ok: false, reason: 'PRECOMPILE', errors: pre, usage });
          feedback = pre.map((e) => `- ${e.path}: ${e.message}`).join('\n');
          continue;
        }
      }
      attempts.push({
        attempt: i + 1,
        ms,
        finishReason,
        usage,
        ok: result.ok,
        repairs: result.repairs,
        errors: result.ok ? [] : result.errors.slice(0, 8),
      });

      if (result.ok) {
        // 原文保真：直接取用户本次输入，剥掉口语前缀后挂到 questionMeta.rawText
        const qm = result.widget && result.widget.questionMeta;
        if (qm && typeof qm === 'object') {
          const pre = (qm.stripPrefix || '').trim();
          let raw = prompt;
          if (pre && raw.startsWith(pre)) raw = raw.slice(pre.length).trim();
          qm.rawText = raw.replace(/^[:：\s]+/, '');
        }
        return send(res, 200, {
          ok: true,
          widget: result.widget,
          repairs: result.repairs,
          attempts,
          model: cfg.model,
          usage,
        });
      }
      feedback = result.errors
        .slice(0, 8)
        .map((e) => `- ${e.path}: ${e.message}`)
        .join('\n');
    } catch (e) {
      if (clientAbort.signal.aborted) {
        attempts.push({ attempt: i + 1, ok: false, reason: 'CLIENT_ABORTED' });
        // eslint-disable-next-line no-console
        console.warn('[livewidget] client aborted, upstream request cancelled');
        return send(res, 499, { ok: false, code: 'CLIENT_ABORTED', message: '已取消生成' });
      }
      attempts.push({ attempt: i + 1, ok: false, reason: 'UPSTREAM', message: e.message });
      return send(res, 502, {
        ok: false,
        code: e.status === 401 ? 'BAD_KEY' : 'UPSTREAM',
        message:
          e.status === 401
            ? 'DeepSeek 拒绝了这枚 API Key（401），请检查 .env.local 里的 DEEPSEEK_API_KEY。'
            : `调用 DeepSeek 失败：${e.message}`,
        attempts,
        envPath,
      });
    }
  }

  return send(res, 422, {
    ok: false,
    code: 'CONTRACT_FAIL',
    message: '这个想法暂时超出了当前画布的呈现范围，换个更具体的知识点或拆小一点试试。',
    errors: attempts[attempts.length - 1]?.errors || [],
    attempts,
  });
}


/* ────────────────────────── 直接执行 = 生产服务 ────────────────────────── */

const entry = process.argv[1];
if (entry && pathToFileURL(entry).href === import.meta.url) {
  import('./main.mjs')
    .then(({ startProductionServer }) => startProductionServer({ root: resolve(fileURLToPath(new URL('.', import.meta.url)), '..') }))
    .catch((e) => {
      // eslint-disable-next-line no-console
      console.error('[livewidget] 启动失败:', e);
      process.exit(1);
    });
}
