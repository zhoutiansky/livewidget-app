/**
 * 由「真实源码 + 真实夹具」生成一份自包含的 live-canvas 预览文件。
 * 目的：预览跑的就是上线的那份组件，避免预览件与实现件漂移。
 *
 *   node scripts/mkpreview.mjs <StageName> <fixture.json> <outName> [--min]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

const [, , stageName, fixture, outName, flag] = process.argv;
if (!stageName || !fixture || !outName) {
  console.error('usage: mkpreview.mjs <StageName> <fixture.json> <outName> [--min]');
  process.exit(1);
}
const min = flag === '--min';

const stageSrc = readFileSync(join(ROOT, 'src', 'stages', `${stageName}.jsx`), 'utf8');
const model = JSON.parse(readFileSync(resolve(ROOT, fixture), 'utf8'));

let css = readFileSync(join(ROOT, 'src', 'index.css'), 'utf8')
  .replace(/@tailwind[^;]+;/g, '')
  .replace(/@font-face\s*\{[^}]*\}/g, '') // 预览沙箱没有 /fonts 资源
  .replace(/html,\s*body,\s*#root\s*\{[^}]*\}/g, '') // 预览需要可滚动
  .replace(/^\s*body\s*\{[^}]*\}/m, '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .trim();
if (min) css = css.replace(/\s*\n\s*/g, '\n').replace(/\s{2,}/g, ' ');

const comp = stageSrc.replace(/^import React from 'react';\s*$/m, '').trimEnd();

const preamble = `const React = window.React;
const { useState, useEffect, useRef, useMemo, useCallback } = React;
const TOKENS_CSS = ${JSON.stringify(css)};
`;

const harness = `
const MODEL = ${JSON.stringify(model)};

function Frame({ theme, state, setState, height }) {
  return (
    <div data-theme={theme} data-accent={MODEL.meta.accent}
      style={{ background: 'var(--canvas)', borderRadius: 18, padding: 14, height: height + 28, boxSizing: 'border-box' }}>
      <div className="card" style={{ height, overflow: 'hidden', display: 'flex' }}>
        <Stage model={MODEL} state={state} setState={setState} />
      </div>
    </div>
  );
}

export default function Preview() {
  const [split, setSplit] = useState(false);
  const [theme, setTheme] = useState('paper');
  const [state, setState] = useState(() => makeInitialState(MODEL));
  const btn = (active) => ({
    height: 40, padding: '0 16px', borderRadius: 999, cursor: 'pointer', fontSize: 13.5,
    border: '1px solid ' + (active ? 'var(--accent-line)' : 'var(--hairline)'),
    background: active ? 'var(--accent-weak)' : 'var(--surface)',
    color: active ? 'var(--accent)' : 'var(--ink-2)',
  });

  return (
    <div data-theme={theme} data-accent={MODEL.meta.accent}
      style={{ minHeight: '100vh', boxSizing: 'border-box', padding: '26px 40px 18px', background: 'var(--canvas)', color: 'var(--ink)', fontFamily: 'var(--font-ui)' }}>
      <style>{TOKENS_CSS}</style>

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <span style={{ fontSize: 12, letterSpacing: '0.14em', color: 'var(--accent)', background: 'var(--accent-weak)', padding: '6px 10px', borderRadius: 999, fontWeight: 600 }}>
              {MODEL.meta.subject}
            </span>
            <span style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>{MODEL.template} · {MODEL.data.kind}</span>
          </div>
          <h1 style={{ fontSize: 38, fontWeight: 600, margin: 0, lineHeight: 1.14, letterSpacing: '-0.01em' }}>{MODEL.meta.title}</h1>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button style={btn(!split)} onClick={() => setSplit(false)}>单栏</button>
          <button style={btn(split)} onClick={() => setSplit(true)}>双主题并排</button>
          <button style={btn(false)} onClick={() => setTheme((t) => (t === 'paper' ? 'board' : 'paper'))}>
            {theme === 'paper' ? '暖黑板' : '纸感'}
          </button>
        </div>
      </div>

      {split ? (
        <div style={{ display: 'flex', gap: 14 }}>
          {['paper', 'board'].map((t) => (
            <div key={t} style={{ flex: 1 }}>
              <div style={{ fontSize: 12, color: 'var(--ink-3)', marginBottom: 6, letterSpacing: '0.1em' }}>
                {t === 'paper' ? '纸感 · 浅色（默认）' : '暖黑板 · 深色'}
              </div>
              <div data-theme={t} style={{}}>
                <Frame theme={t} state={state} setState={setState} height={404} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Frame theme={theme} state={state} setState={setState} height={520} />
      )}

      <div style={{ height: 96, marginTop: 12, display: 'flex', alignItems: 'center' }}>
        <Controls model={MODEL} state={state} setState={setState} />
      </div>

      <div style={{ fontSize: 15, lineHeight: 1.6, color: 'var(--ink-2)' }}>
        <span className="clamp-2">{MODEL.caption.text}</span>
      </div>
    </div>
  );
}
`;

mkdirSync(join(ROOT, '.preview'), { recursive: true });
const out = join(ROOT, '.preview', `${outName}.jsx`);
const body = preamble + comp + '\n' + harness;
writeFileSync(out, body, 'utf8');
console.log('wrote', out.replace(ROOT, '.'), (Buffer.byteLength(body) / 1024).toFixed(1) + 'KB');
