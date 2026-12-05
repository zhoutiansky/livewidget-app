import React from 'react';
import { createPortal } from 'react-dom';
import schema from '../../skill/schema.json';
import { validateWidget } from '../../skill/scripts/contract.mjs';
import { generateWidget, offlineRoute } from '../lib/deepseek.js';

/**
 * 底部抽屉：JSON 调试 / 实时生成。
 * 生成走服务端 /api/generate（Key 不出服务端），返回前已通过
 * 「Schema 校验 → 确定性修复 → 必要时模型自纠 1 次」三道关。
 */
export default function Sheet({ kind, model, onClose, onApply, setToast, onLoadPreset }) {
  const [text, setText] = React.useState(() => JSON.stringify(model, null, 2));
  const [errors, setErrors] = React.useState([]);
  const [prompt, setPrompt] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState(null);
  const [keepBase, setKeepBase] = React.useState(true);
  const [elapsed, setElapsed] = React.useState(0);
  const abortRef = React.useRef(null);

  // 学科切换或全新建题意图 → 自动脱离旧教具基准，避免旧结构干扰
  React.useEffect(() => {
    if (!model || !prompt.trim()) return;
    const SUBJECTS = ['语文', '数学', '英语', '物理', '化学', '生物', '政治', '历史', '地理', '信息', '科学', '逻辑'];
    const hit = SUBJECTS.find((x) => prompt.includes(x));
    const EDIT = /(改一下|改成|调大|调小|加一个|去掉|换成|替换|微调|再.{0,3}一点|补一个)/;
    const NEW = /(演示|讲解|讲一下|生成|新建|重新|制作|做一个|设计|直观讲)/;
    if (hit && hit !== model.meta.subject) setKeepBase(false);
    else if (NEW.test(prompt) && !EDIT.test(prompt)) setKeepBase(false);
    else if (EDIT.test(prompt)) setKeepBase(true);
  }, [prompt, model]);

  React.useEffect(() => setText(JSON.stringify(model, null, 2)), [model]);

  const check = () => {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      setErrors([{ path: 'JSON', message: `解析失败：${e.message}` }]);
      return null;
    }
    const res = validateWidget(schema, parsed);
    setErrors([...res.errors, ...res.semantic]);
    return res.ok ? parsed : null;
  };

  const run = async () => {
    if (!prompt.trim()) {
      setToast({ kind: 'error', text: '先写一句教学需求' });
      return;
    }
    setBusy(true);
    setFailure(null);
    setElapsed(0);
    const ac = new AbortController();
    abortRef.current = ac;
    const iv = setInterval(() => setElapsed((v) => v + 1), 1000);
    try {
      const res = await generateWidget({ prompt, current: keepBase ? model : null, signal: ac.signal });
      const repaired = (res.repairs || []).length;
      onApply(res.widget, repaired ? `已生成并自动修复 ${repaired} 处格式问题` : '已由 DeepSeek 实时生成并通过契约校验');
    } catch (e) {
      if (e.name === 'AbortError') setToast({ kind: 'error', text: '已取消本次生成' });
      else setFailure(e);
    } finally {
      clearInterval(iv);
      abortRef.current = null;
      setBusy(false);
    }
  };

  const useOffline = () => {
    const route = offlineRoute(prompt);
    if (!route) {
      setToast({ kind: 'error', text: '本地路由没有匹配到模板，换一种说法试试' });
      return;
    }
    onLoadPreset(route);
    setToast({ kind: 'ok', text: '已切到离线预设（未调用模型）' });
  };

  const errStyle = { background: 'var(--warn-weak)', border: '1px solid var(--warn-line)', color: 'var(--warn)' };

  const sheetUi = (
    <>
      <div className="fixed inset-0 z-[9998]" style={{ background: 'rgba(15,23,42,0.28)' }} onClick={onClose} />
      {/* 居中交给外层 flex：内层只跑 rise 的 transform，
          否则 translateX(-50%) 会被动画的 transform 覆盖，面板整体右移出视口 */}
      <div className="fixed inset-x-0 z-[9999] flex justify-center" style={{ bottom: 88, pointerEvents: 'none' }}>
      <div
        className="rise rounded-3xl pointer-events-auto"
        style={{
          width: kind === 'json' ? 1180 : 900,
          pointerEvents: 'auto',
          background: 'var(--surface)',
          border: '1px solid var(--hairline)',
          boxShadow: 'var(--shadow-float)',
          padding: 28,
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="text-[20px] font-semibold" style={{ color: 'var(--ink)' }}>
              {kind === 'json' ? 'JSON 调试抽屉' : '实时生成 / 微调教具'}
            </div>
            <div className="mt-1 text-[14px]" style={{ color: 'var(--ink-3)' }}>
              {kind === 'json'
                ? '粘贴 Skill 输出的 JSON，即时校验并渲染；校验器与 Skill 共用同一份契约'
                : '服务端现读 SKILL.md 与 schema.json 作为约束，Key 只留在 .env.local'}
            </div>
          </div>
          <button onClick={onClose} className="rounded-full px-4 py-2 text-[14px]" style={{ color: 'var(--ink-3)' }}>
            关闭
          </button>
        </div>

        {kind === 'json' ? (
          <div className="flex gap-6">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              className="num h-[300px] w-[660px] resize-none rounded-2xl p-5 text-[14px] leading-[1.7] outline-none"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--hairline)', color: 'var(--ink)' }}
            />
            <div className="flex w-[420px] flex-col">
              <div className="label-xs">校验结果</div>
              <div className="mt-3 flex-1 overflow-hidden rounded-2xl p-4" style={{ background: 'var(--surface-2)', border: '1px solid var(--hairline)' }}>
                {errors.length === 0 ? (
                  <div className="text-[14px]" style={{ color: 'var(--ink-3)' }}>
                    点击「校验并渲染」后在这里显示 Schema 与语义校验结果。
                  </div>
                ) : (
                  errors.slice(0, 8).map((e, i) => (
                    <div key={i} className="mb-2 text-[14px] leading-[1.5]" style={{ color: 'var(--warn)' }}>
                      <span className="num">{e.path}</span> · {e.message}
                    </div>
                  ))
                )}
              </div>
              <div className="mt-4 flex gap-3">
                <button
                  onClick={() => {
                    const parsed = check();
                    if (parsed) onApply(parsed, '教具已载入');
                  }}
                  className="pill pill-accent !h-[56px] !text-[15px]"
                >
                  校验并渲染
                </button>
                <button
                  onClick={() => {
                    try {
                      setText(JSON.stringify(JSON.parse(text), null, 2));
                    } catch {
                      setToast({ kind: 'error', text: '不是合法 JSON' });
                    }
                  }}
                  className="pill !h-[56px] !text-[15px]"
                >
                  格式化
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-3 flex items-center gap-3 rounded-2xl px-5 py-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--hairline)' }}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: keepBase ? 'var(--accent)' : 'var(--ink-3)' }} />
              <span className="min-w-0 flex-1 text-[14px]" style={{ color: 'var(--ink-3)' }}>
                {keepBase
                  ? `当前教具会作为「微调基准」一并提交：${model.meta.subject} · ${model.meta.title}`
                  : '已脱离旧教具基准 · 将按全新课题生成'}
              </span>
              <button
                onClick={() => setKeepBase((v) => !v)}
                className="shrink-0 rounded-full px-3 py-1.5 text-[13px]"
                style={{ background: 'var(--surface)', border: '1px solid var(--hairline)', color: keepBase ? 'var(--warn)' : 'var(--accent)' }}
              >
                {keepBase ? '× 清除基准（新建全新教具）' : '恢复微调基准'}
              </button>
            </div>

            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="例如：讲一下苏轼的豁达 / 演示光的折射临界角 / 动物细胞和植物细胞有什么区别"
              className="h-[132px] w-full resize-none rounded-2xl p-5 text-[16px] leading-[1.7] outline-none"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--hairline)', color: 'var(--ink)' }}
            />

            {failure && (
              <div className="mt-3 rounded-2xl px-5 py-4" style={errStyle}>
                <div className="text-[14px] font-medium">{failure.message}</div>
                {failure.envPath && (
                  <div className="num mt-2 text-[14px] opacity-90">
                    变量：DEEPSEEK_API_KEY（可选 DEEPSEEK_BASE_URL / DEEPSEEK_MODEL）
                  </div>
                )}
                {failure.attempts?.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="text-[12px] opacity-70">拦截详情</div>
                    {failure.attempts.map((a, i) => (
                      <div key={i} className="num text-[12px] leading-[1.5] opacity-80">
                        #{a.attempt} · {a.reason}
                        {a.hint ? ` · ${a.hint}` : ''}
                        {a.sample ? ` · ${String(a.sample).slice(0, 80)}` : ''}
                      </div>
                    ))}
                  </div>
                )}
                {failure.errors?.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {failure.errors.slice(0, 4).map((e, i) => (
                      <div key={i} className="num text-[14px] opacity-90">
                        {e.path} · {e.message}
                      </div>
                    ))}
                  </div>
                )}
                <button onClick={useOffline} className="mt-3 rounded-full px-4 py-2 text-[14px]" style={{ background: 'var(--surface)', border: '1px solid var(--hairline)', color: 'var(--ink-2)' }}>
                  改用离线示例（不调模型）
                </button>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between">
              <span className="text-[14px]" style={{ color: 'var(--ink-3)' }}>
                {busy ? '生成中 · 契约校验 → 自动修复 → 必要时自纠 1 次' : '强制 json_object · 校验不过绝不渲染'}
              </span>
              <button
                onClick={run}
                disabled={busy}
                className="pill pill-accent !h-[56px] !text-[16px]"
                style={{ opacity: busy ? 0.65 : 1, minWidth: 176 }}
              >
                {busy ? (
                  <span className="flex items-center gap-2">
                    <span
                      className="inline-block h-4 w-4 rounded-full"
                      style={{ border: '2px solid var(--accent-line)', borderTopColor: 'var(--accent)', animation: 'lw-spin 820ms linear infinite' }}
                    />
                    生成中…
                  </span>
                ) : (
                  '✨ 生成教具'
                )}
              </button>
            </div>
          </div>
        )}
      </div>
      </div>
    </>
  );

  return typeof document === 'undefined' ? sheetUi : createPortal(sheetUi, document.body);
}
