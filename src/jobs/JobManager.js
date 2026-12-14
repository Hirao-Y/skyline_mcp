// Calculations as jobs (the same scheme as poker-mcp's JobManager).
//
//  - The deck is copied into the job's own folder when the job is submitted; editing the
//    original afterwards does not change a waiting or running job.
//  - All outputs go to that folder: deck.yaml, report.txt, result.json, stderr.txt, job.json.
//  - The state is kept in job.json, so it survives a restart of the server.  A job that was
//    running when the server stopped has lost its process: it is marked failed.  Waiting
//    jobs are queued again.
//  - Finished jobs are removed after retentionDays.

import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { runSkyline } from '../skyline/cli.js';
import { log } from '../util/log.js';

export const TERMINAL = new Set(['succeeded', 'failed', 'cancelled']);

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export class JobManager {
  /**
   * @param {object} o
   * @param {string} o.jobsDir
   * @param {() => string} o.exe          returns the SKYLINE executable when a job starts
   * @param {string|null} [o.dataDir]
   * @param {number} [o.concurrency]
   * @param {number} [o.retentionDays]
   * @param {number} [o.timeoutMs]
   */
  constructor({ jobsDir, exe, dataDir = null, concurrency = 1, retentionDays = 7, timeoutMs = 12 * 3600_000 }) {
    this.jobsDir = jobsDir;
    this.exe = exe;
    this.dataDir = dataDir;
    this.concurrency = Math.max(1, concurrency);
    this.retentionDays = retentionDays;
    this.timeoutMs = timeoutMs;
    this.jobs = new Map();
    this.queue = [];
    this.running = new Map();   // id -> AbortController
    this.waiters = new Map();   // id -> [resolve]
    this.ready = null;
  }

  init() {
    if (!this.ready) this.ready = this._init();
    return this.ready;
  }

  async _init() {
    await fsp.mkdir(this.jobsDir, { recursive: true });
    const requeue = [];
    for (const e of await fsp.readdir(this.jobsDir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      let job;
      try {
        job = JSON.parse(await fsp.readFile(path.join(this.jobsDir, e.name, 'job.json'), 'utf8'));
      } catch {
        continue;   // a folder left half-made: leave it alone
      }
      if (job.status === 'running') {
        job.status = 'failed';
        job.finished_at = new Date().toISOString();
        job.error = {
          code: 'INTERRUPTED_BY_RESTART',
          message: 'The server stopped while this job was running, so the calculation did not finish. Submit it again.',
        };
        await this._save(job);
      } else if (job.status === 'queued') {
        requeue.push(job);
      }
      this.jobs.set(job.id, job);
    }
    requeue.sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
    for (const j of requeue) this.queue.push(j.id);
    await this.cleanup();
    log.info('jobs ready', { dir: this.jobsDir, jobs: this.jobs.size, requeued: requeue.length });
    this._pump();
  }

  dir(id) { return path.join(this.jobsDir, id); }

  async _save(job) {
    const file = path.join(this.dir(job.id), 'job.json');
    const tmp = file + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(job, null, 2), 'utf8');
    await fsp.rename(tmp, file);
  }

  /** Remove finished jobs older than the retention period. */
  async cleanup(now = Date.now()) {
    const limit = this.retentionDays * 24 * 3600_000;
    for (const job of [...this.jobs.values()]) {
      if (!TERMINAL.has(job.status) || !job.finished_at) continue;
      if (now - Date.parse(job.finished_at) <= limit) continue;
      try {
        await fsp.rm(this.dir(job.id), { recursive: true, force: true });
        this.jobs.delete(job.id);
      } catch (e) {
        log.warn('could not remove an old job', { id: job.id, error: e.message });
      }
    }
  }

  /**
   * Queue a calculation.
   * @param {object} p
   * @param {string} p.deckFile   the checked deck (copied into the job folder)
   * @param {string} p.deckSource "text" or the original path
   * @param {string[]} p.options  SKYLINE options (without the deck and the output options)
   * @param {object} p.request    what was asked, kept for the record
   * @param {string|null} [p.label]
   */
  async submit({ deckFile, deckSource, options, request, label = null }) {
    await this.init();
    const id = `${stamp()}-${crypto.randomBytes(3).toString('hex')}`;
    const dir = this.dir(id);
    await fsp.mkdir(dir, { recursive: true });
    await fsp.copyFile(deckFile, path.join(dir, 'deck.yaml'));
    const job = {
      id,
      label,
      status: 'queued',
      submitted_at: new Date().toISOString(),
      started_at: null,
      finished_at: null,
      deck_source: deckSource,
      request,
      options,
      exe: null,
      exit_code: null,
      error: null,
      errors: [],
      files: {
        deck: path.join(dir, 'deck.yaml'),
        report: path.join(dir, 'report.txt'),
        result_json: path.join(dir, 'result.json'),
        stderr: path.join(dir, 'stderr.txt'),
      },
    };
    await this._save(job);
    this.jobs.set(id, job);
    this.queue.push(id);
    this._pump();
    return job;
  }

  get(id) { return this.jobs.get(id) || null; }

  list() {
    return [...this.jobs.values()].sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
  }

  queuePosition(id) {
    const i = this.queue.indexOf(id);
    return i < 0 ? null : i + 1;
  }

  /** Resolve when the job has finished, or after ms (with the job as it is then). */
  waitFor(id, ms) {
    const job = this.get(id);
    if (!job || TERMINAL.has(job.status) || ms <= 0) return Promise.resolve(job);
    return new Promise((resolve) => {
      const list = this.waiters.get(id) || [];
      const done = () => { clearTimeout(timer); resolve(this.get(id)); };
      const timer = setTimeout(() => {
        const l = this.waiters.get(id) || [];
        this.waiters.set(id, l.filter((f) => f !== done));
        resolve(this.get(id));
      }, ms);
      list.push(done);
      this.waiters.set(id, list);
    });
  }

  _notify(id) {
    const list = this.waiters.get(id) || [];
    this.waiters.delete(id);
    for (const f of list) f();
  }

  async cancel(id) {
    const job = this.get(id);
    if (!job) return null;
    if (TERMINAL.has(job.status)) return job;
    if (job.status === 'queued') {
      this.queue = this.queue.filter((q) => q !== id);
      job.status = 'cancelled';
      job.finished_at = new Date().toISOString();
      await this._save(job);
      this._notify(id);
      return job;
    }
    const ac = this.running.get(id);
    if (ac) ac.abort();
    return (await this.waitFor(id, 15_000)) || job;
  }

  /** Stop every running calculation (when the server shuts down). */
  shutdown() {
    for (const ac of this.running.values()) ac.abort();
  }

  _pump() {
    while (this.running.size < this.concurrency && this.queue.length) {
      const id = this.queue.shift();
      const job = this.get(id);
      if (!job || job.status !== 'queued') continue;
      const ac = new AbortController();
      this.running.set(id, ac);
      this._run(job, ac).catch((e) => log.error('job failed unexpectedly', { id, error: e.message }))
        .finally(() => {
          this.running.delete(id);
          this._notify(id);
          this._pump();
        });
    }
  }

  async _run(job, ac) {
    const dir = this.dir(job.id);
    job.status = 'running';
    job.started_at = new Date().toISOString();
    let exe;
    try {
      exe = this.exe();
    } catch (e) {
      job.status = 'failed';
      job.finished_at = new Date().toISOString();
      job.error = { code: e.code || 'SKYLINE_NOT_FOUND', message: e.message };
      await this._save(job);
      return;
    }
    job.exe = exe;
    await this._save(job);

    const args = ['deck.yaml', '--out', 'report.txt', '--out-json', 'result.json', '--error-format', 'json', ...job.options];
    const res = await runSkyline(exe, args, {
      cwd: dir, timeoutMs: this.timeoutMs, signal: ac.signal, dataDir: this.dataDir,
    });
    await fsp.writeFile(path.join(dir, 'stderr.txt'), res.stderr || '', 'utf8').catch(() => {});

    job.finished_at = new Date().toISOString();
    job.exit_code = res.exitCode;
    job.errors = res.errors || [];
    job.stderr_warnings = res.warnings || [];
    job.stderr_notes = res.notes || [];
    if (res.aborted) {
      job.status = 'cancelled';
    } else if (res.timedOut) {
      job.status = 'failed';
      job.error = { code: 'TIMEOUT', message: `The calculation was stopped after ${Math.round(this.timeoutMs / 60_000)} minutes.` };
    } else if (res.spawnError) {
      job.status = 'failed';
      job.error = { code: 'SKYLINE_NOT_RUNNABLE', message: `SKYLINE could not be started: ${res.spawnError}` };
    } else if (res.exitCode === 0 && fs.existsSync(job.files.result_json)) {
      job.status = 'succeeded';
    } else {
      job.status = 'failed';
      const e = job.errors[0];
      job.error = {
        code: e?.code || 'RUN_ERROR',
        message: e?.message || `SKYLINE stopped with exit code ${res.exitCode}.`,
      };
    }
    await this._save(job);
    log.info('job finished', { id: job.id, status: job.status, exit: res.exitCode });
  }
}
