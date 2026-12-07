// Fetches the Scratch engine packages from npm (pinned) and writes minified browser bundles to docs/runtime/.
import { execSync } from 'node:child_process';
import { mkdirSync, rmSync, copyFileSync, writeFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { resolve, join } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const work = join(root, 'build', 'vendor');
const out = join(root, 'docs', 'runtime');
const PKGS = {
  'scratch-vm': ['5.0.300', 'dist/web/scratch-vm.js', 'scratch-vm.js'],
  'scratch-render': ['2.2.84', 'dist/web/scratch-render.js', 'scratch-render.js'],
  'scratch-svg-renderer': ['3.1.19', 'dist/web/scratch-svg-renderer.js', 'scratch-svg-renderer.js'],
  'scratch-storage': ['6.2.1', 'dist/web/scratch-storage.js', 'scratch-storage.js'],
};
const sh = (c, cwd) => execSync(c, { cwd, stdio: 'inherit' });

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

for (const [name, [ver, file, dest]] of Object.entries(PKGS)) {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  sh(`npm pack ${name}@${ver} --silent`, dir);
  sh(`tar xzf ${name}-${ver}.tgz`, dir);
  if (name === 'scratch-storage') { // lazily loaded web worker chunks
    mkdirSync(join(out, 'chunks'), { recursive: true });
    const cd = join(dir, 'package', 'dist', 'web', 'chunks');
    for (const c of readdirSync(cd)) if (c.endsWith('.js')) copyFileSync(join(cd, c), join(out, 'chunks', c));
  }
  await build({ entryPoints: [join(dir, 'package', file)], outfile: join(out, dest), minify: true, legalComments: 'none', logLevel: 'error', allowOverwrite: true });
  console.log('bundled', dest);
}

// scratch-audio ships ES source only: bundle it as global `ScratchAudio`.
const adir = join(work, 'scratch-audio');
mkdirSync(adir, { recursive: true });
sh('npm pack scratch-audio@2.0.276 --silent', adir);
sh('tar xzf scratch-audio-2.0.276.tgz', adir);
writeFileSync(join(adir, 'package', 'package-lock.json'), '{}');
sh('npm install --omit=dev --ignore-scripts --no-audit --no-fund --silent', join(adir, 'package'));
sh('npm install events@3.3.0 --no-save --ignore-scripts --no-audit --no-fund --silent', join(adir, 'package'));
await build({
  entryPoints: [join(adir, 'package', 'src', 'index.js')],
  outfile: join(out, 'scratch-audio.js'),
  bundle: true, minify: true, format: 'iife', globalName: 'ScratchAudio', platform: 'browser',
  legalComments: 'none', logLevel: 'error', allowOverwrite: true,
  alias: { events: join(adir, 'package', 'node_modules', 'events', 'events.js') },
});
console.log('bundled scratch-audio.js');

writeFileSync(join(out, 'NOTICE.txt'), `This app bundles the Scratch engine (scratch-vm, scratch-render, scratch-svg-renderer, scratch-storage, scratch-audio),\nlicensed under AGPL-3.0-only. Source: https://github.com/scratchfoundation (see each package on npm for exact versions) and\nhttps://github.com/rimsky-yamatov/apkatch for the build tooling and player glue.\nScratch is a project of the Scratch Foundation. This app is not affiliated with or endorsed by it.\n`);

// Player files (HTML shell + glue).
for (const f of ['index.html', 'player.js', 'player.css']) copyFileSync(join(root, 'player', f), join(out, f));
const list = (d, pre = '') => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? list(join(d, e.name), pre + e.name + '/') : [pre + e.name]);
writeFileSync(join(out, 'manifest.json'), JSON.stringify(list(out).filter((f) => f !== 'manifest.json').sort()));
console.log('runtime ready:', out);
