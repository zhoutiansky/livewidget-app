/**
 * LiveWidget 教学契约校验器（零依赖）
 *  - 结构校验：JSON Schema 子集（$ref / type / required / properties /
 *    additionalProperties / items / min-maxItems / enum / const / 长度 /
 *    数值边界 / pattern / oneOf / anyOf / allOf）
 *  - 语义防呆：模板↔data.kind 一致性、控件总数 ≤3、读数键白名单、
 *    id 唯一性、年份单调、默认值落在区间内
 * 同一份代码同时被 Skill 的 CLI 与沙盒运行时使用，保证“生成即校验”。
 */

const ALLOWED_READOUTS = {
  refraction: ['theta1', 'theta2', 'n1', 'n2', 'critical'],
  unitCircle: ['sin', 'cos', 'tan', 'rad', 'deg'],
};

const TEMPLATE_KIND = {
  TimelineMapStage: ['timeline'],
  InteractiveCanvasStage: ['refraction', 'unitCircle', 'programmable'],
  AnatomyBlockStage: ['anatomy', 'syntax', 'flow'],
};

const len = (s) => [...String(s)].length;

function typeOf(v) {
  if (Array.isArray(v)) return 'array';
  if (v === null) return 'null';
  if (Number.isInteger(v)) return 'integer';
  return typeof v;
}

function typeMatches(value, type) {
  const t = typeOf(value);
  if (type === 'number') return t === 'number' || t === 'integer';
  return t === type;
}

function resolveRef(root, ref) {
  if (!ref.startsWith('#/')) return null;
  return ref
    .slice(2)
    .split('/')
    .reduce((acc, key) => (acc == null ? acc : acc[key.replace(/~1/g, '/').replace(/~0/g, '~')]), root);
}

function validateNode(schema, value, root, path, errors) {
  if (schema === true || schema === undefined) return;
  if (schema.$ref) {
    const target = resolveRef(root, schema.$ref);
    if (!target) {
      errors.push({ path, message: `无法解析 $ref: ${schema.$ref}` });
      return;
    }
    validateNode(target, value, root, path, errors);
    return;
  }
  if (schema.allOf) schema.allOf.forEach((s) => validateNode(s, value, root, path, errors));
  if (schema.anyOf) {
    const ok = schema.anyOf.some((s) => {
      const e = [];
      validateNode(s, value, root, path, e);
      return e.length === 0;
    });
    if (!ok) errors.push({ path, message: '不满足 anyOf 中任一分支' });
  }
  if (schema.oneOf) {
    const results = schema.oneOf.map((s) => {
      const e = [];
      validateNode(s, value, root, path, e);
      return e;
    });
    const hits = results.filter((e) => e.length === 0).length;
    if (hits !== 1) {
      const closest = results.reduce((a, b) => (a.length <= b.length ? a : b));
      errors.push({
        path,
        message: `oneOf 需恰好匹配 1 个分支，实际匹配 ${hits} 个；最接近的分支报错：${
          closest[0] ? `${closest[0].path} ${closest[0].message}` : '无'
        }`,
      });
      return;
    }
  }

  if (schema.const !== undefined && value !== schema.const) {
    errors.push({ path, message: `应为常量 ${JSON.stringify(schema.const)}，实际 ${JSON.stringify(value)}` });
    return;
  }
  if (schema.enum && !schema.enum.some((v) => v === value)) {
    errors.push({ path, message: `不在枚举内：${JSON.stringify(value)}` });
    return;
  }

  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => typeMatches(value, t))) {
      errors.push({ path, message: `类型应为 ${types.join('|')}，实际 ${typeOf(value)}` });
      return;
    }
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && len(value) < schema.minLength) {
      errors.push({ path, message: `长度 ${len(value)} < ${schema.minLength}` });
    }
    if (schema.maxLength !== undefined && len(value) > schema.maxLength) {
      errors.push({ path, message: `长度 ${len(value)} > ${schema.maxLength}（"${value.slice(0, 18)}…"）` });
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push({ path, message: `不匹配 ${schema.pattern}` });
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push({ path, message: `${value} < 最小 ${schema.minimum}` });
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push({ path, message: `${value} > 最大 ${schema.maximum}` });
    }
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) {
      errors.push({ path, message: `${value} 需 > ${schema.exclusiveMinimum}` });
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push({ path, message: `元素 ${value.length} 个 < 最少 ${schema.minItems}` });
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push({ path, message: `元素 ${value.length} 个 > 最多 ${schema.maxItems}` });
    }
    if (schema.items) {
      value.forEach((item, i) => validateNode(schema.items, item, root, `${path}[${i}]`, errors));
    }
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    (schema.required || []).forEach((key) => {
      if (!(key in value)) errors.push({ path: `${path}.${key}`, message: '缺少必填字段' });
    });
    const props = schema.properties || {};
    Object.keys(value).forEach((key) => {
      if (props[key]) {
        validateNode(props[key], value[key], root, `${path}.${key}`, errors);
      } else if (schema.additionalProperties === false) {
        errors.push({ path: `${path}.${key}`, message: '多余字段（渲染器会丢弃，白花 Token）' });
      } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        validateNode(schema.additionalProperties, value[key], root, `${path}.${key}`, errors);
      }
    });
  }
}

/** 语义防呆：Schema 无法表达的跨字段规则 */
export function semanticCheck(doc) {
  const errors = [];
  const add = (path, message) => errors.push({ path, message });

  const allowedKinds = TEMPLATE_KIND[doc?.template];
  if (allowedKinds && !allowedKinds.includes(doc?.data?.kind)) {
    add('data.kind', `模板 ${doc.template} 只接受 kind ∈ {${allowedKinds.join(', ')}}，实际 "${doc?.data?.kind}"`);
  }

  const data = doc?.data || {};

  if (doc?.template === 'AnatomyBlockStage' && data.kind === 'syntax') {
    const ids = new Set((data.blocks || []).map((b) => b.id));
    (data.blocks || []).forEach((b, i) => {
      if (b.linkTo && !ids.has(b.linkTo)) add(`data.blocks[${i}].linkTo`, `指向不存在的块 "${b.linkTo}"`);
    });
    if (!(data.blocks || []).some((b) => b.main)) add('data.blocks', '至少要有 1 个主干块（main=true）');
  }

  if (doc?.template === 'AnatomyBlockStage' && data.kind === 'flow') {
    const ids = new Set((data.nodes || []).map((nd) => nd.id));
    (data.edges || []).forEach((e, i) => {
      if (!ids.has(e.from)) add(`data.edges[${i}].from`, `不存在的节点 "${e.from}"`);
      if (!ids.has(e.to)) add(`data.edges[${i}].to`, `不存在的节点 "${e.to}"`);
    });
  }

  if (doc?.template === 'InteractiveCanvasStage') {
    if (data.kind === 'programmable') {
      if (!data.drawScript) add('data.drawScript', 'programmable 模式必须提供 drawScript');
      if (!data.telemetryScript) add('data.telemetryScript', 'programmable 模式必须提供 telemetryScript');
      if (!(data.controls || []).length) add('data.controls', 'programmable 模式至少需要 1 个可调控件');
      // 脚本安全：只拦截「裸全局引用」。
      // - 必须完整单词边界，且前面不能是 '.'（属性名）或标识符字符（newPrice / priceVal / windowX 均放行）
      // - 后面不能是 ':'（对象字面量的键名）
      const DANGEROUS = ['window', 'document', 'globalThis', 'self', 'localStorage', 'sessionStorage',
        'indexedDB', 'XMLHttpRequest', 'WebSocket', 'importScripts', 'require', 'eval', 'Function',
        'constructor', '__proto__', 'prototype', 'process', 'navigator', 'location', 'Worker',
        'postMessage', 'alert', 'confirm', 'prompt', 'fetch'];
      const findBanned = (src) => {
        if (!src) return null;
        for (const tok of DANGEROUS) {
          const re = new RegExp('(^|[^\\w$.])' + tok + '\\s*([^:\\w$]|$)', 'm');
          const m = re.exec(src);
          if (m) {
            const at = m.index + m[1].length;
            return { token: tok, snippet: src.slice(Math.max(0, at - 24), at + 32).replace(/\n/g, ' ') };
          }
        }
        return null;
      };
      const badDraw = findBanned(data.drawScript);
      const badTele = findBanned(data.telemetryScript);
      if (badDraw) add('data.drawScript', `含受限标识符 \`${badDraw.token}\`（裸全局引用）：…${badDraw.snippet}…`);
      if (badTele) add('data.telemetryScript', `含受限标识符 \`${badTele.token}\`（裸全局引用）：…${badTele.snippet}…`);
      if (data.drawScript && !/\bapi\b/.test(data.drawScript)) add('data.drawScript', '未使用宿主注入的 api（必须通过 api.draw/theme 作画）');
      if (data.drawScript && /ctx\.(fillText|strokeText)\s*\(/.test(data.drawScript)) {
        add('data.drawScript', '禁止直接调用 ctx.fillText/strokeText，请改用 api.draw.label / api.draw.pill（内建防重叠与对比度保护）');
      }
      if (data.drawScript && /(['"\`])(#000|#000000|black)\1/i.test(data.drawScript)) {
        add('data.drawScript', '禁止硬编码纯黑，请使用 api.theme.ink / api.theme.accent');
      }
      const keys = new Set((data.controls || []).map((c) => c.key || c.id));
      if (keys.size !== (data.controls || []).length) add('data.controls', '控件的 key/id 必须唯一');
    }

    const total = (data.controls?.length || 0) + (data.modes?.length || 0);
    if (total > 3) add('data', `底部控件总数 ${total} > 3（滑块+模式胶囊合计）`);
    (data.controls || []).forEach((c, i) => {
      if (typeof c.default === 'number' && (c.default < c.min || c.default > c.max)) {
        add(`data.controls[${i}].default`, `默认值 ${c.default} 不在 [${c.min}, ${c.max}] 内`);
      }
    });
    const white = ALLOWED_READOUTS[data.kind] || [];
    (data.readouts || []).forEach((r, i) => {
      if (white.length && !white.includes(r.id)) {
        add(`data.readouts[${i}].id`, `读数键 "${r.id}" 不存在于 ${data.kind} 的可用表 {${white.join(', ')}}`);
      }
    });
  }

  if (doc?.template === 'TimelineMapStage') {
    const nodes = data.nodes || [];
    const ids = new Set();
    let prevYear = -Infinity;
    nodes.forEach((n, i) => {
      if (ids.has(n.id)) add(`data.nodes[${i}].id`, `节点 id "${n.id}" 重复`);
      ids.add(n.id);
      // 公元前写作「前221」，排序时按负数处理，跨公元前后也能保持单调
      const raw = String(n.year);
      const year = raw.startsWith('前') ? -Number(raw.slice(1)) : Number(raw);
      if (Number.isFinite(year) && year < prevYear) {
        add(`data.nodes[${i}].year`, `年份 ${raw} 早于上一节点，时间轴必须单调`);
      }
      if (Number.isFinite(year)) prevYear = year;
    });
  }

  if (doc?.template === 'AnatomyBlockStage' && data.kind === 'anatomy') {
    const variantIds = new Set((data.variants || []).map((v) => v.id));
    const seen = new Set();
    (data.structures || []).forEach((s, i) => {
      if (seen.has(s.id)) add(`data.structures[${i}].id`, `结构 id "${s.id}" 重复`);
      seen.add(s.id);
      (s.present || []).forEach((p) => {
        if (!variantIds.has(p)) add(`data.structures[${i}].present`, `"${p}" 不在 variants 内`);
      });
    });
    if (variantIds.size > 1 && (data.structures || []).length < 4) {
      add('data.structures', '对比模式至少需要 4 个结构');
    }
  }

  return errors;
}

export function validateWidget(schema, doc) {
  const errors = [];
  validateNode(schema, doc, schema, '$', errors);
  const semantic = semanticCheck(doc);
  return { ok: errors.length === 0 && semantic.length === 0, errors, semantic };
}

export { ALLOWED_READOUTS, TEMPLATE_KIND };
