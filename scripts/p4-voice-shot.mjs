import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';
const cdp = await connect();
try { await cdp.send('Browser.grantPermissions', { origin: 'http://127.0.0.1:5180', permissions: ['audioCapture'] }); } catch {}
const p = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (e) => JSON.parse(await evaluate(p, e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await goto(p, 'http://127.0.0.1:5180/?theme=board', 1500);
await evaluate(p, `(() => { const el=document.querySelector('[data-prompt-input="home"]'); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(el,'讲一下合成氨与勒夏特列原理'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
await sleep(200);
const pos = await J(`(() => { const b=document.querySelector('[data-voice-toggle]'); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
await click(p, pos.x, pos.y);
await sleep(2000);
console.log('listening', await evaluate(p, `!!document.querySelector('[data-voice-indicator]')`));
await screenshot(p, 'D:/agent工作区/livewidget-sandbox/docs/screenshots/p4-voice-dark.png');
await click(p, pos.x, pos.y);
await sleep(600);
console.log('stopped', await evaluate(p, `!document.querySelector('[data-voice-indicator]')`));
cdp.close();
setTimeout(() => process.exit(0), 50);
