// Runs an unpacked APK's assets/www (build with --debug) in headless Chromium and exercises it.
// usage: node tests/browser-player.mjs <dir> [waitMs]
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2]; const wait = +(process.argv[3] || 7000);
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
}).listen(0);
const browser = await puppeteer.launch({ args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'], executablePath: await chromium.executablePath(), headless: 'shell' });
const page = await browser.newPage();
await page.setViewport({ width: 800, height: 480, hasTouch: true });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || /not|fail/i.test(m.text())) logs.push('console.' + m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
page.on('requestfailed', (r) => logs.push('REQFAIL: ' + r.url()));
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
await new Promise((r) => setTimeout(r, wait));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ball = () => page.evaluate(() => { const t = window.vm.runtime.targets.find((t) => t.sprite && t.sprite.name === 'Ball'); return { x: Math.round(t.x), y: Math.round(t.y), costume: t.currentCostume }; });
let ok = true; const check = (n, c, x = '') => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + x)); if (!c) ok = false; };

const splash = await page.evaluate(() => ({ hidden: document.getElementById('splash').hidden, msg: document.getElementById('splashmsg').textContent }));
if (!splash.hidden) { await page.mouse.click(400, 240); await sleep(1500); }
check('started', await page.evaluate(() => document.getElementById('splash').hidden), JSON.stringify(splash));
let b = await ball(); check('green flag ran (costume switched)', b.costume === 1, JSON.stringify(b));
await page.keyboard.down('ArrowRight'); await sleep(400); await page.keyboard.up('ArrowRight');
b = await ball(); check('keyboard moves sprite', b.x === 10, JSON.stringify(b));
const y0 = b.y;
await page.touchscreen.tap(400 + b.x * 800 / 480, 240); await sleep(500);
b = await ball(); check('touch tap clicks sprite', b.y === y0 + 25, JSON.stringify(b));
const t0 = Date.now(); await page.mouse.click(400 + b.x * 800 / 480, 240 - b.y * 480 / 360); await sleep(300);
b = await ball(); check('mouse click clicks sprite', b.y === y0 + 50, JSON.stringify(b));
const pad = await page.$('.dp.r');
if (pad) { const bb = await pad.boundingBox(); const x1 = b.x; const t = await page.touchscreen.touchStart(bb.x + 20, bb.y + 20); await sleep(500); await t.end(); b = await ball(); check('on-screen D-pad moves sprite', b.x > x1, JSON.stringify(b)); }
await page.screenshot({ path: '/tmp/apkatch-shot.png' });
check('no page errors', !logs.some((l) => /PAGEERROR|REQFAIL/.test(l)), logs.join(' | '));
console.log(logs.filter((l) => !/Translation for/.test(l)).slice(0, 8).join('\n'));
await browser.close(); srv.close(); process.exit(ok ? 0 : 1);
