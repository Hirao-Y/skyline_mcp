// Checking a deck and looking at its geometry, without calculating.

import fsp from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { runSkyline } from '../skyline/cli.js';
import { summarizeScene } from '../skyline/scene.js';
import { makeTempDir, prepareDeck, relabel, ToolError } from '../workspace.js';
import { ok, guarded, requireSkyline, checkStarted } from './common.js';
import { text } from '../text/index.js';

/** The two ways of giving a deck, described in the server's language. */
export function deckInput(lang) {
  const P = text(lang).deckParams;
  return {
    deck_yaml: z.string().optional().describe(P.deck_yaml),
    deck_path: z.string().optional().describe(P.deck_path),
  };
}

function cleanError(e, deck) {
  const out = { code: e.code, message: relabel(e.message, deck) };
  if (e.line !== undefined) out.line = e.line;
  if (e.col !== undefined) out.col = e.col;
  if (e.where && !(deck.fromText && e.where === deck.file)) out.where = relabel(e.where, deck);
  return out;
}

/**
 * Run "skyline <deck> --validate" in a fresh folder and sort the outcome.
 * The caller must call cleanup() (the folder holds the deck and any scene files).
 */
export async function validateDeck(args, ctx, extraArgs = []) {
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
      deck,
      exe: loc.exe,
      dir: tmp.dir,
      cleanup: tmp.cleanup,
    };
  } catch (e) {
    await tmp.cleanup();
    throw e;
  }
}

export function registerDeckTools(server, ctx) {
  const L = text(ctx.cfg.lang);
  const TV = L.tools.skyline_validate;
  const TG = L.tools.skyline_geometry;

  server.registerTool('skyline_validate', {
    title: TV.title,
    description: TV.description,
    inputSchema: deckInput(ctx.cfg.lang),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_validate', async (args) => {
    const r = await validateDeck(args, ctx);
    await r.cleanup();
    const out = { valid: r.valid, cases: r.cases, errors: r.errors };
    if (r.warnings.length) out.warnings = r.warnings;
    if (r.notes.length) out.notes = r.notes;
    out.next_step = r.valid ? L.next.valid : L.next.invalid;
    return ok(out);
  }));

  server.registerTool('skyline_geometry', {
    title: TG.title,
    description: TG.description,
    inputSchema: deckInput(ctx.cfg.lang),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_geometry', async (args) => {
    const r = await validateDeck(args, ctx, ['--out-scene-json', 'scene.json']);
    try {
      if (!r.valid) {
        return ok({ valid: false, errors: r.errors, next_step: L.next.invalid });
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
