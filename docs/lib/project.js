// Looks inside a Scratch project file to report its format and anything that may not work on a phone.
import { readZip } from './zip.js';

const NEEDS_HARDWARE = { microbit: 'micro:bit', ev3: 'LEGO MINDSTORMS EV3', boost: 'LEGO BOOST', wedo2: 'LEGO WeDo 2.0', gdxfor: 'Vernier Go Direct', makeymakey: null };
const NEEDS_NETWORK = { text2speech: 'Text to Speech', translate: 'Translate' };
const NEEDS_CAMERA = { videoSensing: 'Video Sensing' };

export function inspectProject(bytes, fileName = '') {
  const info = { format: 'unknown', sprites: 0, extensions: [], warnings: [], needs: { network: false, camera: false, microphone: false }, title: fileName.replace(/\.(sb3|sb2|sb|json)$/i, '') };
  const head = String.fromCharCode(...bytes.subarray(0, 10));
  try {
    if (head.startsWith('ScratchV0')) { info.format = 'sb (Scratch 1.x)'; info.warnings.push('Scratch 1.x projects are converted at load time; some blocks may behave differently.'); return info; }
    let json;
    if (bytes[0] === 0x7b) { json = JSON.parse(new TextDecoder().decode(bytes)); info.warnings.push('Bare project.json has no embedded costumes/sounds.'); }
    else { const z = readZip(bytes); if (!z['project.json']) throw new Error('project.json not found'); json = JSON.parse(new TextDecoder().decode(z['project.json'])); }
    if (Array.isArray(json.targets)) {
      info.format = 'sb3 (Scratch 3)';
      info.sprites = json.targets.filter((t) => !t.isStage).length;
      info.extensions = json.extensions || [];
      const blocks = JSON.stringify(json.targets.map((t) => Object.values(t.blocks || {}).map((b) => b && b.opcode)));
      if (/sensing_loudness|sensing_askandwait/.test(blocks) && /sensing_loudness/.test(blocks)) info.needs.microphone = true;
      if (/sensing_loudness/.test(blocks) && !/sensing_askandwait/.test(blocks)) info.needs.microphone = true;
      if (/videoSensing_/.test(blocks)) info.needs.camera = true;
      if (/translate_|text2speech_/.test(blocks)) info.needs.network = true;
      if (json.meta && json.meta.vm && /turbowarp|forkphorus/i.test(JSON.stringify(json.meta))) info.warnings.push('This project was saved by a Scratch mod; mod-only blocks and extensions are not supported.');
    } else if (Array.isArray(json.children) || json.objName) {
      info.format = 'sb2 (Scratch 2)';
      info.sprites = (json.children || []).filter((c) => c.objName).length;
    }
    for (const e of info.extensions) {
      if (e in NEEDS_HARDWARE && NEEDS_HARDWARE[e]) info.warnings.push(`Extension "${NEEDS_HARDWARE[e]}" needs hardware and will not work in the app.`);
      if (e in NEEDS_NETWORK) { info.needs.network = true; info.warnings.push(`Extension "${NEEDS_NETWORK[e]}" needs the internet.`); }
      if (e in NEEDS_CAMERA) info.needs.camera = true;
      if (!(e in NEEDS_HARDWARE) && !(e in NEEDS_NETWORK) && !(e in NEEDS_CAMERA) && !['pen', 'music', 'makeymakey'].includes(e)) info.warnings.push(`Custom extension "${e}" may not be available.`);
    }
    if (json.targets && json.targets.some((t) => (t.variables && Object.values(t.variables).some((v) => typeof v[0] === 'string' && v[0].startsWith('☁'))))) info.warnings.push('Cloud variables behave like normal variables (not shared online).');
  } catch (e) { info.warnings.push('Could not read project: ' + e.message); }
  return info;
}
