// Checking a deck and looking at its geometry, without calculating.

import fsp from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { runSkyline } from '../skyline/cli.js';
import { summarizeScene } from '../skyline/scene.js';
import { makeTempDir, prepareDeck, relabel, ToolError } from '../workspace.js';
import { ok, guarded, requireSkyline, checkStarted } from './common.js';

export const deckInput = {
  deck_yaml: z.string().optional().describe('the deck text (YAML). Give this or deck_path.'),
  deck_path: z.string().optional().describe('full path of a deck file on this computer. Give this or deck_yaml.'),
};

function cleanError(e, deck) {
  const out = { code: e.code, message: relabel(e.message, deck) };
  if (e.line !== undefined) out.line = e.line;
  if (e.col !== undefined) out.col = e.col;
  if (e.where && !(deck.fromText && e.where === deck.file)) out.where = relabel(e.where, deck);
  return out;
}

/**
 * Run "skyline <deck> --validate" and sort the outcome.
 * @returns {Promise<{valid: boolean, cases: number|null, errors: object[], warnings: object[], notes: string[], dir: string}>}
 */
async function validateDeck(args, ctx, extraArgs = []) {
  const { cfg } = ctx;
  const loc = requireSkyline(cfg);
  const tmp = await makeTempDir(cfg.workDir, 'check');
  try {
    const deck = await prepareDeck(args, cfg, tmp.dir);
    const res = await runSkyline(loc.exe,
      [deck.file, '--validate', '--error-format', 'json', '--lang', 'en', ...extraArgs],
      { cwd: tmp.dir, timeoutMs: 60_000, dataDir: cfg.dataDir });
    checkStarted(res, loc.exe);

    const errors = res.errors.map((e) => cleanError(e, deck));
    const warnings = res.warnings.map((w) => (w.message ? { ...w, message: relabel(w.message, deck) } : w));
    const notes = res.notes.map((n) => relabel(n, deck));

    if (res.exitCode === 1) {
      // Command-line or data problem: not the deck's fault.
      const e = errors[0];
      throw new ToolError(e?.code || 'CLI_ERROR', e?.message || res.stderr.trim() || 'SKYLINE stopped with exit code 1.');
    }
    if (res.exitCode === 3) {
      const e = errors[0];
      throw new ToolError(e?.code || 'IO_ERROR', e?.message || 'SKYLINE could not write its output.');
    }
    const m = res.stdout.match(/is valid \((\d+) cases?\)/);
    return {
      valid: res.exitCode === 0,
      cases: m ? Number(m[1]) : null,
      errors, warnings, notes,
      dir: tmp.dir,
      cleanup: tmp.cleanup,
    };
  } catch (e) {
    await tmp.cleanup();
    throw e;
  }
}

export function registerDeckTools(server, ctx) {
  server.registerTool('skyline_validate', {
    title: 'Check a SKYLINE deck',
    description:
      'Read and check a SKYLINE input deck without calculating (a few milliseconds). Returns valid: true '
      + 'with the number of cases, or the errors with code, message, line and column (line and column refer '
      + 'to the deck text as given). Always check a deck before running it.',
    inputSchema: deckInput,
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_validate', async (args) => {
    const r = await validateDeck(args, ctx);
    await r.cleanup();
    const out = { valid: r.valid, cases: r.cases, errors: r.errors };
    if (r.warnings.length) out.warnings = r.warnings;
    if (r.notes.length) out.notes = r.notes;
    out.next_step = r.valid
      ? 'Look at the geometry with skyline_geometry, then run the calculation.'
      : 'Fix the errors (see skyline_get_input_guide or an example) and check again.';
    return ok(out);
  }));

  server.registerTool('skyline_geometry', {
    title: 'Geometry of a SKYLINE deck',
    description:
      'Check a deck and return, for each case, the geometry as SKYLINE reads it: inner bounds of the '
      + 'building (m), every face with material and thickness (cm) and any sections (windows, doors), the '
      + 'source points and the detector positions with their horizontal distance from the building centre. '
      + 'Use it to confirm that the deck describes what was intended before calculating.',
    inputSchema: deckInput,
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_geometry', async (args) => {
    const r = await validateDeck(args, ctx, ['--out-scene-json', 'scene.json']);
    try {
      if (!r.valid) {
        return ok({ valid: false, errors: r.errors, next_step: 'Fix the errors and try again.' });
      }
      const files = (await fsp.readdir(r.dir))
        .filter((n) => /^scene(_\d+)?\.json$/.test(n))
        .sort((a, b) => (Number(a.match(/_(\d+)/)?.[1] || 0) - Number(b.match(/_(\d+)/)?.[1] || 0)));
      const cases = [];
      for (const f of files) {
        cases.push(summarizeScene(JSON.parse(await fsp.readFile(path.join(r.dir, f), 'utf8'))));
      }
      const out = {
        valid: true,
        units: { length: 'm', wall_thickness: 'cm' },
        note: 'Lengths are converted to metres and wall thicknesses to centimetres whatever units the deck uses.',
        cases,
      };
      if (r.warnings.length) out.warnings = r.warnings;
      return ok(out);
    } finally {
      await r.cleanup();
    }
  }));
}
