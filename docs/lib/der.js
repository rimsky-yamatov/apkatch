// Tiny ASN.1 DER encoder (just what X.509 / PKCS#7 need).
const te = new TextEncoder();
export const cat = (...a) => { const n = a.reduce((s, x) => s + x.length, 0); const o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const len = (n) => n < 128 ? [n] : n < 256 ? [0x81, n] : n < 65536 ? [0x82, n >> 8, n & 255] : [0x83, n >> 16, (n >> 8) & 255, n & 255];
export const tlv = (tag, ...c) => { const body = cat(...c); return cat(new Uint8Array([tag, ...len(body.length)]), body); };
export const seq = (...c) => tlv(0x30, ...c);
export const set = (...c) => tlv(0x31, ...c);
export const nul = () => new Uint8Array([5, 0]);
export const octets = (b) => tlv(0x04, b);
export const bits = (b) => tlv(0x03, new Uint8Array([0]), b);
export const utf8 = (s) => tlv(0x0c, te.encode(s));
export const ctx = (n, ...c) => tlv(0xa0 | n, ...c); // constructed, explicit/implicit context tag
export function int(bytes) { // positive integer from big-endian bytes
  let i = 0; while (i < bytes.length - 1 && bytes[i] === 0) i++;
  let b = bytes.slice(i); if (b[0] & 0x80) b = cat(new Uint8Array([0]), b);
  return tlv(0x02, b);
}
export const smallInt = (n) => int(new Uint8Array([n]));
export function oid(s) {
  const p = s.split('.').map(Number); const o = [p[0] * 40 + p[1]];
  for (const v of p.slice(2)) { const t = []; let x = v; t.unshift(x & 127); x = Math.floor(x / 128); while (x > 0) { t.unshift((x & 127) | 128); x = Math.floor(x / 128); } o.push(...t); }
  return tlv(0x06, new Uint8Array(o));
}
export function time(d) { // UTCTime up to 2049, GeneralizedTime after
  const p = (n, w = 2) => String(n).padStart(w, '0'); const y = d.getUTCFullYear();
  const body = `${y < 2050 ? p(y % 100) : p(y, 4)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
  return tlv(y < 2050 ? 0x17 : 0x18, te.encode(body));
}
export const OID = {
  sha256: '2.16.840.1.101.3.4.2.1', rsa: '1.2.840.113549.1.1.1', sha256rsa: '1.2.840.113549.1.1.11',
  data: '1.2.840.113549.1.7.1', signedData: '1.2.840.113549.1.7.2', cn: '2.5.4.3', o: '2.5.4.10',
};
