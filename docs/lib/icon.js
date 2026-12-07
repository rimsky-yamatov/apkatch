// Browser-only: turns one picture into every launcher icon size (legacy + adaptive layers).
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const canvasFor = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
const toPng = (c) => new Promise((res) => c.toBlob((b) => b.arrayBuffer().then((a) => res(new Uint8Array(a))), 'image/png'));

function pathFor(ctx, shape, n) {
  ctx.beginPath();
  if (shape === 'circle') ctx.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2);
  else if (shape === 'rounded') ctx.roundRect(0, 0, n, n, n * 0.22);
  else ctx.rect(0, 0, n, n);
}
function drawFit(ctx, img, n, scale) { // contain, centered
  const k = Math.min(n / img.width, n / img.height) * scale;
  const w = img.width * k, h = img.height * k;
  ctx.drawImage(img, (n - w) / 2, (n - h) / 2, w, h);
}

/** opts: { shape:'rounded'|'circle'|'square', background:'#rrggbb'|'transparent', padding:0..40 (%) } */
export function drawLegacy(img, n, o) {
  const c = canvasFor(n), ctx = c.getContext('2d');
  pathFor(ctx, o.shape, n); ctx.save(); ctx.clip();
  if (o.background !== 'transparent') { ctx.fillStyle = o.background; ctx.fillRect(0, 0, n, n); }
  drawFit(ctx, img, n, 1 - o.padding / 100 * 2);
  ctx.restore();
  return c;
}
export function drawForeground(img, n, o) { // adaptive foreground: art lives in the 66/108 safe zone
  const c = canvasFor(n), ctx = c.getContext('2d');
  const safe = n * 66 / 108, off = (n - safe) / 2;
  ctx.save(); ctx.translate(off, off); drawFit(ctx, img, safe, 1 - o.padding / 100 * 2 + 0.0); ctx.restore();
  return c;
}
export function drawBackground(n, o) {
  const c = canvasFor(n), ctx = c.getContext('2d');
  ctx.fillStyle = o.background === 'transparent' ? '#ffffff' : o.background; ctx.fillRect(0, 0, n, n);
  return c;
}

/** Returns { icons: {path: Uint8Array}, splash: Uint8Array } */
export async function makeIcons(img, o) {
  const icons = {};
  for (const [d, m] of Object.entries(DENS)) {
    const base = `res/mipmap-${d}-v4/`;
    icons[base + 'ic_launcher.png'] = await toPng(drawLegacy(img, Math.round(48 * m), o));
    icons[base + 'ic_launcher_foreground.png'] = await toPng(drawForeground(img, Math.round(108 * m), o));
    icons[base + 'ic_launcher_background.png'] = await toPng(drawBackground(Math.round(108 * m), o));
  }
  return { icons, splash: await toPng(drawLegacy(img, 192, { ...o, shape: 'square', background: 'transparent' })) };
}

export async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 10000); }
}
