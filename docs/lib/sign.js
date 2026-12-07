// APK signing: self-signed RSA key + v1 (JAR) and v2 (APK Signature Scheme) signatures. Pure WebCrypto.
import { cat, tlv, seq, set, nul, octets, bits, utf8, ctx, int, smallInt, oid, time, OID } from './der.js';

const subtle = globalThis.crypto.subtle;
const te = new TextEncoder();
const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
export const sha256 = async (b) => new Uint8Array(await subtle.digest('SHA-256', b));
export const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const algSha256Rsa = () => seq(oid(OID.sha256rsa), nul());

function name(cn) { return seq(set(seq(oid(OID.cn), utf8(cn)))); }

/** Create a fresh 2048-bit key and a 25-year self-signed certificate. */
export async function generateKeystore(commonName = 'apkatch') {
  const kp = await subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
  const spki = new Uint8Array(await subtle.exportKey('spki', kp.publicKey));
  const pkcs8 = new Uint8Array(await subtle.exportKey('pkcs8', kp.privateKey));
  const serial = crypto.getRandomValues(new Uint8Array(8)); serial[0] &= 0x7f; serial[0] |= 0x01;
  const now = new Date(); const from = new Date(now.getTime() - 864e5); const to = new Date(Date.UTC(now.getUTCFullYear() + 25, now.getUTCMonth(), now.getUTCDate()));
  const tbs = seq(ctx(0, smallInt(2)), int(serial), algSha256Rsa(), name(commonName), seq(time(from), time(to)), name(commonName), spki);
  const sig = new Uint8Array(await subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, tbs));
  const cert = seq(tbs, algSha256Rsa(), bits(sig));
  return { pkcs8: b64(pkcs8), cert: b64(cert), spki: b64(spki) };
}

export async function loadKeystore(ks) {
  const privateKey = await subtle.importKey('pkcs8', unb64(ks.pkcs8), RSA, false, ['sign']);
  return { privateKey, cert: unb64(ks.cert), spki: ks.spki ? unb64(ks.spki) : null };
}

// ---------------- v1 (META-INF) ----------------
const wrap = (line) => { // manifest lines are limited to 72 bytes
  const b = te.encode(line); if (b.length <= 70) return line + '\r\n';
  let out = ''; let rest = line; let first = true;
  while (rest.length) { const n = first ? 70 : 69; out += (first ? '' : ' ') + rest.slice(0, n) + '\r\n'; rest = rest.slice(n); first = false; }
  return out;
};

async function pkcs7(privateKey, cert, sf) {
  const issuerSerial = parseIssuerSerial(cert);
  const sig = new Uint8Array(await subtle.sign('RSASSA-PKCS1-v1_5', privateKey, sf));
  const signer = seq(smallInt(1), issuerSerial, seq(oid(OID.sha256), nul()), seq(oid(OID.rsa), nul()), octets(sig));
  const signed = seq(smallInt(1), set(seq(oid(OID.sha256), nul())), seq(oid(OID.data)), ctx(0, cert), set(signer));
  return seq(oid(OID.signedData), ctx(0, signed));
}

function readTlv(b, p) { // returns { tag, start(content), end, hdr }
  const tag = b[p]; let l = b[p + 1]; let q = p + 2;
  if (l & 0x80) { const n = l & 0x7f; l = 0; for (let i = 0; i < n; i++) l = (l << 8) | b[q++]; }
  return { tag, hdr: p, start: q, end: q + l };
}
function parseIssuerSerial(cert) { // from Certificate -> TBSCertificate: [0] version, serial, sigAlg, issuer
  const c = readTlv(cert, 0); const tbs = readTlv(cert, c.start);
  let p = tbs.start; let t = readTlv(cert, p);
  if (t.tag === 0xa0) { p = t.end; t = readTlv(cert, p); }
  const serial = cert.slice(t.hdr, t.end); p = t.end;
  const alg = readTlv(cert, p); p = alg.end;
  const issuer = readTlv(cert, p);
  return seq(cert.slice(issuer.hdr, issuer.end), serial);
}

/** entries: [{name,data}] (without META-INF signature files). Returns three extra entries. */
export async function signV1(entries, ks) {
  const lines = [wrap('Manifest-Version: 1.0'), wrap('Created-By: apkatch'), '\r\n'];
  const sections = [];
  for (const e of entries) {
    if (e.name.endsWith('/')) continue;
    const sec = wrap('Name: ' + e.name) + wrap('SHA-256-Digest: ' + b64(await sha256(e.data))) + '\r\n';
    sections.push([e.name, sec]); lines.push(sec);
  }
  const mf = te.encode(lines.join(''));
  const sfLines = [wrap('Signature-Version: 1.0'), wrap('Created-By: apkatch'), wrap('SHA-256-Digest-Manifest: ' + b64(await sha256(mf))), wrap('X-Android-APK-Signed: 2'), '\r\n'];
  for (const [n, sec] of sections) sfLines.push(wrap('Name: ' + n) + wrap('SHA-256-Digest: ' + b64(await sha256(te.encode(sec)))) + '\r\n');
  const sf = te.encode(sfLines.join(''));
  const rsa = await pkcs7(ks.privateKey, ks.cert, sf);
  return [
    { name: 'META-INF/MANIFEST.MF', data: mf }, { name: 'META-INF/CERT.SF', data: sf }, { name: 'META-INF/CERT.RSA', data: rsa },
  ];
}

// ---------------- v2 ----------------
const le32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n >>> 0, true); return b; };
const le64 = (n) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n), true); return b; };
const lp = (b) => cat(le32(b.length), b); // length-prefixed
const CHUNK = 1 << 20;

async function contentDigest(zip, cdOffset, eocdOffset) {
  const sections = [zip.subarray(0, cdOffset), zip.subarray(cdOffset, eocdOffset), zip.subarray(eocdOffset)];
  const digests = []; 
  for (const s of sections) for (let o = 0; o < s.length; o += CHUNK) {
    const part = s.subarray(o, Math.min(o + CHUNK, s.length));
    digests.push(await sha256(cat(new Uint8Array([0xa5]), le32(part.length), part)));
  }
  return sha256(cat(new Uint8Array([0x5a]), le32(digests.length), ...digests));
}

/** Inserts an APK Signing Block (v2) between the entries and the central directory. */
export async function signV2(zip, cdOffset, eocdOffset, ks) {
  const digest = await contentDigest(zip, cdOffset, eocdOffset);
  const ALG = 0x0103; // RSASSA-PKCS1-v1_5 with SHA2-256
  const digests = lp(cat(lp(cat(le32(ALG), lp(digest)))));
  const certs = lp(lp(ks.cert));
  const signedData = cat(digests, certs, lp(new Uint8Array(0))); // digests, certificates, additional attributes
  const sig = new Uint8Array(await subtle.sign('RSASSA-PKCS1-v1_5', ks.privateKey, signedData));
  const signer = cat(lp(signedData), lp(lp(cat(le32(ALG), lp(sig)))), lp(ks.spki));
  const value = lp(lp(signer));
  const pair = cat(le64(4 + value.length), le32(0x7109871a), value);
  const sizeField = pair.length + 8 + 16;
  const block = cat(le64(sizeField), pair, le64(sizeField), te.encode('APK Sig Block 42'));
  const out = new Uint8Array(zip.length + block.length);
  out.set(zip.subarray(0, cdOffset), 0); out.set(block, cdOffset); out.set(zip.subarray(cdOffset), cdOffset + block.length);
  new DataView(out.buffer).setUint32(eocdOffset + block.length + 16, cdOffset + block.length, true); // EOCD: central dir offset
  return out;
}
