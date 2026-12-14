// Every example, calculated through the MCP server (stdio) with the real SKYLINE, must give the
// values published on the SKYLINE site.  Takes several minutes.
//   set SKYLINE_EXE=C:\path\to\skyline.exe && npm run test:examples
// The examples are taken from the distribution (or SKYLINE_MCP_EXAMPLES_DIR).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { REFERENCE } from './reference_values.mjs';

const EXE = process.env.SKYLINE_EXE;
const skip = EXE ? false : 'SKYLINE_EXE is not set';
const entry = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'index.js');
const workDir = path.join(os.tmpdir(), 'skyline-mcp-examples');

let client;
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args }, undefined, { timeout: 200_000 });
  return { ...r, data: r.structuredContent ?? JSON.parse(r.content[0].text) };
};

before(async () => {
  if (skip) return;
  client = new Client({ name: 'examples-test', version: '0' });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [entry],
    env: { ...process.env, SKYLINE_MCP_LOG: 'warn', SKYLINE_MCP_WORKDIR: workDir },
    stderr: 'ignore',
  }));
});
after(async () => { if (client) await client.close(); });

async function runToEnd(args) {
  let r = await call('skyline_run', { ...args, wait_seconds: 110 });
  assert.equal(r.data.started, true, JSON.stringify(r.data.errors));
  while (r.data.status === 'running' || r.data.status === 'queued') {
    r = await call('skyline_get_result', { job_id: r.data.job_id });
    if (r.data.status === 'running' || r.data.status === 'queued') await new Promise((res) => setTimeout(res, 5000));
  }
  return r;
}

for (const [name, ref] of Object.entries(REFERENCE)) {
  test(`example ${name} gives the published E(AP)`, { skip, timeout: 900_000 }, async () => {
    const ex = await call('skyline_get_example', { name });
    const r = await runToEnd({ deck_yaml: ex.data.deck_yaml, threads: 4, label: name });
    assert.equal(r.data.status, 'succeeded', JSON.stringify(r.data.error));
    for (const [ci, dets] of Object.entries(ref)) {
      const c = r.data.cases.find((x) => x.index === Number(ci));
      assert.ok(c, `${name} case ${ci}`);
      for (const [det, [value, err]] of Object.entries(dets)) {
        const row = c.summary.find((x) => x.detector === det && x.dose_type === 'eff_AP');
        assert.ok(row, `${name} case ${ci} ${det}`);
        assert.equal(row.unit, 'pSv/h');
        // the site shows 4 significant digits and the error to 0.1 %
        const rel = Math.abs(row.total - value) / value;
        assert.ok(rel < 6e-4, `${name} case ${ci} ${det}: ${row.total} vs ${value} (${(rel * 100).toFixed(3)} %)`);
        assert.ok(Math.abs(row.stat_error_pct - err) <= 0.051, `${name} case ${ci} ${det}: error ${row.stat_error_pct} vs ${err}`);
      }
    }
  });
}

test('the representative spectra are the ones in examples 12 and 13', { skip }, async () => {
  for (const [spec, ex] of [['cask_photon_envelope_1', '12'], ['cask_neutron_cm242_an_22group', '13']]) {
    const s = await call('skyline_get_source_spectrum', { name: spec });
    const e = await call('skyline_get_example', { name: ex });
    assert.ok(e.data.deck_yaml.includes(`energies: [${s.data.spectrum.energies.join(', ')}]`), spec);
  }
});

test('a long calculation can be stopped', { skip, timeout: 120_000 }, async () => {
  const ex = await call('skyline_get_example', { name: '05' });
  const r = await call('skyline_run', { deck_yaml: ex.data.deck_yaml, angular_histories: 2_000_000, wait_seconds: 3 });
  assert.equal(r.data.status, 'running');
  const c = await call('skyline_cancel_job', { job_id: r.data.job_id });
  assert.equal(c.data.status, 'cancelled');
  assert.equal(c.data.cancelled, true);
});
