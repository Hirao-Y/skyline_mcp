// The server over stdio against the real SKYLINE.
// Run with SKYLINE_EXE set to an installed SKYLINE (the distribution folder, with data,
// examples and schema next to the executable):
//   set SKYLINE_EXE=C:\path\to\skyline.exe && npm run test:real
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const EXE = process.env.SKYLINE_EXE;
const skip = EXE ? false : 'SKYLINE_EXE is not set';
const entry = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'index.js');

async function start(env = {}) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entry],
    env: { ...process.env, SKYLINE_MCP_LOG: 'warn', SKYLINE_MCP_WORKDIR: path.join(os.tmpdir(), 'skyline-mcp-realtest'), ...env },
    stderr: 'ignore',
  });
  const client = new Client({ name: 'real-test', version: '0' });
  await client.connect(transport);
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    return { ...r, data: r.structuredContent ?? JSON.parse(r.content[0].text) };
  };
  return { client, call };
}

let s;
before(async () => { if (!skip) s = await start(); });
after(async () => { if (s) await s.client.close(); });

test('info: program, data and distribution files are found', { skip }, async () => {
  const r = await s.call('skyline_info');
  assert.equal(r.data.skyline.found, true);
  assert.match(r.data.skyline.version, /^\d+\.\d+\.\d+$/);
  assert.equal(r.data.data.found, true);
  assert.deepEqual(r.data.problems, []);
});

test('every example is valid and has a geometry', { skip }, async () => {
  const { data } = await s.call('skyline_list_examples');
  assert.ok(data.examples.length >= 11);
  for (const e of data.examples) {
    const ex = await s.call('skyline_get_example', { name: e.name });
    const v = await s.call('skyline_validate', { deck_yaml: ex.data.deck_yaml });
    assert.equal(v.data.valid, true, `${e.name}: ${JSON.stringify(v.data.errors)}`);
    const g = await s.call('skyline_geometry', { deck_yaml: ex.data.deck_yaml });
    assert.equal(g.data.cases.length, v.data.cases, e.name);
    for (const c of g.data.cases) {
      assert.equal(c.building.walls.length, 6, e.name);
      assert.ok(c.sources.length >= 1, e.name);
      assert.ok(c.detectors.length >= 1, e.name);
    }
  }
});

test('example 07: the window band is a void section between 2 and 3 m', { skip }, async () => {
  const ex = await s.call('skyline_get_example', { name: '07' });
  const g = await s.call('skyline_geometry', { deck_yaml: ex.data.deck_yaml });
  const xmax = g.data.cases[0].building.walls.find((w) => w.face === 'x_max');
  assert.deepEqual(xmax.sections.horizontal_dividers_m, [2, 3]);
  assert.deepEqual(xmax.sections.cells.map((c) => c.material), ['concrete', 'void', 'concrete']);
  assert.equal(xmax.sections.cells[0].thickness_cm, 100);
  const roof = g.data.cases[0].building.walls.find((w) => w.face === 'roof');
  assert.equal(roof.thickness_cm, 30);
});

test('deck errors: line and column', { skip }, async () => {
  const v = await s.call('skyline_validate', { deck_yaml: 'schema_version: 3\ncases:\n  - title: a\n' });
  assert.equal(v.data.valid, false);
  assert.equal(v.data.errors[0].code, 'DECK_ERROR');
  assert.equal(v.data.errors[0].line, 1);
  const y = await s.call('skyline_validate', { deck_yaml: 'schema_version: 3\n  bad: [\n' });
  assert.equal(y.data.valid, false);
  assert.match(y.data.errors[0].message, /YAML/);
});

test('info: data that are not there are reported', { skip }, async () => {
  const t = await start({ SKYLINE_DATA: path.join(os.tmpdir(), 'no-skyline-data-here') });
  try {
    const r = await t.call('skyline_info');
    assert.equal(r.data.data.found, false);
    assert.ok(r.data.problems.length >= 1);
  } finally {
    await t.client.close();
  }
});

test('a quick calculation through the server', { skip }, async () => {
  const ex = await s.call('skyline_get_example', { name: '02' });
  const r = await s.call('skyline_run', { deck_yaml: ex.data.deck_yaml, threads: 4, wait_seconds: 110 });
  assert.equal(r.data.status, 'succeeded', JSON.stringify(r.data.error));
  const row = r.data.cases[0].summary.find((x) => x.detector === 'X100' && x.dose_type === 'eff_AP');
  assert.ok(Math.abs(row.total - 2.985e-8) / 2.985e-8 < 6e-4, String(row.total));
  const d = await s.call('skyline_get_result', { job_id: r.data.job_id, detail: 'detectors', detectors: ['X100'] });
  const dose = d.data.cases[0].detectors[0].doses.eff_AP;
  const sumWalls = Object.values(dose.by_wall).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sumWalls - dose.scattered) / dose.scattered < 1e-6, 'by_wall adds up to scattered');
});
