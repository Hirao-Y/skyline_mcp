// The MCP server: one place where every tool is registered.  The transports
// (stdio now, HTTP later) each create a server from here.

import fs from 'fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { loadConfig } from './config.js';
import { registerInfo } from './tools/info.js';
import { registerGuide } from './tools/guide.js';
import { registerExamples } from './tools/examples.js';
import { registerDeckTools } from './tools/deck.js';

export const VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version || '0.0.0';
  } catch {
    return '0.0.0';
  }
})();

const INSTRUCTIONS = `SKYLINE computes skyshine dose rates (radiation scattered in the air over and through a
box-shaped building) with the line-beam response function method. These tools call the SKYLINE
program installed on this computer.
Typical use: skyline_list_examples / skyline_get_example to start from an example, skyline_get_input_guide
for the deck format, skyline_validate to check a deck, skyline_geometry to confirm the geometry.
Dose rates are per hour (pSv/h or pGy/h) and include the source strength in the deck. Always report the
statistical error and the warnings with any number. The safety factor F is on by default; turn it off only
when the user asks, and say so with the result.`;

/** @param {{cfg?: object}} [opt] */
export function createServer(opt = {}) {
  const cfg = opt.cfg || loadConfig();
  const ctx = { cfg, version: VERSION };
  const server = new McpServer(
    { name: 'skyline-mcp', version: VERSION },
    { capabilities: { tools: {} }, instructions: INSTRUCTIONS },
  );
  registerInfo(server, ctx);
  registerGuide(server, ctx);
  registerExamples(server, ctx);
  registerDeckTools(server, ctx);
  return { server, ctx };
}
