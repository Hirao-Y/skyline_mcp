// The MCP server: one place where every tool is registered.  The transports
// (stdio now, HTTP later) each create a server from here.

import fs from 'fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { loadConfig } from './config.js';
import { registerInfo } from './tools/info.js';
import { registerGuide } from './tools/guide.js';
import { registerExamples } from './tools/examples.js';
import { registerDeckTools } from './tools/deck.js';
import { registerSources } from './tools/sources.js';
import { registerJobTools } from './tools/jobs.js';
import { text } from './text/index.js';

export const VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version || '0.0.0';
  } catch {
    return '0.0.0';
  }
})();

/** @param {{cfg?: object}} [opt] */
export function createServer(opt = {}) {
  const cfg = opt.cfg || loadConfig();
  const ctx = { cfg, version: VERSION };
  const server = new McpServer(
    { name: 'skyline-mcp', version: VERSION },
    { capabilities: { tools: {} }, instructions: text(cfg.lang).instructions },
  );
  registerInfo(server, ctx);
  registerGuide(server, ctx);
  registerExamples(server, ctx);
  registerSources(server, ctx);
  registerDeckTools(server, ctx);
  registerJobTools(server, ctx);
  return { server, ctx };
}
