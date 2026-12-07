// Builds a tiny but valid Scratch 3 project (cat that moves with arrow keys) for tests.
import { writeFileSync } from 'node:fs';
import { zipSync, strToU8 } from '../docs/lib/vendor/fflate.js';
import { createHash } from 'node:crypto';

const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="${c}"/></svg>`;
const bg = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#fff"/></svg>';
const md5 = (s) => createHash('md5').update(s).digest('hex');
const sprite = svg('#f80'), stage = bg;
const project = {
  targets: [
    { isStage: true, name: 'Stage', variables: { v1: ['score', 0] }, lists: {}, broadcasts: {}, blocks: {}, comments: {}, currentCostume: 0,
      costumes: [{ name: 'bg', assetId: md5(stage), md5ext: md5(stage) + '.svg', dataFormat: 'svg', rotationCenterX: 1, rotationCenterY: 1 }], sounds: [], volume: 100, layerOrder: 0, tempo: 60 },
    { isStage: false, name: 'Ball', variables: {}, lists: {}, broadcasts: {}, comments: {}, currentCostume: 0, visible: true, x: 0, y: 0, size: 100, direction: 90, draggable: false, rotationStyle: 'all around', layerOrder: 1, volume: 100,
      costumes: [{ name: 'ball', assetId: md5(sprite), md5ext: md5(sprite) + '.svg', dataFormat: 'svg', rotationCenterX: 20, rotationCenterY: 20 }], sounds: [],
      blocks: {
        h: { opcode: 'event_whenkeypressed', next: 'm', parent: null, inputs: {}, fields: { KEY_OPTION: ['right arrow', null] }, shiftKey: false, topLevel: true, x: 0, y: 0 },
        m: { opcode: 'motion_changexby', next: null, parent: 'h', inputs: { DX: [1, [4, '10']] }, fields: {}, shiftKey: false, topLevel: false },
      } },
  ],
  monitors: [], extensions: [], meta: { semver: '3.0.0', vm: '0.2.0', agent: 'apkatch-test' },
};
const files = { 'project.json': strToU8(JSON.stringify(project)), [md5(sprite) + '.svg']: strToU8(sprite), [md5(stage) + '.svg']: strToU8(stage) };
writeFileSync(new URL('./fixture.sb3', import.meta.url), zipSync(files));
console.log('fixture written');
