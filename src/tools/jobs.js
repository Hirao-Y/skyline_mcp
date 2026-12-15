// Calculating: skyline_run, skyline_get_result, skyline_cancel_job.

import fsp from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { JobManager, TERMINAL } from '../jobs/JobManager.js';
import { summarizeResult } from '../skyline/result.js';
import { ToolError } from '../workspace.js';
import { ok, guarded, requireSkyline } from './common.js';
import { validateDeck } from './deck.js';
import { text } from '../text/index.js';

export const DOSE_TYPE_NAMES = ['eff_AP', 'eff_ISO', 'air_kerma', 'H10', 'skin', 'lens', 'all'];

/** SKYLINE options from the tool's arguments (only what was given). */
export function cliOptions(a, cfg) {
  const o = [];
  if (a.seed !== undefined) o.push('--seed', String(a.seed));
  if (a.angular_histories !== undefined) o.push('--angular-histories', String(a.angular_histories));
  if (a.energy_histories !== undefined) o.push('--energy-histories', String(a.energy_histories));
  if (a.dose_types?.length) o.push('--dose-types', a.dose_types.join(','));
  if (a.room_order !== undefined) o.push('--room-order', String(a.room_order));
  if (a.safety_factor !== undefined) o.push('--safety-factor', a.safety_factor ? 'on' : 'off');
  if (a.enclosure_floor !== undefined) o.push('--enclosure-floor', a.enclosure_floor ? 'on' : 'off');
  if (a.tolerance !== undefined) o.push('--tol', String(a.tolerance));
  if (a.max_rounds !== undefined) o.push('--max-rounds', String(a.max_rounds));
  const threads = a.threads ?? cfg.threads;
  if (threads) o.push('--threads', String(threads));
  o.push('--lang', a.report_lang || cfg.lang);
  return o;
}

const REPORT_LIMIT = 200_000;

const secs = (from, to) => (from ? Math.round(((to ? Date.parse(to) : Date.now()) - Date.parse(from)) / 100) / 10 : null);

/** What a tool returns about a job: its state, and its result when it has one. */
export async function jobView(job, jm, L, opt = {}) {
  const base = {
    job_id: job.id,
    status: job.status,
    label: job.label || undefined,
    submitted_at: job.submitted_at,
    elapsed_s: secs(job.started_at, job.finished_at),
  };
  if (job.status === 'queued') {
    return { ...base, queue_position: jm.queuePosition(job.id), next_step: L.next.queued };
  }
  if (job.status === 'running') {
    const e = base.elapsed_s ?? 0;
    const wait = e < 30 ? 15 : e < 120 ? 30 : 60;
    return { ...base, next_step: L.next.running(wait), note: 'SKYLINE reports no progress while it calculates.' };
  }
  if (job.status === 'cancelled') return { ...base, files: { deck: job.files.deck } };
  if (job.status === 'failed') {
    return {
      ...base,
      error: job.error,
      errors: job.errors?.length ? job.errors : undefined,
      files: { deck: job.files.deck, stderr: job.files.stderr },
    };
  }
  let result;
  try {
    result = JSON.parse(await fsp.readFile(job.files.result_json, 'utf8'));
  } catch (e) {
    throw new ToolError('RESULT_UNREADABLE', `The result of job ${job.id} could not be read: ${e.message}`);
  }
  if (result.schema !== 'skyline.result') {
    throw new ToolError('RESULT_UNREADABLE', `Unexpected result schema "${result.schema}".`);
  }
  const out = {
    ...base,
    ...summarizeResult(result, opt),
    files: { result_json: job.files.result_json, report: job.files.report, deck: job.files.deck },
  };
  if (result.schema_version !== 1) {
    out.note = `The result has schema_version ${result.schema_version}; this server was written for version 1.`;
  }
  if (job.stderr_warnings?.length) out.program_messages = job.stderr_warnings;
  if (opt.include_report) {
    try {
      const t = await fsp.readFile(job.files.report, 'utf8');
      out.report_text = t.length > REPORT_LIMIT ? t.slice(0, REPORT_LIMIT) + '\n[... cut: the report is longer]' : t;
    } catch {
      out.report_text = null;
    }
  }
  return out;
}

/** The one JobManager of a server process (shared by every connection). */
export function createJobManager(cfg) {
  return new JobManager({
    jobsDir: path.join(cfg.workDir, 'jobs'),
    exe: () => requireSkyline(cfg).exe,
    dataDir: cfg.dataDir,
    concurrency: cfg.concurrency,
    retentionDays: cfg.retentionDays,
    timeoutMs: cfg.jobTimeoutMs,
  });
}

export function registerJobTools(server, ctx) {
  const L = text(ctx.cfg.lang);
  const TR = L.tools.skyline_run;
  const TG = L.tools.skyline_get_result;
  const TC = L.tools.skyline_cancel_job;
  const { cfg } = ctx;

  const jm = ctx.jobs;

  const P = TR.params;
  server.registerTool('skyline_run', {
    title: TR.title,
    description: TR.description,
    inputSchema: {
      deck_yaml: z.string().optional().describe(P.deck_yaml),
      deck_path: z.string().optional().describe(P.deck_path),
      seed: z.number().int().optional().describe(P.seed),
      angular_histories: z.number().int().positive().optional().describe(P.angular_histories),
      energy_histories: z.number().int().positive().optional().describe(P.energy_histories),
      dose_types: z.array(z.enum(DOSE_TYPE_NAMES)).optional().describe(P.dose_types),
      room_order: z.number().int().min(0).max(50).optional().describe(P.room_order),
      safety_factor: z.boolean().optional().describe(P.safety_factor),
      enclosure_floor: z.boolean().optional().describe(P.enclosure_floor),
      tolerance: z.number().positive().max(1).optional().describe(P.tolerance),
      max_rounds: z.number().int().min(2).max(1000).optional().describe(P.max_rounds),
      threads: z.number().int().positive().max(1024).optional().describe(P.threads),
      report_lang: z.enum(['en', 'ja']).optional().describe(P.report_lang),
      wait_seconds: z.number().min(0).max(120).optional().describe(P.wait_seconds),
      label: z.string().max(100).optional().describe(P.label),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, guarded('skyline_run', async (args) => {
    await jm.init();
    const v = await validateDeck(args, ctx);
    try {
      if (!v.valid) {
        return ok({ started: false, valid: false, errors: v.errors, next_step: L.next.invalid });
      }
      const request = { ...args };
      delete request.deck_yaml;
      const job = await jm.submit({
        deckFile: v.deck.file,
        deckSource: v.deck.fromText ? 'text' : v.deck.file,
        options: cliOptions(args, cfg),
        request,
        label: args.label || null,
      });
      const after = await jm.waitFor(job.id, Math.round((args.wait_seconds ?? 20) * 1000));
      return ok({ started: true, ...(await jobView(after, jm, L)) });
    } finally {
      await v.cleanup();
    }
  }));

  const G = TG.params;
  server.registerTool('skyline_get_result', {
    title: TG.title,
    description: TG.description,
    inputSchema: {
      job_id: z.string().max(100).optional().describe(G.job_id),
      detail: z.enum(['summary', 'detectors', 'full']).optional().describe(G.detail),
      case: z.number().int().positive().optional().describe(G.case),
      detectors: z.array(z.string()).optional().describe(G.detectors),
      dose_types: z.array(z.string()).optional().describe(G.dose_types),
      include_report: z.boolean().optional().describe(G.include_report),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_get_result', async (args) => {
    await jm.init();
    if (!args.job_id) {
      return ok({
        jobs: jm.list().slice(0, 20).map((j) => ({
          job_id: j.id, status: j.status, label: j.label || undefined,
          submitted_at: j.submitted_at, elapsed_s: secs(j.started_at, j.finished_at),
        })),
      });
    }
    const job = jm.get(args.job_id);
    if (!job) throw new ToolError('JOB_NOT_FOUND', `No job ${args.job_id}.`, 'Call skyline_get_result without job_id to list the jobs.');
    return ok(await jobView(job, jm, L, args));
  }));

  server.registerTool('skyline_cancel_job', {
    title: TC.title,
    description: TC.description,
    inputSchema: { job_id: z.string().max(100).describe(TC.params.job_id) },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, guarded('skyline_cancel_job', async ({ job_id }) => {
    await jm.init();
    const before = jm.get(job_id);
    if (!before) throw new ToolError('JOB_NOT_FOUND', `No job ${job_id}.`);
    const wasTerminal = TERMINAL.has(before.status);
    const job = await jm.cancel(job_id);
    return ok({
      job_id,
      status: job.status,
      cancelled: !wasTerminal && job.status === 'cancelled',
      note: wasTerminal ? `The job had already finished (${before.status}).` : undefined,
    });
  }));
}
