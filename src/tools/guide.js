import fs from 'fs';
import fsp from 'fs/promises';
import { z } from 'zod';
import { locateSkyline, installFiles } from '../skyline/cli.js';
import { text, DOSE_TYPES, LANGS } from '../text/index.js';
import { ok, guarded } from './common.js';

export function registerGuide(server, ctx) {
  const T = text(ctx.cfg.lang).tools.skyline_get_input_guide;
  server.registerTool('skyline_get_input_guide', {
    title: T.title,
    description: T.description,
    inputSchema: {
      include_schema: z.boolean().optional().describe(T.params.include_schema),
      lang: z.enum(LANGS).optional().describe(T.params.lang),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_get_input_guide', async ({ include_schema = false, lang }) => {
    const l = lang || ctx.cfg.lang;
    const out = { lang: l, guide_markdown: text(l).guide, dose_types: DOSE_TYPES[l] || DOSE_TYPES.en };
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
