import fs from 'fs';
import fsp from 'fs/promises';
import { z } from 'zod';
import { locateSkyline, installFiles } from '../skyline/cli.js';
import { INPUT_GUIDE, DOSE_TYPES } from '../guide.js';
import { ok, guarded } from './common.js';

export function registerGuide(server, ctx) {
  server.registerTool('skyline_get_input_guide', {
    title: 'How to write a SKYLINE deck',
    description:
      'Return a short guide to the SKYLINE input deck (YAML, schema_version 3): building, walls and '
      + 'materials, source and spectrum forms, detectors and dose types, result-affecting settings, and the '
      + 'terms used for the results. Set include_schema to also get the full JSON schema of the deck '
      + '(about 30 kB) from the installed SKYLINE.',
    inputSchema: {
      include_schema: z.boolean().optional().describe('also return the JSON schema of the deck (default false)'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_get_input_guide', async ({ include_schema = false }) => {
    const out = { guide_markdown: INPUT_GUIDE, dose_types: DOSE_TYPES };
    if (include_schema) {
      const loc = locateSkyline(ctx.cfg);
      const { schemaFile } = installFiles(ctx.cfg, loc.installDir);
      if (schemaFile && fs.existsSync(schemaFile)) {
        out.schema_file = schemaFile;
        out.schema = JSON.parse(await fsp.readFile(schemaFile, 'utf8'));
      } else {
        out.schema = null;
        out.schema_problem = loc.exe
          ? `The schema was not found at ${schemaFile}.`
          : loc.problem;
      }
    }
    return ok(out);
  }));
}
