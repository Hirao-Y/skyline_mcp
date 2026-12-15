// Calculations as jobs, against the stand-in for SKYLINE.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { connect } from './helpers.mjs';
import { JobManager } from '../src/jobs/JobManager.js';
import { cliOptions } from '../src/tools/jobs.js';
import { loadConfig } from '../src/config.js';

const DECK = (extra = '') => `schema_version: 3\ntitle: "t ${extra}"\ncases:\n  - title: "a"\n    building: {}\n`;

let s;
const workDir = path.join(os.tmpdir(), `skyline-mcp-jobtest-${process.pid}`);
before(async () => { s = await connect({ SKYLINE_MCP_WORKDIR: workDir }); });
after(async () => { await s.close(); fs.rmSync(workDir, { recursive: true, force: true }); });

test('options: only what was given, and the report language', () => {
  const cfg = loadConfig({ SKYLINE_MCP_LANG: 'ja' });
  assert.deepEqual(cliOptions({}, cfg), ['--lang', 'ja']);
  assert.deepEqual(cliOptions({
    seed: 5, angular_histories: 100, energy_histories: 10, dose_types: ['eff_AP', 'H10'], room_order: 8,
    safety_factor: false, enclosure_floor: true, tolerance: 0.05, max_rounds: 10, threads: 2, report_lang: 'en',
  }, cfg), ['--seed', '5', '--angular-histories', '100', '--energy-histories', '10', '--dose-types', 'eff_AP,H10',
    '--room-order', '8', '--safety-factor', 'off', '--enclosure-floor', 'on', '--tol', '0.05', '--max-rounds', '10',
    '--threads', '2', '--lang', 'en']);
});

test('run: a quick calculation returns its result at once', async () => {
  const r = await s.call('skyline_run', { deck_yaml: DECK(), seed: 7, label: 'quick' });
  assert.equal(r.isError, undefined, JSON.stringify(r.data));
  assert.equal(r.data.started, true);
  assert.equal(r.data.status, 'succeeded');
  assert.equal(r.data.label, 'quick');
  assert.equal(r.data.cases[0].summary.length, 4);
  assert.equal(r.data.cases[0].summary[0].unit, 'pSv/h');
  assert.equal(r.data.seed, 7);
  assert.deepEqual(r.data.attention, []);
  // all 4 BELOW_ENERGY_GRID warnings are kept, as one group
  const g = r.data.warnings.find((w) => w.code === 'BELOW_ENERGY_GRID');
  assert.equal(g.count, 4);
  assert.deepEqual(g.detectors, ['X100', 'X200']);
  assert.deepEqual(g.dose_types, ['eff_AP', 'H10']);
  assert.equal(r.data.warnings[0].severity, 'caution');   // most severe first
  assert.ok(fs.existsSync(r.data.files.result_json));
  assert.ok(fs.existsSync(r.data.files.report));
  assert.equal(r.data.cases[0].detectors, undefined);
});

test('run: an invalid deck is not started', async () => {
  const r = await s.call('skyline_run', { deck_yaml: 'schema_version: 3\ncases:\n  - title: a\n' });
  assert.equal(r.data.started, false);
  assert.equal(r.data.errors[0].code, 'DECK_ERROR');
});

test('run: turning the safety factor off is stated in attention', async () => {
  const r = await s.call('skyline_run', { deck_yaml: DECK(), safety_factor: false });
  assert.equal(r.data.status, 'succeeded');
  assert.equal(r.data.attention.length, 1);
  assert.match(r.data.attention[0], /^SAFETY_FACTOR_OFF/);
});

test('run: a long calculation returns a job_id; the result is read later', async () => {
  const r = await s.call('skyline_run', { deck_yaml: DECK('SLOW2'), wait_seconds: 0 });
  assert.equal(r.data.status, 'running');
  assert.ok(r.data.next_step);
  const id = r.data.job_id;
  let g;
  for (let i = 0; i < 50; i++) {
    g = await s.call('skyline_get_result', { job_id: id });
    if (g.data.status !== 'running') break;
    await new Promise((res) => setTimeout(res, 200));
  }
  assert.equal(g.data.status, 'succeeded');
  assert.ok(g.data.elapsed_s >= 1.5);
});

test('get_result: detail and filters', async () => {
  const r = await s.call('skyline_run', { deck_yaml: DECK() });
  const id = r.data.job_id;
  const d = await s.call('skyline_get_result', { job_id: id, detail: 'detectors', detectors: ['X200'], dose_types: ['H10'] });
  const c = d.data.cases[0];
  assert.deepEqual(c.summary.map((x) => [x.detector, x.dose_type]), [['X200', 'H10']]);
  assert.equal(c.detectors.length, 1);
  assert.deepEqual(Object.keys(c.detectors[0].doses), ['H10']);
  assert.ok(c.detectors[0].doses.H10.by_wall);
  assert.equal(c.detectors[0].doses.H10.by_wall_and_component, undefined);
  const f = await s.call('skyline_get_result', { job_id: id, detail: 'full' });
  assert.equal(f.data.result.schema, 'skyline.result');
  const list = await s.call('skyline_get_result');
  assert.ok(list.data.jobs.some((j) => j.job_id === id));
  const none = await s.call('skyline_get_result', { job_id: 'nope' });
  assert.equal(none.data.error.code, 'JOB_NOT_FOUND');
});

test('run: a failed calculation reports the error', async () => {
  const r = await s.call('skyline_run', { deck_yaml: DECK('FAIL_RUN') });
  assert.equal(r.data.status, 'failed');
  assert.equal(r.data.error.code, 'RUN_ERROR');
  assert.ok(fs.existsSync(r.data.files.stderr));
});

test('cancel: a running job and a waiting one', async () => {
  const a = await s.call('skyline_run', { deck_yaml: DECK('SLOW30'), wait_seconds: 0 });
  const b = await s.call('skyline_run', { deck_yaml: DECK('SLOW30'), wait_seconds: 0 });
  assert.equal(a.data.status, 'running');
  assert.equal(b.data.status, 'queued');           // one at a time
  assert.equal(b.data.queue_position, 1);
  const cb = await s.call('skyline_cancel_job', { job_id: b.data.job_id });
  assert.equal(cb.data.status, 'cancelled');
  const t0 = Date.now();
  const ca = await s.call('skyline_cancel_job', { job_id: a.data.job_id });
  assert.equal(ca.data.status, 'cancelled');
  assert.equal(ca.data.cancelled, true);
  assert.ok(Date.now() - t0 < 10_000);
  const again = await s.call('skyline_cancel_job', { job_id: a.data.job_id });
  assert.equal(again.data.cancelled, false);
});

test('restart: a running job becomes failed, a waiting one runs again', async () => {
  const dir = path.join(os.tmpdir(), `skyline-mcp-restart-${process.pid}`);
  fs.rmSync(dir, { recursive: true, force: true });
  const mk = (id, status) => {
    fs.mkdirSync(path.join(dir, id), { recursive: true });
    fs.writeFileSync(path.join(dir, id, 'deck.yaml'), DECK());
    fs.writeFileSync(path.join(dir, id, 'job.json'), JSON.stringify({
      id, status, submitted_at: new Date().toISOString(), options: [], files: {
        deck: path.join(dir, id, 'deck.yaml'), result_json: path.join(dir, id, 'result.json'),
        report: path.join(dir, id, 'report.txt'), stderr: path.join(dir, id, 'stderr.txt') },
    }));
  };
  mk('r1', 'running');
  mk('q1', 'queued');
  const old = new Date(Date.now() - 30 * 24 * 3600_000).toISOString();
  fs.mkdirSync(path.join(dir, 'old'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'old', 'job.json'), JSON.stringify({ id: 'old', status: 'succeeded', submitted_at: old, finished_at: old }));
  const jm = new JobManager({ jobsDir: dir, exe: () => s.cfg.exe, retentionDays: 7 });
  await jm.init();
  assert.equal(jm.get('r1').status, 'failed');
  assert.equal(jm.get('r1').error.code, 'INTERRUPTED_BY_RESTART');
  assert.equal(jm.get('old'), null);
  assert.equal(fs.existsSync(path.join(dir, 'old')), false);
  const q = await jm.waitFor('q1', 10_000);
  assert.equal(q.status, 'succeeded');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('get_result: the text report on request', async () => {
  const r = await s.call('skyline_run', { deck_yaml: DECK() });
  const g = await s.call('skyline_get_result', { job_id: r.data.job_id, include_report: true });
  assert.equal(g.data.report_text, 'fake report\n');
  assert.equal(r.data.report_text, undefined);
});
