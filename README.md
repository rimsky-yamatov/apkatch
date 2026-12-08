# apkatch

Scratch (`.sb3` / `.sb2` / `.sb`) → signed Android **`.apk`**, built entirely in your browser.
No server, no upload: the page assembles the APK locally and hands you one `.apk` file.

**Live site:** https://rimsky-yamatov.github.io/apkatch/ (GitHub Pages, served from `docs/`)

## What you can set
- App name, package name, version name/code, min/target SDK
- **Launcher icon** from any picture: legacy shapes (rounded / circle / square), background color, padding, plus Android 8+ adaptive icon layers
- Orientation, fullscreen, keep-screen-on, back-button behavior, frame rate (30/60), frame interpolation, turbo mode, high-resolution rendering, clone/fencing limit removal, stage fit, letterbox color, auto-start or tap-to-start, cloud variables saved on the device (high scores), tap-screen-as-key
- **On-screen controls** (D-pad, Space, A/B, WASD, custom `label:key` buttons) so keyboard games work on phones; touch is mapped to the Scratch mouse
- Permissions: internet, microphone (loudness), camera (video sensing), vibration — auto-suggested from the project
- **Signing key** kept in your browser, exportable/importable, so you can ship updates

## Compatibility
- Scratch 3 (`.sb3`), Scratch 2 (`.sb2`), Scratch 1.x (`.sb`) and bare `project.json` are loaded by the Scaffolding engine.
- Android 5.0+ (API 21+). Pure-Java WebView host, so it runs on every CPU architecture.
- APKs carry v1 (JAR) and v2 signatures, 4-byte-aligned stored entries, and target SDK 33 by default.
- Not supported: custom (unsandboxed) extensions loaded from URLs, hardware extensions (micro:bit, EV3, BOOST, WeDo, Go Direct), Scratch-mod-only blocks/extensions, online cloud variables (they behave like normal variables). The builder warns about these.

## How it works
`docs/template/template.apk` (built from `android/`) contains `classes.dex` (a WebView host `MainActivity`), `resources.arsc` and default icons.
In the browser, `docs/lib/` generates a binary `AndroidManifest.xml`, replaces icons, writes `config.json`, bundles the player (`docs/runtime/`) and your project into `assets/`, then signs with WebCrypto (self-signed RSA-2048, v1 + v2).
The player is the **TurboWarp Scaffolding** engine (pinned `@turbowarp/packager` 3.14.0): a Scratch VM with a compiler (much faster than the stock interpreter), 30/60 fps, optional interpolation, optimized touch/mouse/keyboard input, sprite dragging, ask prompt and variable/list monitors.

```
android/        Java host app + template build script
player/         HTML/JS glue that runs the Scaffolding engine inside the APK
tools/          runtime bundler (npm → docs/runtime), default icon generator
docs/           the website (GitHub Pages) and the shared build library (docs/lib)
cli/apkatch.mjs command-line builder (same library)
tests/          integration test using apksigner / aapt / zipalign
```

## Publish on GitHub Pages
1. Push this repository to `rimsky-yamatov/apkatch`.
2. Settings → Pages → *Deploy from a branch* → `main` / `/docs`.

## Develop
```sh
npm install
npm run build:runtime     # fetch the pinned Scaffolding build from npm → docs/runtime
npm run build:template    # needs javac, aapt, dx, android-23.jar (Ubuntu: aapt dalvik-exchange libandroid-23-java)
npm test                  # builds an APK and verifies it with apksigner/aapt/zipalign
npm run test:browser      # drives the builder UI in headless Chromium and builds an APK
node tests/browser-player.mjs <dir>   # runs an unpacked APK's assets/www in headless Chromium
node cli/apkatch.mjs game.sb3 -o game.apk --name "My Game" --package com.me.game --gamepad arrows
```

## Notes
- Self-signed apps show a Play Protect warning on install; allow installing from unknown sources.
- Keep your exported key file: apps can only be updated with the same key and package name.
- The APK structure is verified with Android SDK tools, and the player + builder UI are exercised in headless Chromium (WebGL via SwiftShader). Behavior on a phone still depends on the device's WebView.
- If an old build misbehaves, rebuild after hard-reloading the site: the splash screen's small footer shows which apkatch version made the APK.

## Licenses
- apkatch's own code: MIT (`LICENSE`).
- The bundled player is the TurboWarp Scaffolding build from `@turbowarp/packager` (a modified Scratch engine plus other open-source components, licenses listed in `docs/runtime/scaffolding.js.LICENSE.txt`). It is copied into `docs/runtime/` and into every APK you build, together with `NOTICE.txt`.
  The Scratch/TurboWarp engine code is copyleft (GPL/AGPL family): if you distribute APKs you must make the corresponding source available — see https://github.com/TurboWarp and https://github.com/scratchfoundation, and check the exact license terms yourself. Scratch is a project of the Scratch Foundation and TurboWarp is a separate project; apkatch is not affiliated with either.
