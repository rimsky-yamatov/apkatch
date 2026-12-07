/* apkatch player: runs a Scratch project (.sb3/.sb2/.sb) with scratch-vm inside the APK's WebView. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var cfg = {};
  var vm, renderer, audio, canvas = $('stage'), box = $('box');
  var SW = 480, SH = 360;
  var native = window.ApkatchNative || {};

  // UMD bundles differ: some export the class itself, some a namespace object ({ ScratchStorage }, { default }).
  function ctor(ns, names, label) {
    if (typeof ns === 'function') return ns;
    if (ns) {
      for (var i = 0; i < names.length; i++) if (typeof ns[names[i]] === 'function') return ns[names[i]];
      if (ns.default && typeof ns.default === 'function') return ns.default;
    }
    throw new Error(label + ' not found in bundle (' + (ns ? Object.keys(ns).slice(0, 8).join(',') : typeof ns) + ')');
  }

  function setMsg(t) { $('splashmsg').textContent = t; }
  function setBar(p) { $('bar').firstChild.style.width = Math.round(p * 100) + '%'; }
  function fail(e) {
    console.error(e && e.stack || e);
    setMsg('Error: ' + (e && e.message || e));
    $('splash').classList.remove('ready');
    $('bar').style.display = 'none';
  }

  // ---------- layout ----------
  function layout() {
    var W = window.innerWidth, H = window.innerHeight, w, h;
    if (cfg.fit === 'stretch') { w = W; h = H; }
    else {
      var k = Math.min(W / SW, H / SH);
      if (cfg.fit === 'integer' && k >= 1) k = Math.floor(k);
      w = Math.floor(SW * k); h = Math.floor(SH * k);
    }
    box.style.width = w + 'px'; box.style.height = h + 'px';
    var dpr = Math.min(window.devicePixelRatio || 1, cfg.maxPixelRatio || 2);
    if (renderer) renderer.resize(Math.round(w * dpr), Math.round(h * dpr));
    $('monitors').style.transform = 'scale(' + (w / SW) + ',' + (h / SH) + ')';
  }

  // ---------- input ----------
  function key(k, down) { if (vm) vm.postIOData('keyboard', { key: k, isDown: down }); }
  window.__apkatchKey = function (k) { key(k, true); setTimeout(function () { key(k, false); }, 60); };
  window.__apkatchPause = function (p) {
    try { var ctx = audio && audio.audioContext; if (ctx) (p ? ctx.suspend() : ctx.resume()); } catch (e) {}
  };

  function bindInput() {
    function mouse(e, down) {
      var r = canvas.getBoundingClientRect();
      var d = { x: e.clientX - r.left, y: e.clientY - r.top, canvasWidth: r.width, canvasHeight: r.height };
      if (down !== undefined) d.isDown = down;
      vm.postIOData('mouse', d);
    }
    canvas.addEventListener('pointermove', function (e) { mouse(e); });
    canvas.addEventListener('pointerdown', function (e) { try { canvas.setPointerCapture(e.pointerId); } catch (x) {} mouse(e, true); e.preventDefault(); });
    canvas.addEventListener('pointerup', function (e) { mouse(e, false); });
    canvas.addEventListener('pointercancel', function (e) { mouse(e, false); });
    document.addEventListener('keydown', function (e) {
      if (/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) return;
      key(e.key, true); if (e.key !== 'F5') e.preventDefault();
    });
    document.addEventListener('keyup', function (e) {
      if (/INPUT|TEXTAREA/.test((e.target || {}).tagName || '')) return;
      key(e.key, false);
    });
  }

  // ---------- on-screen controls ----------
  function buildPad() {
    var pad = $('pad'), g = cfg.gamepad;
    if (!g || !g.controls || !g.controls.length) return;
    pad.hidden = false;
    document.documentElement.style.setProperty('--padopacity', g.opacity == null ? .55 : g.opacity);
    var held = {};
    function hold(el, keys) {
      var ids = {};
      function press(e) { e.preventDefault(); ids[e.pointerId] = 1; el.classList.add('on'); keys.forEach(function (k) { if (!held[k]) { held[k] = 0; } if (held[k]++ === 0) key(k, true); }); if (g.haptics && native.vibrate) native.vibrate(8); }
      function rel(e) { if (!ids[e.pointerId]) return; delete ids[e.pointerId]; if (Object.keys(ids).length) return; el.classList.remove('on'); keys.forEach(function (k) { if (--held[k] === 0) key(k, false); }); }
      el.addEventListener('pointerdown', press);
      el.addEventListener('pointerup', rel); el.addEventListener('pointercancel', rel); el.addEventListener('lostpointercapture', rel);
    }
    var side = g.side === 'swap';
    g.controls.forEach(function (c, i) {
      var el = document.createElement('div');
      if (c.type === 'dpad') {
        el.className = 'ctl dpad';
        [['u', c.up, '▲'], ['d', c.down, '▼'], ['l', c.left, '◀'], ['r', c.right, '▶']].forEach(function (a) {
          if (!a[1]) return;
          var b = document.createElement('div'); b.className = 'dp ' + a[0]; b.textContent = a[2]; el.appendChild(b); hold(b, [a[1]]);
        });
        el.style[side ? 'right' : 'left'] = '16px'; el.style.bottom = '16px';
      } else {
        el.className = 'ctl btn'; el.textContent = c.label || c.key; hold(el, [c.key]);
        var n = c.slot != null ? c.slot : i;
        el.style[side ? 'left' : 'right'] = (16 + (n % 3) * 72) + 'px';
        el.style.bottom = (16 + Math.floor(n / 3) * 72 + (n % 3 === 1 ? 36 : 0)) + 'px';
      }
      pad.appendChild(el);
    });
  }

  // ---------- ask & answer ----------
  function bindAsk() {
    var f = $('ask');
    vm.runtime.on('QUESTION', function (q) {
      if (typeof q === 'string' && q !== '') { $('askq').textContent = q; f.hidden = false; $('askin').value = ''; setTimeout(function () { $('askin').focus(); }, 50); }
      else { f.hidden = true; }
    });
    f.addEventListener('submit', function (e) { e.preventDefault(); var v = $('askin').value; f.hidden = true; $('askin').blur(); vm.runtime.emit('ANSWER', v); });
  }

  // ---------- monitors ----------
  var LABELS = { motion_xposition: 'x position', motion_yposition: 'y position', motion_direction: 'direction', looks_costumenumbername: 'costume', looks_backdropnumbername: 'backdrop', looks_size: 'size', sound_volume: 'volume', sensing_answer: 'answer', sensing_loudness: 'loudness', sensing_timer: 'timer', sensing_current: 'current', sensing_dayssince2000: 'days since 2000', sensing_username: 'username' };
  function bindMonitors() {
    var host = $('monitors'), els = {};
    if (cfg.showMonitors === false) return;
    vm.runtime.on('MONITORS_UPDATE', function (map) {
      var seen = {};
      map.forEach(function (m) {
        var d = m.toJS ? m.toJS() : m;
        seen[d.id] = 1;
        var el = els[d.id];
        if (!d.visible) { if (el) el.style.display = 'none'; return; }
        var isList = d.mode === 'list' || Array.isArray(d.value);
        if (!el) { el = els[d.id] = document.createElement('div'); host.appendChild(el); }
        el.style.display = '';
        var p = d.params || {};
        var label = p.VARIABLE || p.LIST || LABELS[d.opcode] || (d.opcode || '').split('_').pop();
        if (d.opcode === 'sensing_current') label = String(p.CURRENTMENU || '').toLowerCase();
        if (d.spriteName) label = d.spriteName + ': ' + label;
        el.className = 'mon ' + (isList ? 'list' : d.mode === 'large' ? 'large' : 'default');
        el.style.left = (d.x || 0) + 'px'; el.style.top = (d.y || 0) + 'px';
        if (isList) {
          el.style.width = (d.width || 100) + 'px'; el.style.height = (d.height || 120) + 'px';
          var items = Array.isArray(d.value) ? d.value : [];
          el.innerHTML = '';
          var b = document.createElement('b'); b.textContent = label; el.appendChild(b);
          var w = document.createElement('div'); w.className = 'items';
          items.slice(0, 60).forEach(function (v) { var q = document.createElement('p'); q.textContent = v; w.appendChild(q); });
          el.appendChild(w);
        } else {
          var val = d.value; if (typeof val === 'number') val = Math.round(val * 1e6) / 1e6;
          el.innerHTML = '';
          if (d.mode !== 'large') { var s = document.createElement('span'); s.textContent = label; el.appendChild(s); }
          var v = document.createElement('span'); v.className = 'v'; v.textContent = val; el.appendChild(v);
        }
      });
      Object.keys(els).forEach(function (id) { if (!seen[id]) { els[id].remove(); delete els[id]; } });
    });
  }

  // ---------- main ----------
  function start() {
    $('splash').hidden = true;
    try { if (audio && audio.audioContext) audio.audioContext.resume(); } catch (e) {}
    vm.start();
    vm.greenFlag();
  }

  function boot() {
    document.documentElement.style.setProperty('--bg', cfg.background || '#000');
    document.title = cfg.title || 'Scratch';
    $('splashver').textContent = (cfg.builtWith || 'apkatch') + ' · player r2';
    $('splashtitle').textContent = cfg.showSplashTitle === false ? '' : (cfg.title || '');
    if (cfg.splashImage) $('splashimg').style.backgroundImage = 'url(' + cfg.splashImage + ')'; else $('splashimg').style.display = 'none';
    layout();
    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', function () { setTimeout(layout, 120); });

    var VM = ctor(window.VirtualMachine, ['VirtualMachine'], 'VirtualMachine');
    vm = new VM();
    var storage = new (ctor(window.ScratchStorage, ['ScratchStorage'], 'ScratchStorage'))();
    vm.attachStorage(storage);
    renderer = new (ctor(window.ScratchRender, ['ScratchRender', 'RenderWebGL'], 'ScratchRender'))(canvas);
    vm.attachRenderer(renderer);
    var SR = window.ScratchSVGRenderer || {};
    vm.attachV2SVGAdapter(new (ctor(SR.SVGRenderer, [], 'SVGRenderer'))());
    vm.attachV2BitmapAdapter(new (ctor(SR.BitmapAdapter, [], 'BitmapAdapter'))());
    audio = new (ctor(window.ScratchAudio, ['AudioEngine'], 'ScratchAudio'))();
    vm.attachAudioEngine(audio);
    if (cfg.highQualityPen !== false && typeof renderer.setUseHighQualityRender === 'function') renderer.setUseHighQualityRender(true);
    vm.setCompatibilityMode(cfg.fps !== 60);
    if (cfg.turbo) vm.setTurboMode(true);
    layout();
    bindInput(); bindAsk(); bindMonitors(); buildPad();
    if (cfg.debug) window.vm = vm;

    setMsg('Loading project…'); setBar(.2);
    return fetch(cfg.projectFile || 'project.bin').then(function (r) {
      if (!r.ok) throw new Error('project file missing');
      return r.arrayBuffer();
    }).then(function (buf) {
      setBar(.6);
      var u8 = new Uint8Array(buf);
      var input = u8[0] === 0x7b ? new TextDecoder().decode(u8) : buf; // bare project.json
      return vm.loadProject(input);
    }).then(function () {
      setBar(1);
      layout();
      if (cfg.autoStart === 'auto') { start(); return; }
      setMsg(cfg.tapText || 'Tap to start');
      $('splash').classList.add('ready');
      $('splash').addEventListener('pointerup', start, { once: true });
    });
  }

  fetch('config.json').then(function (r) { return r.json(); }).catch(function () { return {}; })
    .then(function (c) { cfg = c; return boot(); }).catch(fail);
  window.addEventListener('error', function (e) { if (cfg.debug) setMsg(e.message); });
})();
