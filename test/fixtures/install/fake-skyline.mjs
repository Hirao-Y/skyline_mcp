// A stand-in for the SKYLINE program, for tests without the real one.
// It imitates the exit codes and the standard output / error of SKYLINE 1.0.0.
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const json = args.includes('--error-format') && args[args.indexOf('--error-format') + 1] === 'json';
const err = (code, where, message, extra = {}) => {
  if (json) process.stderr.write(JSON.stringify({ level: 'error', code, where, message, ...extra }) + '\n');
  else process.stderr.write(`skyline: error: ${message}\n`);
};

if (args.includes('--version')) {
  process.stdout.write('SKYLINE 1.0.0\nCopyright (c) 2027 Yoshihiro Hirao. All rights reserved.\nhttps://skyline.radiation-shield.com\n');
  process.exit(0);
}
if (args.includes('--data-info')) {
  process.stdout.write(process.env.FAKE_NO_DATA ? 'data ? directory\n' : 'data 1.0.0 pack\n');
  process.exit(0);
}
const known = new Set(['--validate', '--error-format', '--lang', '--out-scene-json', '--out', '--out-json', '--threads']);
for (const a of args) {
  if (a.startsWith('--') && !known.has(a)) { err('CLI_ERROR', 'cli', `unknown option: ${a}`); process.exit(1); }
}
const deck = args.find((a) => !a.startsWith('--') && /\.ya?ml$/i.test(a));
let text;
try { text = fs.readFileSync(deck, 'utf8'); } catch { err('DECK_ERROR', deck, `cannot open ${deck}`); process.exit(2); }
if (!/schema_version/.test(text)) {
  err('DECK_ERROR', deck, 'invalid YAML: yaml-cpp: error at line 2, column 6: illegal map value');
  process.exit(2);
}
if (!/building/.test(text)) {
  err('DECK_ERROR', deck, "case 1 must define a 'building' (directly or via defaults)", { line: 1, col: 1 });
  process.exit(2);
}
const n = (text.match(/- title:/g) || []).length || 1;
if (args.includes('--validate')) {
  process.stdout.write(`skyline: deck '${deck}' is valid (${n} ${n === 1 ? 'case' : 'cases'})\n`);
  const i = args.indexOf('--out-scene-json');
  if (i >= 0) {
    const base = args[i + 1];
    for (let c = 1; c <= n; c++) {
      const file = n > 1 ? base.replace(/\.json$/, `_${c}.json`) : base;
      fs.writeFileSync(path.resolve(file), JSON.stringify(scene(c)));
    }
  }
  process.exit(0);
}
process.exit(0);

function scene(c) {
  const ft = 1 / 0.3048;
  const w = (id, th) => ({ id, is_void: th === 0, material: th === 0 ? 'void' : 'concrete', thickness_ft: th / 30.48 });
  return {
    schema_version: '1',
    meta: { title: `fake -- case ${c}`, case_index: c, particle: 'primary_gamma', dose_units: 'uSv/yr' },
    building: {
      bounds_ft: { x: [-2 * ft, 2 * ft], y: [-2 * ft, 2 * ft], z: [0, 4 * ft] },
      walls: [w('x_min', 300), {
        ...w('x_max', 100),
        sections: { axis_h: 'z', axis_v: 'y', hl_ft: [2 * ft, 3 * ft], vl_ft: [],
          cells: [{ material: 'concrete', thickness_ft: 100 / 30.48 }, { material: 'void', thickness_ft: 0 }, { material: 'concrete', thickness_ft: 100 / 30.48 }] },
      }, w('y_min', 300), w('y_max', 300), w('floor', 300), w('roof', 0)],
    },
    sources: [{ name: 'S1', position_ft: [0, 0, 1 * ft], weight: 1 }],
    detectors: [{ name: 'X100', position_ft: [100 * ft, 0, 1 * ft], total_dose: 0 }],
  };
}
