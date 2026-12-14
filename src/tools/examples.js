import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { locateSkyline, installFiles } from '../skyline/cli.js';
import { ToolError } from '../workspace.js';
import { ok, guarded } from './common.js';
import { text } from '../text/index.js';

function examplesDir(cfg) {
  const loc = locateSkyline(cfg);
  const { examplesDir: dir } = installFiles(cfg, loc.installDir);
  if (!dir || !fs.existsSync(dir)) {
    throw new ToolError('EXAMPLES_NOT_FOUND',
      loc.exe ? `No examples folder at ${dir}.` : loc.problem,
      'The examples come with the SKYLINE distribution (examples folder next to the executable).');
  }
  return dir;
}

/** The comment block at the top of an example: English title, Japanese title, description. */
export function describeExample(text) {
  const lines = text.split(/\r?\n/);
  const comments = [];
  for (const l of lines) {
    if (!l.startsWith('#')) break;
    comments.push(l.replace(/^#\s?/, ''));
  }
  const title = comments[0]?.trim() || null;
  const titleJa = comments[1] && /[^\x00-\x7F]/.test(comments[1]) ? comments[1].trim() : null;
  const body = [];
  for (const c of comments.slice(titleJa ? 2 : 1)) {
    if (/^\s*skyline\s+\S+\.ya?ml/.test(c)) break;     // the command-line hint ends the description
    body.push(c);
  }
  const description = body.join('\n').trim() || null;
  return { title, title_ja: titleJa, description };
}

async function listExamples(dir) {
  const names = (await fsp.readdir(dir)).filter((n) => /\.ya?ml$/i.test(n)).sort();
  const out = [];
  for (const n of names) {
    const text = await fsp.readFile(path.join(dir, n), 'utf8');
    const d = describeExample(text);
    out.push({ name: n.replace(/\.ya?ml$/i, ''), title: d.title, title_ja: d.title_ja });
  }
  return out;
}

export function registerExamples(server, ctx) {
  const TL = text(ctx.cfg.lang).tools.skyline_list_examples;
  const TG = text(ctx.cfg.lang).tools.skyline_get_example;
  server.registerTool('skyline_list_examples', {
    title: TL.title,
    description: TL.description,
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_list_examples', async () => {
    const dir = examplesDir(ctx.cfg);
    return ok({ examples: await listExamples(dir) });
  }));

  server.registerTool('skyline_get_example', {
    title: TG.title,
    description: TG.description,
    inputSchema: {
      name: z.string().min(1).max(200).describe(TG.params.name),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, guarded('skyline_get_example', async ({ name }) => {
    const dir = examplesDir(ctx.cfg);
    const list = await listExamples(dir);
    const key = String(name).trim().replace(/\.ya?ml$/i, '');
    let hit = list.find((e) => e.name === key);
    if (!hit && /^\d+$/.test(key)) {
      const matches = list.filter((e) => e.name.split('_')[0] === key.padStart(2, '0'));
      if (matches.length === 1) hit = matches[0];
    }
    if (!hit) {
      throw new ToolError('EXAMPLE_NOT_FOUND', `No example named "${name}".`,
        'Available: ' + list.map((e) => e.name).join(', '));
    }
    const file = fs.readdirSync(dir).find((n) => n.replace(/\.ya?ml$/i, '') === hit.name);
    const text = await fsp.readFile(path.join(dir, file), 'utf8');
    return ok({ name: hit.name, ...describeExample(text), deck_yaml: text });
  }));
}
