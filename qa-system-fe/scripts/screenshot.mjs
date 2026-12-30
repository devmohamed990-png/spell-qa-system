/* global process, console, setTimeout, clearTimeout, fetch, WebSocket, Buffer */
// Screenshot helper (Node 22, no packages): headless Chrome over CDP.
// node scripts/screenshot.mjs --path /c/adwia --size 1440x900 --lang ar --theme light --out docs/screenshots/shell-ar.png [--base http://127.0.0.1:5181] [--anon]
// Sign-in uses QA_SHOT_USER / QA_SHOT_PASS from the environment (never hardcoded). --anon skips sign-in (login page).
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > -1 ? process.argv[i + 1] : d;
};
const base = arg('base', 'http://127.0.0.1:5181');
const path = arg('path', '/');
const [w, h] = arg('size', '1440x900').split('x').map(Number);
const lang = arg('lang', 'en');
const theme = arg('theme', ''); // empty: leave the stored theme unset (the app default applies)
const out = arg('out', 'docs/screenshots/shot.png');
const anon = process.argv.includes('--anon');
// --mock-license unlicensed|expired: answers GET /api/license with a fake status (browser-side only; the server is untouched)
const mockLicense = arg('mock-license', '');
const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const port = 9300 + Math.floor(Math.random() * 500);

const profile = mkdtempSync(join(tmpdir(), 'qa-shot-'));
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

try {
  const ws = new WebSocket(await target());
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  const waiters = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) {
      const { res, rej } = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) rej(new Error(d.error.message));
      else res(d.result);
    } else if (d.method) waiters.forEach((f) => f(d));
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const waitEvent = (name, ms = 15000) => new Promise((res) => { const t = setTimeout(res, ms); waiters.push(function f(d) { if (d.method === name) { clearTimeout(t); res(d); } }); });

  await send('Page.enable');
  if (mockLicense) {
    const body = { installationId: 'QA-SX34-JNCX-PMD2-82BM', licensed: false, failure: mockLicense === 'expired' ? 'EXPIRED' : 'MISSING', licensee: null, issued: null, expires: mockLicense === 'expired' ? '2026-06-30' : null, daysLeft: null };
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/license', requestStage: 'Request' }] });
    waiters.push((d) => {
      if (d.method !== 'Fetch.requestPaused') return;
      void send('Fetch.fulfillRequest', { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: Buffer.from(JSON.stringify(body)).toString('base64') });
    });
  }
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: w < 600 });
  if (!anon) {
    const user = process.env.QA_SHOT_USER, pass = process.env.QA_SHOT_PASS;
    if (!user || !pass) throw new Error('Set QA_SHOT_USER and QA_SHOT_PASS (or use --anon)');
    const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: user, password: pass, remember: false }) });
    if (!r.ok) throw new Error(`login failed: ${r.status}`);
    const sid = /qa_session=([^;]+)/.exec(r.headers.get('set-cookie') ?? '')?.[1];
    if (!sid) throw new Error('no qa_session cookie');
    await send('Network.setCookie', { name: 'qa_session', value: sid, url: base, httpOnly: true, sameSite: 'Strict' });
  }
  // preferences are read before first paint, so set them on the origin first
  await send('Page.navigate', { url: `${base}/favicon.svg` });
  await waitEvent('Page.loadEventFired');
  await send('Runtime.evaluate', { expression: `localStorage.setItem('qa.lang','${lang}');${theme ? `localStorage.setItem('qa.theme','${theme}');` : `localStorage.removeItem('qa.theme');`}localStorage.removeItem('qa.sidebar')` });
  await send('Page.navigate', { url: base + path });
  await waitEvent('Page.loadEventFired');
  await sleep(1800); // network idle: queries settle, entrance animations finish
  const overflow = await send('Runtime.evaluate', { expression: 'document.documentElement.scrollWidth - document.documentElement.clientWidth', returnByValue: true });
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log(`saved ${out} (${w}x${h}, ${lang}/${theme}) horizontal overflow px: ${overflow.result.value}`);
  ws.close();
} finally {
  proc.kill();
}
