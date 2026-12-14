// The tools against a stand-in for SKYLINE (no real program needed).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { connect, FAKE_EXE } from './helpers.mjs';

let s;
before(async () => { s = await connect(); });
after(async () => { await s.close(); });

const GOOD = 'schema_version: 3\ncases:\n  - title: "a"\n    building: {}\n';

test('the tools are listed', async () => {
  const { tools } = await s.client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    'skyline_cancel_job', 'skyline_geometry', 'skyline_get_example', 'skyline_get_input_guide',
    'skyline_get_result', 'skyline_get_source_spectrum', 'skyline_info', 'skyline_list_examples',
    'skyline_run', 'skyline_validate',
  ]);
  for (const t of tools) assert.ok(t.description.length > 40, t.name);
});

test('skyline_info finds the program, the data and the distribution files', async () => {
  const r = await s.call('skyline_info');
  assert.equal(r.isError, undefined);
  assert.equal(r.data.skyline.found, true);
  assert.equal(r.data.skyline.version, '1.0.0');
  assert.equal(r.data.data.found, true);
  assert.equal(r.data.data.version, '1.0.0');
  assert.equal(r.data.distribution.examples_found, true);
  assert.equal(r.data.distribution.schema_found, true);
  assert.deepEqual(r.data.problems, []);
});

test('skyline_info reports missing data', async () => {
  process.env.FAKE_NO_DATA = '1';
  try {
    const r = await s.call('skyline_info');
    assert.equal(r.data.data.found, false);
    assert.equal(r.data.problems.length, 1);
  } finally {
    delete process.env.FAKE_NO_DATA;
  }
});

test('a missing executable is reported, with how to fix it', async () => {
  const t = await connect({ SKYLINE_EXE: path.join(os.tmpdir(), 'no-such-skyline.exe') });
  try {
    const info = await t.call('skyline_info');
    assert.equal(info.data.skyline.found, false);
    assert.match(info.data.problems[0], /SKYLINE_EXE/);
    const v = await t.call('skyline_validate', { deck_yaml: GOOD });
    assert.equal(v.isError, true);
    assert.equal(v.data.error.code, 'SKYLINE_NOT_FOUND');
  } finally {
    await t.close();
  }
});

test('examples are listed with their titles, and fetched by name or number', async () => {
  const l = await s.call('skyline_list_examples');
  assert.equal(l.data.examples.length, 2);
  assert.equal(l.data.examples[0].name, '01_open_roof_photon');
  assert.match(l.data.examples[0].title, /^Example 1/);
  assert.match(l.data.examples[0].title_ja, /^例題 1/);

  const g = await s.call('skyline_get_example', { name: '1' });
  assert.equal(g.data.name, '01_open_roof_photon');
  assert.match(g.data.deck_yaml, /schema_version: 3/);
  assert.equal(g.data.description, 'A test copy for the fake program.');

  const bad = await s.call('skyline_get_example', { name: '../../package' });
  assert.equal(bad.isError, true);
  assert.equal(bad.data.error.code, 'EXAMPLE_NOT_FOUND');
});

test('the input guide, with and without the schema, in either language', async () => {
  const a = await s.call('skyline_get_input_guide');
  assert.match(a.data.guide_markdown, /schema_version: 3/);
  assert.equal(a.data.lang, 'en');
  const j = await s.call('skyline_get_input_guide', { lang: 'ja' });
  assert.match(j.data.guide_markdown, /入力の書き方/);
  assert.match(j.data.dose_types.eff_AP, /実効線量/);
  assert.equal(a.data.schema, undefined);
  const b = await s.call('skyline_get_input_guide', { include_schema: true });
  assert.equal(b.data.schema.title, 'SKYLINE deck (fake)');
});

test('validate: a good deck', async () => {
  const r = await s.call('skyline_validate', { deck_yaml: GOOD });
  assert.equal(r.data.valid, true);
  assert.equal(r.data.cases, 1);
  assert.deepEqual(r.data.errors, []);
});

test('validate: deck errors come with code, line and column, without the temporary path', async () => {
  const r = await s.call('skyline_validate', { deck_yaml: 'schema_version: 3\ncases:\n  - title: a\n' });
  assert.equal(r.isError, undefined);
  assert.equal(r.data.valid, false);
  assert.equal(r.data.errors[0].code, 'DECK_ERROR');
  assert.equal(r.data.errors[0].line, 1);
  assert.equal(r.data.errors[0].col, 1);
  assert.equal(r.data.errors[0].where, undefined);
  assert.doesNotMatch(JSON.stringify(r.data), /deck\.yaml/);
});

test('validate: exactly one of deck_yaml and deck_path', async () => {
  const none = await s.call('skyline_validate', {});
  assert.equal(none.data.error.code, 'BAD_ARGUMENTS');
  const both = await s.call('skyline_validate', { deck_yaml: GOOD, deck_path: 'x.yaml' });
  assert.equal(both.data.error.code, 'BAD_ARGUMENTS');
});

test('validate: a deck file, and the switch that forbids file paths', async () => {
  const file = path.join(os.tmpdir(), `skyline-mcp-test-${process.pid}.yaml`);
  fs.writeFileSync(file, GOOD);
  try {
    const r = await s.call('skyline_validate', { deck_path: file });
    assert.equal(r.data.valid, true);
    const t = await connect({ SKYLINE_MCP_ALLOW_PATHS: '0' });
    try {
      const n = await t.call('skyline_validate', { deck_path: file });
      assert.equal(n.data.error.code, 'PATHS_NOT_ALLOWED');
    } finally { await t.close(); }
    const missing = await s.call('skyline_validate', { deck_path: file + '.none' });
    assert.equal(missing.data.error.code, 'FILE_NOT_FOUND');
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('geometry: metres and centimetres, sections, detectors', async () => {
  const r = await s.call('skyline_geometry', { deck_yaml: GOOD });
  assert.equal(r.data.valid, true);
  assert.equal(r.data.cases.length, 1);
  const c = r.data.cases[0];
  assert.equal(c.particle, 'photon');
  assert.deepEqual(c.building.inner_bounds_m, { x: [-2, 2], y: [-2, 2], z: [0, 4] });
  assert.deepEqual(c.building.inner_size_m, { x: 4, y: 4, z: 4 });
  const wall = Object.fromEntries(c.building.walls.map((w) => [w.face, w]));
  assert.equal(wall.x_min.thickness_cm, 300);
  assert.deepEqual(wall.roof, { face: 'roof', material: 'void' });
  assert.deepEqual(wall.x_max.sections.horizontal_dividers_m, [2, 3]);
  assert.deepEqual(wall.x_max.sections.cells.map((x) => x.material), ['concrete', 'void', 'concrete']);
  assert.deepEqual(c.sources[0].position_m, [0, 0, 1]);
  assert.equal(c.detectors[0].horizontal_distance_from_building_centre_m, 100);
});

test('geometry: one entry per case, in order', async () => {
  const deck = 'schema_version: 3\ncases:\n  - title: a\n    building: {}\n  - title: b\n    building: {}\n';
  const r = await s.call('skyline_geometry', { deck_yaml: deck });
  assert.deepEqual(r.data.cases.map((c) => c.case), [1, 2]);
});

test('geometry of a bad deck returns the errors', async () => {
  const r = await s.call('skyline_geometry', { deck_yaml: 'nothing: 1\n' });
  assert.equal(r.data.valid, false);
  assert.equal(r.data.errors[0].code, 'DECK_ERROR');
});

test('working folders are removed after each call', async () => {
  const dir = path.join(s.cfg.workDir, 'check');
  await s.call('skyline_validate', { deck_yaml: GOOD });
  await s.call('skyline_geometry', { deck_yaml: GOOD });
  const left = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  assert.deepEqual(left, []);
  assert.ok(FAKE_EXE);
});

test('geometry: many source points are summarized', async () => {
  const { summarizeScene, MAX_LISTED_SOURCES } = await import('../src/skyline/scene.js');
  const ft = 1 / 0.3048;
  const sources = Array.from({ length: 120 }, (_, i) => ({ name: `S${i}`, position_ft: [i * ft, 0, ft], weight: 1 / 120 }));
  const c = summarizeScene({ meta: {}, building: { bounds_ft: { x: [0, 1], y: [0, 1], z: [0, 1] }, walls: [] }, sources, detectors: [] });
  assert.equal(c.sources.length, MAX_LISTED_SOURCES);
  assert.equal(c.source_points_total, 120);
  assert.deepEqual(c.source_points_extent_m.x, [0, 119]);
});

test('Japanese: tool descriptions, parameters and instructions', async () => {
  const t = await connect({ SKYLINE_MCP_LANG: 'ja' });
  try {
    const { tools } = await t.client.listTools();
    const jp = /[\u3040-\u30ff]/;
    for (const tool of tools) {
      assert.match(tool.description, jp, tool.name);
      for (const [k, p] of Object.entries(tool.inputSchema.properties || {})) {
        assert.match(p.description || '', jp, `${tool.name}.${k}`);
      }
    }
    assert.match(t.client.getInstructions(), jp);
    const g = await t.call('skyline_get_input_guide');
    assert.equal(g.data.lang, 'ja');
    const v = await t.call('skyline_validate', { deck_yaml: GOOD });
    assert.match(v.data.next_step, jp);
  } finally {
    await t.close();
  }
});

test('English and Japanese texts describe the same tools and parameters', async () => {
  const { en } = await import('../src/text/en.js');
  const { ja } = await import('../src/text/ja.js');
  assert.deepEqual(Object.keys(ja.tools).sort(), Object.keys(en.tools).sort());
  for (const k of Object.keys(en.tools)) {
    assert.deepEqual(Object.keys(ja.tools[k].params || {}).sort(), Object.keys(en.tools[k].params || {}).sort(), k);
  }
});

test('source spectra: list, one with origin and notes, and an unknown name', async () => {
  const l = await s.call('skyline_get_source_spectrum');
  assert.deepEqual(l.data.spectra.map((x) => x.name),
    ['cask_photon_envelope_1', 'cask_neutron_cm242_an_22group', 'cask_neutron_cm242_an_fine']);
  for (const name of l.data.spectra.map((x) => x.name)) {
    const one = await s.call('skyline_get_source_spectrum', { name });
    const sp = one.data.spectrum;
    assert.equal(sp.energies.length, sp.cpd.length, name);
    assert.equal(sp.cpd[0], 0, name);
    assert.equal(sp.cpd[sp.cpd.length - 1], 1, name);
    for (let i = 1; i < sp.cpd.length; i++) {
      assert.ok(sp.cpd[i] >= sp.cpd[i - 1], `${name} cpd ${i}`);
      assert.ok(sp.energies[i] > sp.energies[i - 1], `${name} energies ${i}`);
    }
    assert.ok(one.data.origin && one.data.notes.length, name);
    assert.match(one.data.deck_yaml_fragment, /total_intensity: 1/);
  }
  const bad = await s.call('skyline_get_source_spectrum', { name: 'nope' });
  assert.equal(bad.data.error.code, 'SPECTRUM_NOT_FOUND');
});

test('settings: empty and unreplaced bundle placeholders count as not set', async () => {
  const { loadConfig } = await import('../src/config.js');
  const c = loadConfig({ SKYLINE_DATA: '${user_config.skyline_data}', SKYLINE_MCP_THREADS: '', SKYLINE_MCP_LANG: '${user_config.language}' });
  assert.equal(c.dataDir, null);
  assert.equal(c.threads, null);
  assert.equal(c.lang, 'en');
});

test('the bundle manifest lists every tool and has the package version', async () => {
  const fs = await import('fs');
  const m = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  const p = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(m.version, p.version);
  const { tools } = await s.client.listTools();
  assert.deepEqual(m.tools.map((t) => t.name).sort(), tools.map((t) => t.name).sort());
});
