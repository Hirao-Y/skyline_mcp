// Check a built bundle the way a client installs it: unpack it, turn its manifest into the
// command line with the same code Claude Desktop uses (@anthropic-ai/mcpb), start it and
// call a few tools.
//   node scripts/check-mcpb.mjs dist/skyline-mcp-<version>.mcpb <path of skyline executable>

import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { getMcpConfigForManifest } from '@anthropic-ai/mcpb';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const [bundle, exe] = process.argv.slice(2);
if (!bundle || !exe) {
  console.error('usage: node scripts/check-mcpb.mjs <bundle.mcpb> <skyline executable>');
  process.exit(2);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skyline-mcpb-'));
execFileSync(process.execPath, [path.join(root, 'node_modules', '@anthropic-ai', 'mcpb', 'dist', 'cli', 'cli.js'),
  'unpack', path.resolve(bundle), dir], { stdio: 'inherit' });
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));

// The user chose only the executable; the optional settings keep their defaults.
const cfg = await getMcpConfigForManifest({
  manifest, extensionPath: dir, systemDirs: { HOME: os.homedir() },
  userConfig: { skyline_exe: path.resolve(exe) }, pathSeparator: path.sep,
});
console.log('server command:', JSON.stringify(cfg, null, 1));

const client = new Client({ name: 'mcpb-check', version: '0' });
const command = cfg.command === 'node' ? process.execPath : cfg.command;
await client.connect(new StdioClientTransport({ command, args: cfg.args, env: { ...process.env, ...cfg.env }, stderr: 'inherit' }));
const call = async (name, args = {}) => (await client.callTool({ name, arguments: args })).structuredContent;

const { tools } = await client.listTools();
const info = await call('skyline_info');
const ex = await call('skyline_list_examples');
const g = await call('skyline_get_input_guide');
console.log(JSON.stringify({
  tools: tools.length,
  language: g.lang,
  skyline: info.skyline,
  data: info.data,
  problems: info.problems,
  examples: ex.examples?.length,
}, null, 1));
await client.close();
fs.rmSync(dir, { recursive: true, force: true });
const okay = tools.length === manifest.tools.length && info.skyline.found && info.problems.length === 0 && g.lang === 'ja';
console.log(okay ? 'BUNDLE OK' : 'BUNDLE PROBLEM');
process.exit(okay ? 0 : 1);
