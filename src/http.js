#!/usr/bin/env node
// skyline-mcp over HTTP (Streamable HTTP).
//
//   node src/http.js        -> http://127.0.0.1:3940/mcp (this computer only, no token)
//
// To use it from elsewhere (another computer, a tunnel), set SKYLINE_MCP_HTTP_TOKEN; see
// src/http/config.js and the README.  The SKYLINE settings are the same as for stdio.

import { createContext } from './server.js';
import { loadConfig } from './config.js';
import { createHttpServer, MCP_PATH } from './http/server.js';
import { resolveHttpConfig } from './http/config.js';
import { locateSkyline } from './skyline/cli.js';
import { log } from './util/log.js';

const say = (msg) => process.stderr.write(`[skyline-mcp-http] ${msg}\n`);

async function main() {
  const hcfg = resolveHttpConfig();
  if (hcfg.errors.length) {
    for (const e of hcfg.errors) say(`setting error: ${e}`);
    process.exit(2);
  }
  for (const w of hcfg.warnings) say(`note: ${w}`);

  const cfg = loadConfig();
  if (hcfg.exposed && cfg.allowPaths) {
    // Callers from outside must not make the server read its own files.
    cfg.allowPaths = false;
    say('reachable from outside: decks are accepted as text only (deck_path is refused)');
  }
  const ctx = createContext(cfg);
  await ctx.jobs.init();
  const loc = locateSkyline(cfg);
  if (!loc.exe) say(`note: ${loc.problem}`);

  const httpServer = createHttpServer(ctx, hcfg);
  await new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(hcfg.port, hcfg.host, resolve);
  });
  const { port } = httpServer.address();
  const shownHost = hcfg.host.includes(':') ? `[${hcfg.host}]` : hcfg.host;
  say(`listening on http://${shownHost}:${port}${MCP_PATH}  (${hcfg.token ? 'token required' : 'no token: this computer only'})`);
  if (hcfg.allowedHosts) say(`Host names accepted: ${hcfg.allowedHosts.join(', ')}`);

  const shutdown = () => {
    ctx.jobs.shutdown();
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('exit', () => ctx.jobs.shutdown());
}

process.on('unhandledRejection', (r) => log.error('unhandled rejection', { reason: r?.message || String(r) }));

main().catch((e) => {
  say(`could not start: ${e.message}`);
  process.exit(1);
});
