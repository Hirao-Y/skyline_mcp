import { z } from 'zod';
import { SOURCES, spectrumYaml } from '../data/sources.js';
import { ToolError } from '../workspace.js';
import { ok, guarded } from './common.js';
import { text } from '../text/index.js';

export function registerSources(server, ctx) {
  const T = text(ctx.cfg.lang).tools.skyline_get_source_spectrum;
  const pick = (o) => (o ? o[ctx.cfg.lang] || o.en : null);

  server.registerTool('skyline_get_source_spectrum', {
    title: T.title,
    description: T.description,
    inputSchema: { name: z.string().max(200).optional().describe(T.params.name) },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_get_source_spectrum', async ({ name }) => {
    if (!name) {
      return ok({
        spectra: SOURCES.map((s) => ({
          name: s.name, particle: s.particle, title: pick(s.title),
          intervals: s.spectrum.energies.length - 1, example: s.example,
        })),
      });
    }
    const s = SOURCES.find((x) => x.name === name.trim());
    if (!s) {
      throw new ToolError('SPECTRUM_NOT_FOUND', `No spectrum named "${name}".`,
        'Available: ' + SOURCES.map((x) => x.name).join(', '));
    }
    return ok({
      name: s.name,
      particle: s.particle,
      title: pick(s.title),
      origin: pick(s.origin),
      notes: pick(s.notes),
      example: s.example,
      normalised_to: 1,
      spectrum: { biased: false, ...s.spectrum, total_intensity: 1 },
      deck_yaml_fragment: spectrumYaml(s),
    });
  }));
}
