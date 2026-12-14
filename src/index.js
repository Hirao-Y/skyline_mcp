#!/usr/bin/env node
// skyline-mcp over standard input/output (Claude Desktop, Claude Code and other MCP clients).

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer, VERSION } from './server.js';
import { locateSkyline } from './skyline/cli.js';
import { log } from './util/log.js';

async function main() {
  const { server, ctx } = createServer();
  const loc = locateSkyline(ctx.cfg);
  if (loc.exe) log.info(`skyline-mcp ${VERSION}; SKYLINE: ${loc.exe}`);
  else log.warn(`skyline-mcp ${VERSION}; ${loc.problem}`);
  await server.connect(new StdioServerTransport());
}

process.on('unhandledRejection', (r) => {
  log.error('unhandled rejection', { reason: r?.message || String(r) });
});

main().catch((e) => {
  log.error('could not start', { error: e.message });
  process.exit(1);
});
