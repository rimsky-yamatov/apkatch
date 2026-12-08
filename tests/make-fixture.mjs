// Builds a tiny but valid Scratch 3 project (cat that moves with arrow keys) for tests.
import { writeFileSync } from 'node:fs';
import { zipSync, strToU8 } from '../docs/lib/vendor/fflate.js';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';

// 8x8 solid-color PNG (bitmap costume) and a short silent 8-bit WAV (sound)
const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
function png(w, h, rgb) { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { raw[y * (w * 3 + 1) + 1 + x * 3] = rgb[0]; raw[y * (w * 3 + 1) + 2 + x * 3] = rgb[1]; raw[y * (w * 3 + 1) + 3 + x * 3] = rgb[2]; } const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); }
function wav(n) { const b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b; }
const pngBuf = png(8, 8, [30, 144, 255]), wavBuf = wav(800);
const mdh = (b) => createHash('md5').update(b).digest('hex');

const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="${c}"/></svg>`;
const bg = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#fff"/></svg>';
const md5 = (s) => createHash('md5').update(s).digest('hex');
const sprite = svg('#f80'), stage = bg;
const project = {
  targets: [
    { isStage: true, name: 'Stage', variables: { v1: ['score', 0] }, lists: {}, broadcasts: {}, blocks: {}, comments: {}, currentCostume: 0,
      costumes: [{ name: 'bg', assetId: md5(stage), md5ext: md5(stage) + '.svg', dataFormat: 'svg', rotationCenterX: 1, rotationCenterY: 1 }], sounds: [], volume: 100, layerOrder: 0, tempo: 60 },
    { isStage: false, name: 'Ball', variables: {}, lists: {}, broadcasts: {}, comments: {}, currentCostume: 0, visible: true, x: 0, y: 0, size: 100, direction: 90, draggable: false, rotationStyle: 'all around', layerOrder: 1, volume: 100,
      costumes: [{ name: 'ball', assetId: md5(sprite), md5ext: md5(sprite) + '.svg', dataFormat: 'svg', rotationCenterX: 20, rotationCenterY: 20 }, { name: 'sq', assetId: mdh(pngBuf), md5ext: mdh(pngBuf) + '.png', dataFormat: 'png', bitmapResolution: 1, rotationCenterX: 4, rotationCenterY: 4 }],
      sounds: [{ name: 'pop', assetId: mdh(wavBuf), md5ext: mdh(wavBuf) + '.wav', dataFormat: 'wav', rate: 8000, sampleCount: 800 }],
      blocks: {
        h: { opcode: 'event_whenkeypressed', next: 'm', parent: null, inputs: {}, fields: { KEY_OPTION: ['right arrow', null] }, shiftKey: false, topLevel: true, x: 0, y: 0 },
        f: { opcode: 'event_whenflagclicked', next: 'p', parent: null, inputs: {}, fields: {}, shiftKey: false, topLevel: true, x: 0, y: 200 },
        p: { opcode: 'sound_play', next: 'pd', parent: 'f', inputs: { SOUND_MENU: [1, 'sm'] }, fields: {}, shiftKey: false, topLevel: false },
        sm: { opcode: 'sound_sounds_menu', next: null, parent: 'p', inputs: {}, fields: { SOUND_MENU: ['pop', null] }, shiftKey: false, topLevel: false, shadow: true },
        pd: { opcode: 'pen_penDown', next: 'sw', parent: 'p', inputs: {}, fields: {}, shiftKey: false, topLevel: false },
        sw: { opcode: 'looks_nextcostume', next: null, parent: 'pd', inputs: {}, fields: {}, shiftKey: false, topLevel: false },
        c: { opcode: 'event_whenthisspriteclicked', next: 'cy', parent: null, inputs: {}, fields: {}, shiftKey: false, topLevel: true, x: 300, y: 0 },
        cy: { opcode: 'motion_changeyby', next: null, parent: 'c', inputs: { DY: [1, [4, '25']] }, fields: {}, shiftKey: false, topLevel: false },
        m: { opcode: 'motion_changexby', next: null, parent: 'h', inputs: { DX: [1, [4, '10']] }, fields: {}, shiftKey: false, topLevel: false },
      } },
  ],
  monitors: [{ id: 'v1', mode: 'default', opcode: 'data_variable', params: { VARIABLE: 'score' }, spriteName: null, value: 0, width: 0, height: 0, x: 5, y: 5, visible: true, sliderMin: 0, sliderMax: 100, isDiscrete: true }], extensions: ['pen'], meta: { semver: '3.0.0', vm: '0.2.0', agent: 'apkatch-test' },
};
const files = { 'project.json': strToU8(JSON.stringify(project)), [md5(sprite) + '.svg']: strToU8(sprite), [md5(stage) + '.svg']: strToU8(stage), [mdh(pngBuf) + '.png']: new Uint8Array(pngBuf), [mdh(wavBuf) + '.wav']: new Uint8Array(wavBuf) };
writeFileSync(new URL('./fixture.sb3', import.meta.url), zipSync(files));
console.log('fixture written');
