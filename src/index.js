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
  const transport = new StdioServerTransport();
  // When the client goes away, stop the calculations of this server: a SKYLINE left
  // running would keep every core busy.  (Their jobs are marked failed at the next start.)
  const stop = () => { ctx.jobs?.shutdown(); };
  transport.onclose = () => { stop(); setTimeout(() => process.exit(0), 500); };
  process.on('exit', stop);
  process.on('SIGINT', () => { stop(); process.exit(0); });
  process.on('SIGTERM', () => { stop(); process.exit(0); });
  await server.connect(transport);
}

process.on('unhandledRejection', (r) => {
  log.error('unhandled rejection', { reason: r?.message || String(r) });
});

main().catch((e) => {
  log.error('could not start', { error: e.message });
  process.exit(1);
});
