// Assembles a signed APK from template + Scratch project + options. Runs in browsers and Node 18+.
import { readZip, writeZip } from './zip.js';
import { buildAxml, T } from './axml.js';
import { signV1, signV2 } from './sign.js';

const te = new TextEncoder();
export const VERSION = '0.3.0';
export const ICON_RES_ID = 0x7f020000;
export const ORIENTATIONS = { auto: -1, landscape: 6, portrait: 7, 'landscape-locked': 0, 'portrait-locked': 1, 'landscape-reverse': 8, sensor: 10 };

export const DEFAULTS = {
  appName: 'My Scratch Game', packageName: 'dev.apkatch.game', versionName: '1.0', versionCode: 1, minSdk: 21, targetSdk: 33,
  orientation: 'landscape', fullscreen: true, keepScreenOn: true, backButton: 'confirm', exitMessage: 'Exit the game?',
  background: '#000000', fit: 'contain', fps: 30, turbo: false, interpolation: false, highQualityPen: false, unlimited: false, cloudLocal: true, tapKey: '', autoStart: 'auto', tapText: 'Tap to start',
  showMonitors: true, showSplashTitle: true, permissions: { internet: false, microphone: false, camera: false, vibrate: true },
  gamepad: { preset: 'none', opacity: 0.55, side: 'normal', haptics: true, extra: [] }, debug: false,
};

const KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', space: ' ' };
export function gamepadControls(g) {
  const c = [];
  if (g.preset === 'arrows' || g.preset === 'arrows-ab') c.push({ type: 'dpad', up: KEYS.up, down: KEYS.down, left: KEYS.left, right: KEYS.right });
  if (g.preset === 'wasd') c.push({ type: 'dpad', up: 'w', down: 's', left: 'a', right: 'd' });
  if (g.preset === 'arrows' || g.preset === 'wasd') c.push({ type: 'button', label: 'Space', key: ' ', slot: 0 });
  if (g.preset === 'arrows-ab') { c.push({ type: 'button', label: 'A', key: ' ', slot: 0 }); c.push({ type: 'button', label: 'B', key: 'b', slot: 1 }); }
  (g.extra || []).forEach((b, i) => { if (b && b.key) c.push({ type: 'button', label: b.label || b.key, key: b.key === 'space' ? ' ' : b.key, slot: 2 + i }); });
  return c;
}

export function validate(o) {
  const errs = [];
  if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(o.packageName)) errs.push('Package name must look like com.example.game (letters, digits, underscores; at least two parts).');
  if (!o.appName || !o.appName.trim()) errs.push('App name is empty.');
  if (!(o.versionCode >= 1 && Number.isInteger(o.versionCode))) errs.push('Version code must be a whole number ≥ 1.');
  if (!(o.minSdk >= 21 && o.minSdk <= o.targetSdk)) errs.push('Min SDK must be between 21 and the target SDK.');
  if (!/^#[0-9a-fA-F]{6}$/.test(o.background)) errs.push('Background must be a #rrggbb color.');
  return errs;
}

function manifest(o) {
  const A = (name, type, value) => ({ name, ns: true, type, value });
  const perms = [];
  const p = o.permissions || {};
  if (p.internet) perms.push('android.permission.INTERNET');
  if (p.microphone) perms.push('android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS');
  if (p.camera) perms.push('android.permission.CAMERA');
  if (p.vibrate) perms.push('android.permission.VIBRATE');
  const feats = [];
  if (p.camera) feats.push('android.hardware.camera');
  if (p.microphone) feats.push('android.hardware.microphone');
  const app = [A('label', T.str, o.appName), A('icon', T.ref, ICON_RES_ID), A('allowBackup', T.bool, false), A('hardwareAccelerated', T.bool, true), A('usesCleartextTraffic', T.bool, !!p.internet)];
  if (o.debug) app.push(A('debuggable', T.bool, true));
  return buildAxml({
    name: 'manifest', attrs: [A('versionCode', T.dec, o.versionCode), A('versionName', T.str, o.versionName), { name: 'package', type: T.str, value: o.packageName }],
    children: [
      { name: 'uses-sdk', attrs: [A('minSdkVersion', T.dec, o.minSdk), A('targetSdkVersion', T.dec, o.targetSdk)] },
      ...perms.map((n) => ({ name: 'uses-permission', attrs: [A('name', T.str, n)] })),
      ...feats.map((n) => ({ name: 'uses-feature', attrs: [A('name', T.str, n), A('required', T.bool, false)] })),
      { name: 'application', attrs: app, children: [{
        name: 'activity', attrs: [A('name', T.str, 'dev.apkatch.runtime.MainActivity'), A('exported', T.bool, true),
          A('screenOrientation', T.dec, ORIENTATIONS[o.orientation] ?? 6), A('configChanges', T.hex, 0x3ff0), A('windowSoftInputMode', T.hex, 0x20)],
        children: [{ name: 'intent-filter', children: [
          { name: 'action', attrs: [A('name', T.str, 'android.intent.action.MAIN')] },
          { name: 'category', attrs: [A('name', T.str, 'android.intent.category.LAUNCHER')] } ] }],
      }] },
    ],
  });
}

/** resources.arsc embeds the package name in a fixed 128-char field; keep it in sync with the manifest. */
function patchArscPackage(arsc, pkg) {
  const dv = new DataView(arsc.buffer, arsc.byteOffset, arsc.byteLength);
  let p = dv.getUint16(2, true); // table header size
  while (p + 8 <= arsc.length) {
    const type = dv.getUint16(p, true), size = dv.getUint32(p + 4, true);
    if (type === 0x0200) { for (let i = 0; i < 128; i++) dv.setUint16(p + 12 + i * 2, i < pkg.length && i < 127 ? pkg.charCodeAt(i) : 0, true); return arsc; }
    p += size;
  }
  return arsc;
}

function configJson(o, hasSplash) {
  const c = {
    title: o.appName, background: o.background, fit: o.fit, fps: o.fps, turbo: o.turbo, interpolation: o.interpolation, highQualityPen: o.highQualityPen, unlimited: o.unlimited, cloudLocal: o.cloudLocal, tapKey: o.tapKey, storageKey: o.packageName,
    autoStart: o.autoStart, tapText: o.tapText, showMonitors: o.showMonitors, showSplashTitle: o.showSplashTitle, projectFile: 'project.bin',
    builtWith: 'apkatch ' + VERSION, fullscreen: o.fullscreen, keepScreenOn: o.keepScreenOn, backButton: o.backButton, exitMessage: o.exitMessage, debug: o.debug,
    gamepad: { controls: gamepadControls(o.gamepad), opacity: o.gamepad.opacity, side: o.gamepad.side, haptics: o.gamepad.haptics },
  };
  if (hasSplash) c.splashImage = 'splash.png';
  return te.encode(JSON.stringify(c));
}

/**
 * @param a.template Uint8Array   docs/template/template.apk
 * @param a.project  Uint8Array   .sb3/.sb2/.sb
 * @param a.runtime  {name:Uint8Array} files placed in assets/www
 * @param a.options  see DEFAULTS
 * @param a.icons    optional {'res/.../x.png': Uint8Array}
 * @param a.splash   optional Uint8Array (png)
 * @param a.keystore result of loadKeystore()
 */
export async function buildApk({ template, project, runtime, options, icons = {}, splash = null, keystore, onProgress = () => {} }) {
  const o = { ...DEFAULTS, ...options, permissions: { ...DEFAULTS.permissions, ...(options.permissions || {}) }, gamepad: { ...DEFAULTS.gamepad, ...(options.gamepad || {}) } };
  const errs = validate(o); if (errs.length) throw new Error(errs.join('\n'));
  onProgress('Preparing template');
  const tpl = readZip(template);
  const entries = [];
  const add = (name, data, store = false) => entries.push({ name, data, store, align: 4 });
  add('AndroidManifest.xml', manifest(o));
  add('resources.arsc', patchArscPackage(new Uint8Array(tpl['resources.arsc']), o.packageName), true);
  add('classes.dex', tpl['classes.dex']);
  for (const [n, d] of Object.entries(tpl)) if (n.startsWith('res/')) add(n, icons[n] || d, n.endsWith('.png'));
  for (const n of Object.keys(icons)) if (!tpl[n]) throw new Error('Unknown icon path: ' + n);
  add('assets/config.json', configJson(o, !!splash));
  add('assets/www/config.json', configJson(o, !!splash));
  for (const [n, d] of Object.entries(runtime)) add('assets/www/' + n, d);
  if (splash) add('assets/www/splash.png', splash, true);
  add('assets/www/project.bin', project, true);
  onProgress('Signing (v1)');
  const v1 = await signV1(entries, keystore);
  for (const f of v1) add(f.name, f.data);
  onProgress('Packing');
  const z = writeZip(entries);
  onProgress('Signing (v2)');
  return signV2(z.bytes, z.cdOffset, z.eocdOffset, keystore);
}
