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
const known = new Set(['--validate', '--error-format', '--lang', '--out-scene-json', '--out', '--out-json', '--threads',
  '--seed', '--angular-histories', '--energy-histories', '--dose-types', '--room-order', '--safety-factor',
  '--enclosure-floor', '--tol', '--max-rounds']);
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

// A calculation.
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
process.stderr.write(`skyline: ${opt('--threads') || 4} thread(s); data: fake (pack)  v1.0.0\n`);
if (/FAIL_RUN/.test(text)) { err('RUN_ERROR', 'run', 'something went wrong in the calculation'); process.exit(3); }
const finish = () => {
  const sfOff = opt('--safety-factor') === 'off';
  const types = (opt('--dose-types') || 'eff_AP,H10').split(',');
  const dets = ['X100', 'X200'];
  const warnings = [
    ...dets.flatMap((d) => types.map((t) => ({ code: 'BELOW_ENERGY_GRID', severity: 'info', case: 1, detector: d, dose_type: t,
      message: 'more than 5 % of the dose was evaluated below the lowest energy of the air-scatter data and held at it (conservative)' }))),
    { code: 'ENCLOSURE_FLOOR_EXTRAPOLATED', severity: 'caution', case: 1, detector: 'X200', message: 'applied unchanged beyond' },
  ];
  if (sfOff) warnings.push({ code: 'SAFETY_FACTOR_OFF', severity: 'caution', case: 1, message: 'the safety factor F is off: the result may be below a detailed calculation' });
  const dose = (d, t) => ({ unit: 'pSv/h', total: d === 'X100' ? 1e-8 : 2e-9, stat_error_pct: 1.5, uncollided: 0, scattered: d === 'X100' ? 1e-8 : 2e-9,
    by_particle_at_detector: {}, by_channel: { PP: 1e-8 }, by_component: { AS: 1e-8 }, by_wall: { roof: 1e-8 },
    by_wall_and_component: {}, by_source_interval: [] });
  const result = {
    schema: 'skyline.result', schema_version: 1,
    program: { name: 'SKYLINE', version: '1.0.0', method: 'LBRF' },
    how_to_read: ['Dose rates are per hour.'],
    legend: { components: {}, channels: {}, dose_types: {}, walls: {} },
    run: { deck: deck, master_title: 'fake run', threads: 4, seed: Number(opt('--seed') || 2001), air_density_g_cm3: 0.001205,
      settings: [{ key: 'seed', value: Number(opt('--seed') || 2001), origin: opt('--seed') ? 'cli' : 'default' }] },
    warnings,
    cases: [{
      index: 1, title: 'a', source: { particle: 'photon', total_intensity_per_s: 1 },
      building: {}, model: { room_order: 8, safety_factor: !sfOff }, monte_carlo: { rounds: 1, tolerance_pct: null },
      wall_data_edges: { lookups: 1, outside_tabulated_range: [] },
      summary: dets.flatMap((d) => types.map((t) => ({ detector: d, horizontal_distance_m: d === 'X100' ? 100 : 200, dose_type: t,
        total: d === 'X100' ? 1e-8 : 2e-9, unit: 'pSv/h', stat_error_pct: 1.5 }))),
      detectors: dets.map((d) => ({ name: d, position_m: [d === 'X100' ? 100 : 200, 0, 1], horizontal_distance_m: d === 'X100' ? 100 : 200,
        slant_distance_m: 100, doses: Object.fromEntries(types.map((t) => [t, dose(d, t)])) })),
    }],
  };
  fs.writeFileSync(opt('--out-json'), JSON.stringify(result));
  fs.writeFileSync(opt('--out'), 'fake report\n');
  process.exit(0);
};
const m = text.match(/SLOW(\d+)/);
if (m) setTimeout(finish, Number(m[1]) * 1000);
else finish();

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
