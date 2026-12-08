/* apkatch player r3: runs a Scratch project with the TurboWarp Scaffolding engine (compiler, 60 fps, optimized input) */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var cfg = {}, sc = null, native = window.ApkatchNative || {};

  function setMsg(t) { $('splashmsg').textContent = t; }
  function setBar(p) { $('bar').firstChild.style.width = Math.round(p * 100) + '%'; }
  function fail(e) {
    console.error(e && e.stack || e);
    setMsg('Error: ' + (e && e.message || e));
    $('splash').classList.remove('ready'); $('splash').hidden = false; $('bar').style.display = 'none';
  }

  // ---------- keyboard bridge (used by on-screen controls) ----------
  function key(k, down) { if (sc) sc.vm.postIOData('keyboard', { key: k, isDown: down }); }
  window.__apkatchKey = function (k) { key(k, true); setTimeout(function () { key(k, false); }, 60); };
  window.__apkatchPause = function (p) {
    try { var ctx = sc && sc.audioEngine && sc.audioEngine.audioContext; if (ctx) (p ? ctx.suspend() : ctx.resume()); } catch (e) {}
  };

  // ---------- on-screen controls ----------
  function buildPad() {
    var pad = $('pad'), g = cfg.gamepad;
    if (!g || !g.controls || !g.controls.length) return;
    pad.hidden = false;
    document.documentElement.style.setProperty('--padopacity', g.opacity == null ? .55 : g.opacity);
    var held = {};
    function hold(el, keys) {
      var ids = {};
      function press(e) {
        e.preventDefault(); ids[e.pointerId] = 1; el.classList.add('on');
        keys.forEach(function (k) { if ((held[k] = (held[k] || 0) + 1) === 1) key(k, true); });
        if (g.haptics && native.vibrate) native.vibrate(8);
      }
      function rel(e) {
        if (!ids[e.pointerId]) return; delete ids[e.pointerId];
        if (Object.keys(ids).length) return; el.classList.remove('on');
        keys.forEach(function (k) { if (--held[k] === 0) key(k, false); });
      }
      el.addEventListener('pointerdown', press);
      el.addEventListener('pointerup', rel); el.addEventListener('pointercancel', rel); el.addEventListener('lostpointercapture', rel);
    }
    var swap = g.side === 'swap';
    g.controls.forEach(function (c, i) {
      var el = document.createElement('div');
      if (c.type === 'dpad') {
        el.className = 'ctl dpad';
        [['u', c.up, '▲'], ['d', c.down, '▼'], ['l', c.left, '◀'], ['r', c.right, '▶']].forEach(function (a) {
          if (!a[1]) return;
          var b = document.createElement('div'); b.className = 'dp ' + a[0]; b.textContent = a[2]; el.appendChild(b); hold(b, [a[1]]);
        });
        el.style[swap ? 'right' : 'left'] = '16px'; el.style.bottom = '16px';
      } else {
        el.className = 'ctl btn'; el.textContent = c.label || c.key; hold(el, [c.key]);
        var n = c.slot != null ? c.slot : i;
        el.style[swap ? 'left' : 'right'] = (16 + (n % 3) * 72) + 'px';
        el.style.bottom = (16 + Math.floor(n / 3) * 72 + (n % 3 === 1 ? 36 : 0)) + 'px';
      }
      pad.appendChild(el);
    });
  }

  // ---------- "tap anywhere = key" ----------
  function bindTapKey() {
    var k = cfg.tapKey; if (!k) return;
    var root = $('project'), ids = {}, n = 0;
    root.addEventListener('pointerdown', function (e) { if (ids[e.pointerId]) return; ids[e.pointerId] = 1; if (++n === 1) key(k, true); }, true);
    function up(e) { if (!ids[e.pointerId]) return; delete ids[e.pointerId]; if (--n === 0) key(k, false); }
    root.addEventListener('pointerup', up, true); root.addEventListener('pointercancel', up, true);
  }

  // ---------- main ----------
  var started = false;
  function start() {
    if (started) return; started = true;
    $('splash').hidden = true;
    try { var ctx = sc.audioEngine && sc.audioEngine.audioContext; if (ctx && ctx.state === 'suspended') ctx.resume(); } catch (e) {}
    sc.start();
  }

  function boot() {
    var S = window.Scaffolding;
    if (!S || !S.Scaffolding) throw new Error('Scaffolding engine is missing');
    document.documentElement.style.setProperty('--bg', cfg.background || '#000');
    document.title = cfg.title || 'Scratch';
    $('splashver').textContent = (cfg.builtWith || 'apkatch') + ' · player r3';
    $('splashtitle').textContent = cfg.showSplashTitle === false ? '' : (cfg.title || '');
    if (cfg.splashImage) $('splashimg').style.backgroundImage = 'url(' + cfg.splashImage + ')'; else $('splashimg').style.display = 'none';
    if (cfg.showMonitors === false) $('project').classList.add('nomon');

    sc = new S.Scaffolding();
    sc.width = 480; sc.height = 360;
    sc.resizeMode = cfg.fit === 'stretch' ? 'stretch' : 'preserve-ratio';
    sc.editableLists = false;
    sc.setup();
    sc.appendTo($('project'));
    sc.setAccentColor('#4c97ff');
    var vm = sc.vm;
    vm.setFramerate(cfg.fps === 60 ? 60 : 30);
    vm.setInterpolation(!!cfg.interpolation);
    if (cfg.turbo) vm.setTurboMode(true);
    if (cfg.unlimited) vm.setRuntimeOptions({ fencing: false, miscLimits: false, maxClones: Infinity });
    if (sc.renderer && sc.renderer.setUseHighQualityRender) sc.renderer.setUseHighQualityRender(!!cfg.highQualityPen);
    if (cfg.cloudLocal !== false) sc.addCloudProvider(new S.Cloud.LocalStorageProvider('apkatch:' + (cfg.storageKey || cfg.title || 'app')));
    if (cfg.debug) { window.scaffolding = sc; window.vm = vm; }
    buildPad(); bindTapKey();
    sc.storage.onprogress = function (total, loaded) { if (total) setBar(.5 + .5 * loaded / total); };

    setMsg('Loading project…'); setBar(.2);
    return fetch(cfg.projectFile || 'project.bin').then(function (r) {
      if (!r.ok) throw new Error('project file missing');
      return r.arrayBuffer();
    }).then(function (buf) {
      setBar(.5);
      return sc.loadProject(buf);
    }).then(function () {
      setBar(1);
      if (cfg.autoStart !== 'tap') { start(); return; }
      setMsg(cfg.tapText || 'Tap to start');
      $('splash').classList.add('ready');
      ['pointerdown', 'touchend', 'click', 'keydown'].forEach(function (ev) { $('splash').addEventListener(ev, start); document.addEventListener(ev, function () { if ($('splash').classList.contains('ready')) start(); }, { once: true }); });
    });
  }

  fetch('config.json').then(function (r) { return r.json(); }).catch(function () { return {}; })
    .then(function (c) { cfg = c; return boot(); }).catch(fail);
  window.addEventListener('error', function (e) { if (cfg.debug) setMsg(e.message); });
})();
