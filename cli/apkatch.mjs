#!/usr/bin/env node
// apkatch CLI: node cli/apkatch.mjs game.sb3 -o game.apk --name "My Game" --package com.me.game
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';
import { buildApk, DEFAULTS, ICON_RES_ID } from '../docs/lib/apk.js';
import { generateKeystore, loadKeystore } from '../docs/lib/sign.js';
import { inspectProject } from '../docs/lib/project.js';
import { readZip } from '../docs/lib/zip.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const HELP = `apkatch <project.sb3|sb2|sb> [options]
  -o, --out FILE         output APK (default: <project>.apk)
  --name TEXT            app name              --package ID        e.g. com.me.game
  --version-name TEXT    --version-code N      --min-sdk N (21)    --target-sdk N (33)
  --orientation V        landscape|portrait|auto|sensor|landscape-locked|portrait-locked|landscape-reverse
  --icon FILE.png        launcher icon (used for every density)
  --keystore FILE.json   signing key; created if missing (keep it to update installed apps)
  --gamepad V            none|arrows|arrows-ab|wasd
  --fps 30|60  --turbo  --background #rrggbb  --fit contain|stretch|integer
  --internet --mic --camera --no-vibrate  --autostart  --no-fullscreen  --debug`;

const argv = process.argv.slice(2);
if (!argv.length || argv.includes('-h') || argv.includes('--help')) { console.log(HELP); process.exit(argv.length ? 0 : 1); }
const flags = new Set(['--turbo', '--internet', '--mic', '--camera', '--no-vibrate', '--autostart', '--no-fullscreen', '--debug']);
let input; const opt = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('-')) { const k = a.replace(/^--?/, ''); if (flags.has(a)) opt[k] = true; else opt[k] = argv[++i]; } else input = a;
}
if (!input) { console.error('No project file.\n' + HELP); process.exit(1); }

const project = new Uint8Array(readFileSync(input));
const info = inspectProject(project, basename(input));
const o = {
  appName: opt.name || info.title || DEFAULTS.appName,
  packageName: opt.package || DEFAULTS.packageName,
  permissions: { internet: !!opt.internet || info.needs.network, microphone: !!opt.mic || info.needs.microphone, camera: !!opt.camera || info.needs.camera, vibrate: !opt['no-vibrate'] },
  gamepad: { ...DEFAULTS.gamepad, preset: opt.gamepad || 'none' },
};
if (opt['version-name']) o.versionName = opt['version-name'];
if (opt['version-code']) o.versionCode = +opt['version-code'];
if (opt['min-sdk']) o.minSdk = +opt['min-sdk'];
if (opt['target-sdk']) o.targetSdk = +opt['target-sdk'];
if (opt.orientation) o.orientation = opt.orientation;
if (opt.fps) o.fps = +opt.fps;
if (opt.turbo) o.turbo = true;
if (opt.background) o.background = opt.background;
if (opt.fit) o.fit = opt.fit;
if (opt.autostart) o.autoStart = 'auto';
if (opt['no-fullscreen']) o.fullscreen = false;
if (opt.debug) o.debug = true;

const ksPath = opt.keystore || 'apkatch-keystore.json';
let ksJson;
if (existsSync(ksPath)) ksJson = JSON.parse(readFileSync(ksPath, 'utf8'));
else { ksJson = await generateKeystore(o.appName); writeFileSync(ksPath, JSON.stringify(ksJson)); console.log('Created keystore', ksPath, '(keep it safe: it is needed to update the app)'); }

const template = new Uint8Array(readFileSync(join(root, 'template', 'template.apk')));
const runtime = {};
for (const f of JSON.parse(readFileSync(join(root, 'runtime', 'manifest.json'), 'utf8'))) runtime[f] = new Uint8Array(readFileSync(join(root, 'runtime', f)));
let icons = {}, splash = null;
if (opt.icon) {
  const png = new Uint8Array(readFileSync(opt.icon)); splash = png;
  for (const n of Object.keys(readZip(template))) if (/^res\/mipmap-[a-z]+dpi-v4\/ic_launcher(_foreground)?\.png$/.test(n)) icons[n] = png;
}
console.log(`Project: ${info.format}, ${info.sprites} sprite(s)`); info.warnings.forEach((w) => console.warn('  ! ' + w));
const apk = await buildApk({ template, project, runtime, options: o, icons, splash, keystore: await loadKeystore(ksJson), onProgress: (m) => console.log(' -', m) });
const out = opt.o || opt.out || basename(input).replace(/\.[^.]+$/, '') + '.apk';
writeFileSync(out, apk);
console.log(`Wrote ${out} (${(apk.length / 1048576).toFixed(2)} MB)`);
