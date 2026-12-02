/**
 * 极简 CDP 客户端（零依赖，Node 原生 WebSocket）。
 * 用途：在真实 Edge/Chromium 里设置 1920×1080 视口、派发真实鼠标事件、截图、读控制台。
 *
 *   node scripts/cdp.mjs shot <url> <out.png> [ms]
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const PORT = Number(process.env.LW_CDP_PORT || 9333);

async function json(path) {
  const r = await fetch(`http://127.0.0.1:${PORT}${path}`, { signal: AbortSignal.timeout(15000) });
  return r.json();
}

export async function connect() {
  const version = await json('/json/version');
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = (e) => rej(new Error('ws error'));
  });

  let id = 0;
  const pending = new Map();
  const listeners = new Map();

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else resolve(msg.result);
    } else if (msg.method) {
      (listeners.get(msg.method) || []).forEach((fn) => fn(msg.params, msg.sessionId));
    }
  };

  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const mid = ++id;
      pending.set(mid, { resolve, reject });
      ws.send(JSON.stringify({ id: mid, method, params, sessionId }));
      setTimeout(() => {
        if (pending.has(mid)) {
          pending.delete(mid);
          reject(new Error(`timeout: ${method}`));
        }
      }, 45000);
    });

  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push(fn);
  };

  return { ws, send, on, close: () => ws.close() };
}

export async function openPage(cdp, { width = 1920, height = 1080, dpr = 1 } = {}) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p) => cdp.send(m, p, sessionId);
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile: false,
  });
  return { targetId, sessionId, send, size: { width, height, dpr } };
}

export async function goto(page, url, settleMs = 900) {
  await page.send('Page.navigate', { url });
  /* 偶发：导航后设备度量覆盖丢失（窗口变成真实 2560 宽），整页缩放会跟着错，
     表现为弹层跑到视口外。这里在页面就绪后自检并补一次覆盖。 */
  const size = page.size || { width: 1920, height: 1080, dpr: 1 };
  setTimeout(() => {
    page
      .send('Runtime.evaluate', { expression: 'window.innerWidth', returnByValue: true })
      .then((r) => {
        const w = Number(r?.result?.value);
        if (w > 0 && Math.abs(w - size.width) > 1) {
          return page.send('Emulation.setDeviceMetricsOverride', {
            width: size.width,
            height: size.height,
            deviceScaleFactor: size.dpr,
            mobile: false,
          });
        }
        return null;
      })
      .catch(() => {});
  }, 60);
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try {
      const rs = await evaluate(page, 'document.readyState', false);
      if (rs === 'complete') break;
    } catch { /* 导航中上下文可能被销毁 */ }
    await new Promise((r) => setTimeout(r, 120));
  }
  await new Promise((r) => setTimeout(r, settleMs));
}

export async function evaluate(page, expression, awaitPromise = true) {
  const { result, exceptionDetails } = await page.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.text + ' ' + (exceptionDetails.exception?.description || ''));
  return result.value;
}

export async function screenshot(page, out) {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, Buffer.from(data, 'base64'));
  return out;
}

/* ---------- 真实鼠标事件 ---------- */

export async function mouseTo(page, x, y) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 });
}

export async function drag(page, from, to, steps = 24) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y, buttons: 0 });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= steps; i += 1) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
    await new Promise((r) => setTimeout(r, 8));
  }
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 });
}

export async function click(page, x, y) {
  await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 });
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
}

/* ---------- CLI ---------- */

if (process.argv[1] && process.argv[1].endsWith('cdp.mjs')) {
  const [, , cmd, a, b, c] = process.argv;
  const cdp = await connect();
  if (cmd === 'shot') {
    const page = await openPage(cdp);
    await goto(page, a, Number(c) || 900);
    const out = await screenshot(page, b);
    console.log('saved', out);
  } else if (cmd === 'tabs') {
    console.log(JSON.stringify(await json('/json/list'), null, 2));
  }
  cdp.close();
  process.exit(0);
}
