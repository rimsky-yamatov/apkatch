import { buildApk, DEFAULTS, VERSION } from './lib/apk.js';
import { generateKeystore, loadKeystore, sha256 } from './lib/sign.js';
import { inspectProject } from './lib/project.js';
import { makeIcons, loadImage, drawLegacy } from './lib/icon.js';

const $ = (id) => document.getElementById(id);

// ---------- i18n ----------
const I = {
  ja: {
    lead: 'ScratchのプロジェクトをAndroidアプリ(.apk)に。変換はすべてこのブラウザの中で行われ、ファイルは外部に送信されません。',
    s1: '1. プロジェクト', drop: '.sb3 / .sb2 / .sb を選択またはドロップ', dropHint: 'Scratch 3・2・1.x に対応', s2: '2. アプリ情報', appName: 'アプリ名', pkg: 'パッケージ名', verName: 'バージョン名', verCode: 'バージョンコード',
    verHint: '更新版を配るときは、パッケージ名と署名キーを同じにしてバージョンコードを増やしてください。',
    s3: '3. アイコン', iconFile: '画像（正方形がおすすめ）', shape: '形（旧Android用）', shRounded: '角丸', shCircle: '丸', shSquare: '四角', iconBg: '背景色', iconPad: '余白',
    iconHint: 'Android 8以降は背景と前景が分かれたアダプティブアイコンになり、ランチャーの形に切り抜かれます。画像未選択なら標準アイコンを使います。',
    s4: '4. 動作', orient: '画面の向き', oLand: '横', oPort: '縦', oAuto: '自動回転', fps: 'フレームレート', fit: 'ステージの表示', fitContain: '比率を保って拡大', fitInt: '整数倍で拡大', fitStretch: '画面いっぱいに引き伸ばし', bg: '余白の背景色',
    back: '戻るボタン', bkConfirm: '確認してから終了', bkExit: 'すぐ終了', bkIgnore: '何もしない', start: '開始方法', stTap: 'タップで開始', stAuto: '自動で開始（おすすめ）',
    fullscreen: '全画面(ステータスバーを隠す)', keepOn: '画面を消灯させない', turbo: 'ターボモード', hqPen: '高解像度で描画（きれいだが重い）', monitors: '変数モニターを表示',
    s5: '5. 画面コントローラー', gamepad: 'プリセット', gpNone: 'なし', gpArrows: '十字キー + スペース', gpArrowsAB: '十字キー + A/B', gpWasd: 'WASD + スペース', gpSide: '十字キーの位置', gpLeft: '左', gpRight: '右',
    gpExtra: '追加ボタン (表示名:キー をカンマ区切り)', gpHint: 'キーボード操作のゲームをスマホで遊べるようにします。キー名は a, z, Enter, space など。',
    s6: '6. 権限と詳細', pInternet: 'インターネット', pMic: 'マイク（音量センサー）', pCamera: 'カメラ（ビデオ検出）', pVibrate: 'バイブレーション', adv: '詳細設定', minSdk: '対応する最低Android', targetSdk: '対象Android', tapText: '開始画面の文言', debug: 'デバッグ版（chrome://inspect で調査可能）',
    s7: '7. 署名キー', keyHint: 'アプリの更新には前回と同じキーが必要です。キーはこのブラウザにだけ保存されます。書き出して必ずバックアップしてください。', keyExport: 'キーを書き出す', keyImport: 'キーを読み込む', keyNew: '新しいキーを作る',
    interp: 'フレーム補間（60fpsで滑らかに見せる）', cloudLocal: 'クラウド変数を端末に保存（ハイスコア用）', unlimited: 'クローン数・フェンスの制限を外す', tapKey: '画面タップをキーに割り当て', tkNone: 'なし', tkSpace: 'スペース', tkUp: '上矢印',
    build: 'APKを作る', tag: 'Scratch → APK', r1: 'プロジェクト', r2: 'アプリ', r3: 'アイコン', r4: '動作', r5: '操作', r6: '権限', r7: '署名',
    foot: 'MIT License / プレイヤーは TurboWarp Scaffolding', needProject: 'プロジェクトを選んでください。',
  },
  en: {
    lead: 'Turn a Scratch project into an Android app (.apk). Everything happens in this browser tab; your files are never uploaded.',
    s1: '1. Project', drop: 'Choose or drop a .sb3 / .sb2 / .sb file', dropHint: 'Scratch 3, 2 and 1.x are supported', s2: '2. App info', appName: 'App name', pkg: 'Package name', verName: 'Version name', verCode: 'Version code',
    verHint: 'To ship an update, keep the package name and signing key and raise the version code.',
    s3: '3. Icon', iconFile: 'Picture (square works best)', shape: 'Shape (older Android)', shRounded: 'Rounded', shCircle: 'Circle', shSquare: 'Square', iconBg: 'Background', iconPad: 'Padding',
    iconHint: 'Android 8+ gets an adaptive icon (separate background and foreground) that the launcher masks. Without a picture the default icon is used.',
    s4: '4. Behavior', orient: 'Orientation', oLand: 'Landscape', oPort: 'Portrait', oAuto: 'Auto-rotate', fps: 'Frame rate', fit: 'Stage fit', fitContain: 'Scale, keep ratio', fitInt: 'Integer scale', fitStretch: 'Stretch to screen', bg: 'Letterbox color',
    back: 'Back button', bkConfirm: 'Ask, then exit', bkExit: 'Exit immediately', bkIgnore: 'Do nothing', start: 'Start', stTap: 'Tap to start', stAuto: 'Start automatically (recommended)',
    fullscreen: 'Fullscreen (hide status bar)', keepOn: 'Keep screen on', turbo: 'Turbo mode', hqPen: 'High-resolution rendering (sharper, slower)', monitors: 'Show variable monitors',
    s5: '5. On-screen controls', gamepad: 'Preset', gpNone: 'None', gpArrows: 'D-pad + Space', gpArrowsAB: 'D-pad + A/B', gpWasd: 'WASD + Space', gpSide: 'D-pad side', gpLeft: 'Left', gpRight: 'Right',
    gpExtra: 'Extra buttons (label:key, comma separated)', gpHint: 'Makes keyboard games playable on a phone. Keys: a, z, Enter, space…',
    s6: '6. Permissions & advanced', pInternet: 'Internet', pMic: 'Microphone (loudness)', pCamera: 'Camera (video sensing)', pVibrate: 'Vibration', adv: 'Advanced', minSdk: 'Minimum Android', targetSdk: 'Target Android', tapText: 'Start screen text', debug: 'Debug build (inspect via chrome://inspect)',
    s7: '7. Signing key', keyHint: 'Updates must be signed with the same key. The key lives only in this browser — export it and keep a backup.', keyExport: 'Export key', keyImport: 'Import key', keyNew: 'Create new key',
    interp: 'Frame interpolation (looks smoother at 30 fps)', cloudLocal: 'Save cloud variables on device (high scores)', unlimited: 'Remove clone / fencing limits', tapKey: 'Tap screen = key', tkNone: 'None', tkSpace: 'Space', tkUp: 'Up arrow',
    build: 'Build APK', tag: 'Scratch → APK', r1: 'Project', r2: 'App', r3: 'Icon', r4: 'Behavior', r5: 'Controls', r6: 'Permissions', r7: 'Key',
    foot: 'MIT License · player: TurboWarp Scaffolding', needProject: 'Choose a project first.',
  },
};
let lang = localStorage.getItem('apkatch.lang') || ((navigator.language || '').startsWith('ja') ? 'ja' : 'en');
const t = (k) => I[lang][k] ?? I.en[k] ?? k;
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  $('langBtn').textContent = lang === 'ja' ? 'EN' : '日本語';
  if (!project) { $('dropTitle').textContent = t('drop'); $('dropInfo').textContent = t('dropHint'); }
  updateKeyInfo();
}
$('langBtn').onclick = () => { lang = lang === 'ja' ? 'en' : 'ja'; localStorage.setItem('apkatch.lang', lang); applyLang(); };

// ---------- project ----------
let project = null, info = null, fileName = '';
async function setProject(file) {
  if (!file) return;
  project = new Uint8Array(await file.arrayBuffer()); fileName = file.name; info = inspectProject(project, file.name);
  $('drop').classList.add('has'); $('dropTitle').textContent = file.name;
  $('dropInfo').textContent = `${info.format} · ${info.sprites} sprite(s) · ${(project.length / 1024).toFixed(0)} KB`;
  const w = $('warnings'); w.innerHTML = ''; info.warnings.forEach((m) => { const li = document.createElement('li'); li.textContent = m; w.appendChild(li); }); w.hidden = !info.warnings.length;
  if (!$('appName').dataset.touched && info.title) { $('appName').value = info.title; suggestPackage(); }
  if (info.needs.network) $('pInternet').checked = true;
  if (info.needs.microphone) $('pMic').checked = true;
  if (info.needs.camera) $('pCamera').checked = true;
  setBusy(false); $('download').hidden = true; $('after').hidden = true;
}
$('projectFile').onchange = (e) => setProject(e.target.files[0]);
const drop = $('drop');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); setProject(e.dataTransfer.files[0]); });
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('projectFile').click(); } });

const slug = (s) => (s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '') || 'game').replace(/^[0-9]+/, 'g$&').slice(0, 24);
function suggestPackage() { if (!$('packageName').dataset.touched) $('packageName').value = 'dev.apkatch.' + slug($('appName').value); }
$('appName').addEventListener('input', () => { $('appName').dataset.touched = 1; suggestPackage(); });
$('packageName').addEventListener('input', () => { $('packageName').dataset.touched = 1; });

// ---------- icon ----------
let iconImg = null;
function drawPreviews() {
  const o = iconOpts();
  const a = $('pv3').getContext('2d'), b = $('pv4').getContext('2d'), c = $('pv1').getContext('2d');
  $('pvName').textContent = $('appName').value; $('stage').style.background = $('background').value;
  c.clearRect(0, 0, 96, 96); if (src0()) c.drawImage(drawLegacy(src0(), 96, o), 0, 0);
  [a, b].forEach((c) => c.clearRect(0, 0, 96, 96));
  const src = iconImg || defaultIcon;
  if (!src) return;
  a.drawImage(drawLegacy(src, 96, o), 0, 0);
  b.drawImage(drawLegacy(src, 96, { ...o, shape: 'circle' }), 0, 0);
}
const src0 = () => iconImg || defaultIcon;
const iconOpts = () => ({ shape: $('iconShape').value, background: $('iconBg').value, padding: +$('iconPad').value });
let defaultIcon = null;
{ const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><path d="M42 10h12l32 76H68L48 36 28 86H10z" fill="#fff"/></svg>'); i.decode().then(() => { defaultIcon = i; drawPreviews(); }); }
$('iconFile').onchange = async (e) => { iconImg = e.target.files[0] ? await loadImage(e.target.files[0]) : null; drawPreviews(); };
$('appName').addEventListener('input', drawPreviews); $('background').addEventListener('input', drawPreviews);
['iconShape', 'iconBg', 'iconPad'].forEach((id) => $(id).addEventListener('input', drawPreviews));

// ---------- keystore ----------
const KS = 'apkatch.keystore.v1';
async function fingerprint(ks) { const h = await sha256(Uint8Array.from(atob(ks.cert), (c) => c.charCodeAt(0))); return [...h.slice(0, 8)].map((x) => x.toString(16).padStart(2, '0')).join(':'); }
async function updateKeyInfo() {
  const raw = localStorage.getItem(KS);
  $('keyInfo').textContent = raw ? (lang === 'ja' ? '保存済みのキー: ' : 'Stored key: ') + await fingerprint(JSON.parse(raw)) : (lang === 'ja' ? '初回ビルド時に自動でキーを作成します。' : 'A key is created on your first build.');
}
async function getKeystore() {
  let raw = localStorage.getItem(KS);
  if (!raw) { raw = JSON.stringify(await generateKeystore($('appName').value || 'apkatch')); localStorage.setItem(KS, raw); updateKeyInfo(); }
  return JSON.parse(raw);
}
function saveFile(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
$('keyExport').onclick = async () => saveFile('apkatch-keystore.json', new Blob([JSON.stringify(await getKeystore())], { type: 'application/json' }));
$('keyImport').onchange = async (e) => {
  try { const j = JSON.parse(await e.target.files[0].text()); if (!j.pkcs8 || !j.cert) throw 0; await loadKeystore(j); localStorage.setItem(KS, JSON.stringify(j)); updateKeyInfo(); setStatus('OK'); }
  catch { setStatus('Invalid key file', true); }
};
$('keyNew').onclick = async () => { if (confirm(lang === 'ja' ? '新しいキーで署名したAPKは、古いキーのアプリに上書きインストールできません。続けますか？' : 'APKs signed with a new key cannot update apps signed with the old one. Continue?')) { localStorage.removeItem(KS); await getKeystore(); } };

// ---------- build ----------
function setStatus(m, err) { const s = $('status'); s.textContent = m; s.classList.toggle('err', !!err); }
const cache = {};
async function fetchBytes(url) { if (!cache[url]) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error('Cannot load ' + url); cache[url] = new Uint8Array(await r.arrayBuffer()); } return cache[url]; }
function parseExtra(s) { return s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [l, ...k] = x.split(':'); const key = (k.join(':') || l).trim(); return { label: l.trim(), key: key.toLowerCase() === 'space' ? ' ' : key }; }); }

function options() {
  return {
    appName: $('appName').value.trim(), packageName: $('packageName').value.trim(), versionName: $('versionName').value.trim() || '1.0', versionCode: +$('versionCode').value,
    minSdk: +$('minSdk').value, targetSdk: +$('targetSdk').value, orientation: $('orientation').value, fps: +$('fps').value, fit: $('fit').value, background: $('background').value,
    backButton: $('backButton').value, autoStart: $('autoStart').value, fullscreen: $('fullscreen').checked, keepScreenOn: $('keepScreenOn').checked, turbo: $('turbo').checked,
    highQualityPen: $('highQualityPen').checked, interpolation: $('interpolation').checked, cloudLocal: $('cloudLocal').checked, unlimited: $('unlimited').checked, tapKey: $('tapKey').value, showMonitors: $('showMonitors').checked, tapText: $('tapText').value, debug: $('debug').checked,
    permissions: { internet: $('pInternet').checked, microphone: $('pMic').checked, camera: $('pCamera').checked, vibrate: $('pVibrate').checked },
    gamepad: { ...DEFAULTS.gamepad, preset: $('gpPreset').value, side: $('gpSide').value, extra: parseExtra($('gpExtra').value) },
  };
}

const setBusy = (b) => { $('build').disabled = b || !project; $('build2').disabled = b || !project; };
const runBuild = async () => {
  if (!project) { setStatus(t('needProject'), true); return; }
  setBusy(true); $('download').hidden = true; $('after').hidden = true; setStatus('…');
  try {
    const RUNTIME = await (await fetch('runtime/manifest.json', { cache: 'no-cache' })).json();
    const [template, ...files] = await Promise.all([fetchBytes('template/template.apk'), ...RUNTIME.map((f) => fetchBytes('runtime/' + f))]);
    const runtime = Object.fromEntries(RUNTIME.map((f, i) => [f, files[i]]));
    let icons = {}, splash = null;
    if (iconImg) { setStatus('Icons'); ({ icons, splash } = await makeIcons(iconImg, iconOpts())); }
    const keystore = await loadKeystore(await getKeystore());
    const opts = options();
    const apk = await buildApk({ template, project, runtime, options: opts, icons, splash, keystore, onProgress: (m) => setStatus(m + '…') });
    const name = `${slug(opts.appName)}-${opts.versionName}.apk`;
    const a = $('download'); URL.revokeObjectURL(a.href); a.href = URL.createObjectURL(new Blob([apk], { type: 'application/vnd.android.package-archive' })); a.download = name;
    a.textContent = `⬇ ${name} (${(apk.length / 1048576).toFixed(1)} MB)`; a.hidden = false;
    setStatus((lang === 'ja' ? '完成しました。' : 'Done.') + ` (apkatch ${VERSION})`);
    const steps = lang === 'ja'
      ? ['APKをAndroid端末に転送（またはこのページを端末で開いてダウンロード）', '「提供元不明のアプリ」のインストールを許可', 'APKをタップしてインストール。Play Protectの警告は自己署名のため出ることがあります']
      : ['Copy the APK to your Android device (or open this page there and download)', 'Allow installing from unknown sources', 'Tap the APK to install. Play Protect may warn because the app is self-signed'];
    const ol = $('after'); ol.innerHTML = ''; steps.forEach((s) => { const li = document.createElement('li'); li.textContent = s; ol.appendChild(li); }); ol.hidden = false;
  } catch (e) { console.error(e); setStatus(e.message, true); }
  finally { setBusy(false); $('stage').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
};
$('build').onclick = runBuild; $('build2').onclick = runBuild;

applyLang(); drawPreviews();
