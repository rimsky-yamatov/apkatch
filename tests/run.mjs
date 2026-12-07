// Integration test: builds an APK with the CLI and checks it with Android SDK tools when available.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'apkatch-'));
const apk = join(dir, 'test.apk');
const sh = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' });
let failed = 0;
const check = (name, ok, extra = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + extra)); if (!ok) failed++; };

execFileSync('node', ['tests/make-fixture.mjs']);
execFileSync('node', ['cli/apkatch.mjs', 'tests/fixture.sb3', '-o', apk, '--name', 'Test', '--package', 'com.example.test', '--keystore', join(dir, 'ks.json'), '--gamepad', 'arrows-ab']);
check('apk written', existsSync(apk));
const has = (c) => sh('which', [c]).status === 0;
if (has('apksigner')) { const r = sh('apksigner', ['verify', '-v', apk]); check('apksigner v1+v2', /v1 scheme.*true/.test(r.stdout) && /v2 scheme.*true/.test(r.stdout), r.stdout + r.stderr); }
if (has('aapt')) { const r = sh('aapt', ['dump', 'badging', apk]); check('aapt badging', /package: name='com.example.test'/.test(r.stdout) && /application-label:'Test'/.test(r.stdout), r.stdout + r.stderr); }
if (has('zipalign')) { const r = sh('zipalign', ['-c', '4', apk]); check('zipalign', r.status === 0, r.stdout + r.stderr); }
process.exit(failed ? 1 : 0);
