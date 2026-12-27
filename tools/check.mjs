// Browser check: node tools/check.mjs <file.html> [--shots dir] [--slug slug] [--theme dark]
// Runs window.__selfcheck() at desktop and phone width. --shots saves full-page screenshots of one page.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const a = process.argv.slice(2), opt = n => a.includes(n) ? a[a.indexOf(n) + 1] : null;
const dir = mkdtempSync(join(tmpdir(), 'cchk-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--disable-gpu', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const quit = c => { chrome.kill(); setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }); } catch {} process.exit(c); }, 300); };
setTimeout(() => { console.log('TIMED OUT after 100s'); quit(2); }, 100000).unref();
const url = await new Promise(r => { let b = ''; chrome.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
const ws = new WebSocket(url); await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m.result ?? { error: m.error }); wait.delete(m.id); } };
const raw = (method, params = {}, sessionId) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const { targetId } = await raw('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true });
const cdp = (m, p) => raw(m, p, sessionId);
const ev = async x => { const r = await cdp('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result?.value; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const slug = opt('--slug') || '', shots = opt('--shots');
for (const [name, width, height] of [['desktop', 1280, 900], ['phone', 390, 844]]) {
  await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: name === 'phone' });
  await cdp('Page.navigate', { url: 'about:blank' });
  await cdp('Page.navigate', { url: pathToFileURL(resolve(a[0])).href + (slug ? '#' + slug : '') }); await sleep(900);
  if (opt('--theme')) await ev(`document.documentElement.dataset.theme='${opt('--theme')}'`);
  if (shots) {
    mkdirSync(shots, { recursive: true });
    const H = await ev('document.documentElement.scrollHeight'), step = 1800; // slices stay readable
    await cdp('Emulation.setDeviceMetricsOverride', { width, height: step, deviceScaleFactor: 1, mobile: name === 'phone' });
    for (let y = 0, i = 0; y < H && i < 40; y += step, i++) {
      const s = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y, width, height: Math.min(step, H - y), scale: 1 } });
      const f = join(shots, `${slug || 'home'}-${name}-${String(i).padStart(2, '0')}.png`); writeFileSync(f, Buffer.from(s.data, 'base64')); console.log(f);
    }
  } else {
    const r = await ev('window.__selfcheck()'); const n = r.problems.length + r.errors.length; fails += n;
    console.log(`${name}: ${n ? n + ' problems' : 'OK'}`); r.problems.forEach(x => console.log('  ' + x)); r.errors.forEach(x => console.log('  JS ERROR ' + x));
  }
}
quit(fails ? 1 : 0);
