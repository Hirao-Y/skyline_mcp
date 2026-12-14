import fs from 'fs';
import { locateSkyline, installFiles, runSkyline } from '../skyline/cli.js';
import { ok } from './common.js';
import { guarded } from './common.js';

export function registerInfo(server, ctx) {
  server.registerTool('skyline_info', {
    title: 'SKYLINE installation check',
    description:
      'Check that the SKYLINE program and its data are found, and report their versions and this '
      + 'server\'s settings. Call this first when another SKYLINE tool reports SKYLINE_NOT_FOUND or a data error.',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_info', async () => {
    const { cfg, version } = ctx;
    const loc = locateSkyline(cfg);
    const problems = [];
    const out = {
      server: { name: 'skyline-mcp', version },
      skyline: { found: !!loc.exe, exe: loc.exe, located_by: loc.how, version: null, about: [] },
      data: { found: null, version: null, form: null, dir_setting: cfg.dataDir },
      distribution: null,
      settings: {
        work_dir: cfg.workDir,
        default_threads: cfg.threads ?? 'all cores (SKYLINE default)',
        deck_paths_allowed: cfg.allowPaths,
      },
      problems,
    };
    if (!loc.exe) {
      problems.push(loc.problem);
      return ok(out);
    }

    const v = await runSkyline(loc.exe, ['--version'], { timeoutMs: 15_000, dataDir: cfg.dataDir });
    if (v.spawnError || v.exitCode !== 0) {
      problems.push(`"${loc.exe} --version" failed: ${v.spawnError || v.stderr.trim() || 'exit code ' + v.exitCode}`);
    } else {
      const lines = v.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const m = lines[0]?.match(/^SKYLINE\s+(\S+)/i);
      out.skyline.version = m ? m[1] : lines[0] ?? null;
      out.skyline.about = lines.slice(1);
    }

    const d = await runSkyline(loc.exe, ['--data-info'], { timeoutMs: 15_000, dataDir: cfg.dataDir });
    const dm = d.stdout.match(/data\s+(\S+)\s+(\S+)/);
    if (d.exitCode === 0 && dm && dm[1] !== '?') {
      out.data = { ...out.data, found: true, version: dm[1], form: dm[2] };
    } else {
      out.data.found = false;
      problems.push('The SKYLINE data were not found. Keep the "data" folder of the distribution next to the '
        + 'executable, or set SKYLINE_DATA to its location.');
    }

    const files = installFiles(cfg, loc.installDir);
    out.distribution = {
      examples_dir: files.examplesDir,
      examples_found: !!files.examplesDir && fs.existsSync(files.examplesDir),
      schema_file: files.schemaFile,
      schema_found: !!files.schemaFile && fs.existsSync(files.schemaFile),
    };
    if (!out.distribution.examples_found) problems.push('The example decks were not found (examples folder of the distribution).');
    if (!out.distribution.schema_found) problems.push('The input schema was not found (schema folder of the distribution).');
    return ok(out);
  }));
}
