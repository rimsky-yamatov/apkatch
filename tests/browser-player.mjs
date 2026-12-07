import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];            // dir served as the app's assets/www
const wait = +(process.argv[3] || 6000);
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
}).listen(0);
const port = srv.address().port;
const browser = await puppeteer.launch({ args: [...chromium.args, '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'], executablePath: await chromium.executablePath(), headless: 'shell' });
const page = await browser.newPage();
await page.setViewport({ width: 800, height: 480 });
const logs = [];
page.on('console', (m) => logs.push('console.' + m.type() + ': ' + m.text()));
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
page.on('requestfailed', (r) => logs.push('REQFAIL: ' + r.url()));
await page.goto(`http://127.0.0.1:${port}/index.html`);
await new Promise((r) => setTimeout(r, wait));
const info = await page.evaluate(() => ({ msg: document.getElementById('splashmsg')?.textContent, splashHidden: document.getElementById('splash')?.hidden, ready: document.getElementById('splash')?.classList.contains('ready') }));
console.log('STATE', JSON.stringify(info));
if (info.ready) {
  await page.mouse.click(400, 240);
  await new Promise((r) => setTimeout(r, 1500));
  const st = await page.evaluate(() => ({ hidden: document.getElementById('splash').hidden, x: window.vm && window.vm.runtime.targets.map((t) => t.sprite && t.sprite.name + ':' + Math.round(t.x)) }));
  console.log('AFTER TAP', JSON.stringify(st));
  await page.keyboard.down('ArrowRight'); await new Promise((r) => setTimeout(r, 400)); await page.keyboard.up('ArrowRight');
  console.log('AFTER KEY', JSON.stringify(await page.evaluate(() => window.vm.runtime.targets.map((t) => t.sprite && t.sprite.name + ':' + Math.round(t.x)))));
  await page.screenshot({ path: '/tmp/apkatch-shot.png' });
}
console.log('MON', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.mon')].map((e) => e.textContent))));
console.log(logs.slice(0, 20).join('\n'));
await browser.close(); srv.close();
