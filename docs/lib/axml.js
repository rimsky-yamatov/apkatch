// Generates Android binary XML (AndroidManifest.xml) from a small element tree.
export const ANDROID_NS = 'http://schemas.android.com/apk/res/android';
export const RES = {
  theme: 0x01010000, label: 0x01010001, icon: 0x01010002, name: 0x01010003, debuggable: 0x0101000f, exported: 0x01010010,
  screenOrientation: 0x0101001e, configChanges: 0x0101001f, windowSoftInputMode: 0x0101022b, minSdkVersion: 0x0101020c,
  versionCode: 0x0101021b, versionName: 0x0101021c, targetSdkVersion: 0x01010270, allowBackup: 0x01010280, glEsVersion: 0x01010281,
  required: 0x0101028e, hardwareAccelerated: 0x010102d3, usesCleartextTraffic: 0x010104ec, resizeableActivity: 0x0101040d,
};
export const T = { ref: 0x01, str: 0x03, dec: 0x10, hex: 0x11, bool: 0x12 };

/** el = { name, attrs:[{ name, res?:id, ns?:true, type, value }], children:[el] } */
export function buildAxml(root) {
  const attrOf = (a) => ({ ...a, resId: a.ns ? RES[a.name] : undefined });
  const withRes = new Map(); // attr name -> id (android attrs only)
  const walk = (e, f) => { f(e); (e.children || []).forEach((c) => walk(c, f)); };
  walk(root, (e) => (e.attrs || []).forEach((a) => { if (a.ns) { if (!(a.name in RES)) throw new Error('unknown android attr ' + a.name); withRes.set(a.name, RES[a.name]); } }));
  const resNames = [...withRes.keys()].sort((x, y) => withRes.get(x) - withRes.get(y));
  const pool = []; const idx = new Map();
  const S = (s) => { if (!idx.has(s)) { idx.set(s, pool.length); pool.push(s); } return idx.get(s); };
  resNames.forEach(S);
  const prefix = S('android'), uri = S(ANDROID_NS);
  walk(root, (e) => { S(e.name); (e.attrs || []).forEach((a) => { S(a.name); if (a.type === T.str) S(a.value); }); });

  const out = [];
  const u32 = (v) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); out.push(b); };
  const u16 = (v) => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); out.push(b); };
  const u8 = (v) => out.push(new Uint8Array([v]));
  let size = 0; const sizeOf = () => out.reduce((s, b) => s + b.length, 0);

  // string pool (UTF-16)
  const strBytes = pool.map((s) => { const n = s.length; const head = n > 0x7fff ? [(n >> 16) | 0x8000, n & 0xffff] : [n]; const b = new Uint8Array((head.length + n + 1) * 2); const dv = new DataView(b.buffer); let p = 0; head.forEach((h) => { dv.setUint16(p, h, true); p += 2; }); for (let i = 0; i < n; i++) { dv.setUint16(p, s.charCodeAt(i), true); p += 2; } return b; });
  let strLen = strBytes.reduce((s, b) => s + b.length, 0); const pad = (4 - (strLen % 4)) % 4; strLen += pad;
  const poolSize = 28 + pool.length * 4 + strLen;
  const body = [];
  const chunk = (type, headerSize, total, fill) => { u16(type); u16(headerSize); u32(total); fill(); };

  const start = out.length;
  // placeholder file header (patched at the end)
  u16(0x0003); u16(8); u32(0);
  chunk(0x0001, 28, poolSize, () => {
    u32(pool.length); u32(0); u32(0); u32(28 + pool.length * 4); u32(0);
    let o = 0; strBytes.forEach((b) => { u32(o); o += b.length; });
    strBytes.forEach((b) => out.push(b)); if (pad) out.push(new Uint8Array(pad));
  });
  chunk(0x0180, 8, 8 + resNames.length * 4, () => resNames.forEach((n) => u32(withRes.get(n))));
  let line = 1;
  chunk(0x0100, 16, 24, () => { u32(line); u32(0xffffffff); u32(prefix); u32(uri); });
  const emit = (e) => {
    line++;
    const attrs = (e.attrs || []).map(attrOf).sort((a, b) => (a.resId ?? 0x7fffffff) - (b.resId ?? 0x7fffffff));
    chunk(0x0102, 16, 36 + attrs.length * 20, () => {
      u32(line); u32(0xffffffff); u32(0xffffffff); u32(idx.get(e.name));
      u16(0x14); u16(0x14); u16(attrs.length); u16(0); u16(0); u16(0);
      for (const a of attrs) {
        u32(a.ns ? uri : 0xffffffff); u32(idx.get(a.name));
        u32(a.type === T.str ? idx.get(a.value) : 0xffffffff);
        u16(8); u8(0); u8(a.type);
        u32(a.type === T.str ? idx.get(a.value) : a.type === T.bool ? (a.value ? 0xffffffff : 0) : a.value);
      }
    });
    (e.children || []).forEach(emit);
    line++;
    chunk(0x0103, 16, 24, () => { u32(line); u32(0xffffffff); u32(0xffffffff); u32(idx.get(e.name)); });
  };
  emit(root);
  chunk(0x0101, 16, 24, () => { u32(line); u32(0xffffffff); u32(prefix); u32(uri); });

  const total = sizeOf();
  const res = new Uint8Array(total); let p = 0; out.forEach((b) => { res.set(b, p); p += b.length; });
  new DataView(res.buffer).setUint32(4, total, true);
  return res;
}
