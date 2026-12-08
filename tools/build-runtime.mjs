// Fetches the TurboWarp Scaffolding player (compiled Scratch VM + renderer + audio + input + monitors) from npm
// at a pinned version and writes it, with the player glue, to docs/runtime/.
import { execSync } from 'node:child_process';
import { mkdirSync, rmSync, copyFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const work = join(root, 'build', 'vendor');
const out = join(root, 'docs', 'runtime');
const PKG = '@turbowarp/packager', VER = '3.14.0';
const sh = (c, cwd) => execSync(c, { cwd, stdio: 'inherit' });

rmSync(work, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true });
mkdirSync(work, { recursive: true }); mkdirSync(out, { recursive: true });
sh(`npm pack ${PKG}@${VER} --silent`, work);
sh(`tar xzf turbowarp-packager-${VER}.tgz`, work);
const dist = join(work, 'package', 'dist', 'scaffolding');
copyFileSync(join(dist, 'scaffolding-full.js'), join(out, 'scaffolding.js'));
copyFileSync(join(dist, 'scaffolding-full.js.LICENSE.txt'), join(out, 'scaffolding.js.LICENSE.txt'));

writeFileSync(join(out, 'NOTICE.txt'), `This app bundles the TurboWarp "Scaffolding" player (@turbowarp/packager ${VER}), which contains a modified Scratch engine
(scratch-vm, scratch-render, scratch-audio, scratch-storage, scratch-svg-renderer) and other open-source components.
These are distributed under their own licenses (see scaffolding.js.LICENSE.txt and the repositories below).
Sources: https://github.com/TurboWarp/packager , https://github.com/TurboWarp/scratch-vm , https://github.com/rimsky-yamatov/apkatch
Scratch is a project of the Scratch Foundation. TurboWarp is a separate project. This app is not affiliated with or endorsed by either.
`);

for (const f of ['index.html', 'player.js', 'player.css']) copyFileSync(join(root, 'player', f), join(out, f));
const list = (d, pre = '') => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? list(join(d, e.name), pre + e.name + '/') : [pre + e.name]);
writeFileSync(join(out, 'manifest.json'), JSON.stringify(list(out).filter((f) => f !== 'manifest.json').sort()));
console.log('runtime ready:', out);
