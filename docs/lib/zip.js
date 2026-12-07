// Minimal ZIP reader/writer. The writer controls layout (alignment, stored/deflated) so the APK can be signed.
import { unzipSync, deflateSync } from './vendor/fflate.js';

const te = new TextEncoder();
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** Reads every file entry. Returns { 'path/name': Uint8Array } */
export function readZip(bytes) { return unzipSync(bytes); }

/**
 * Writes a ZIP.
 * @param entries [{ name, data:Uint8Array, store?:boolean, align?:number }]
 * @returns { bytes, cdOffset, eocdOffset }
 */
export function writeZip(entries) {
  const chunks = []; const cd = []; let off = 0;
  const push = (u8) => { chunks.push(u8); off += u8.length; };
  for (const e of entries) {
    const name = te.encode(e.name);
    const data = e.data;
    let method = 0, body = data;
    if (!e.store && data.length > 64) { const d = deflateSync(data, { level: 9 }); if (d.length < data.length) { method = 8; body = d; } }
    const crc = crc32(data);
    let extra = new Uint8Array(0);
    if (method === 0 && e.align) {
      const pad = (e.align - ((off + 30 + name.length) % e.align)) % e.align;
      if (pad) { extra = new Uint8Array(pad); if (pad >= 4) { extra[0] = 0x35; extra[1] = 0xd9; extra[2] = pad - 4; } }
    }
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, method, true);
    lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true); // 1980-01-01 00:00 (reproducible)
    lh.setUint32(14, crc, true); lh.setUint32(18, body.length, true); lh.setUint32(22, data.length, true);
    lh.setUint16(26, name.length, true); lh.setUint16(28, extra.length, true);
    const localOff = off;
    push(new Uint8Array(lh.buffer)); push(name); if (extra.length) push(extra); push(body);
    cd.push({ name, method, crc, csize: body.length, usize: data.length, localOff });
  }
  const cdOffset = off;
  for (const c of cd) {
    const h = new DataView(new ArrayBuffer(46));
    h.setUint32(0, 0x02014b50, true); h.setUint16(4, 20, true); h.setUint16(6, 20, true); h.setUint16(8, 0x0800, true); h.setUint16(10, c.method, true);
    h.setUint16(12, 0, true); h.setUint16(14, 0x21, true); h.setUint32(16, c.crc, true); h.setUint32(20, c.csize, true); h.setUint32(24, c.usize, true);
    h.setUint16(28, c.name.length, true); h.setUint32(42, c.localOff, true);
    push(new Uint8Array(h.buffer)); push(c.name);
  }
  const cdSize = off - cdOffset;
  const eocdOffset = off;
  const z = new DataView(new ArrayBuffer(22));
  z.setUint32(0, 0x06054b50, true); z.setUint16(8, cd.length, true); z.setUint16(10, cd.length, true); z.setUint32(12, cdSize, true); z.setUint32(16, cdOffset, true);
  push(new Uint8Array(z.buffer));
  const bytes = new Uint8Array(off); let p = 0; for (const c of chunks) { bytes.set(c, p); p += c.length; }
  return { bytes, cdOffset, eocdOffset };
}
