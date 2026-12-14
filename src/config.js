// Settings, all from environment variables (so that Claude Desktop, an .mcpb bundle
// or any other MCP client can set them the same way).
//
//   SKYLINE_EXE               path of the SKYLINE executable (default: "skyline" on PATH)
//   SKYLINE_DATA              data folder, passed on to SKYLINE (default: SKYLINE's own search)
//   SKYLINE_MCP_WORKDIR       parent folder for the server's working files
//                             (default: <system temp>/skyline-mcp)
//   SKYLINE_MCP_THREADS       default thread count for calculations (default: SKYLINE's, all cores)
//   SKYLINE_MCP_EXAMPLES_DIR  example decks (default: <folder of the executable>/examples)
//   SKYLINE_MCP_SCHEMA        input JSON schema (default: <folder of the executable>/schema/skyline_deck.schema.json)
//   SKYLINE_MCP_ALLOW_PATHS   "1" (default) lets tools read a deck from a file path; "0" accepts
//                             deck text only (for a server reachable by others, e.g. over HTTP)
//   SKYLINE_MCP_LOG           debug | info | warn | error | silent

import os from 'os';
import path from 'path';

function intOrNull(v) {
  if (v === undefined || v === '') return null;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function nonEmpty(v) {
  return v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim();
}

export function loadConfig(env = process.env) {
  return {
    exe: nonEmpty(env.SKYLINE_EXE),
    dataDir: nonEmpty(env.SKYLINE_DATA),
    workDir: nonEmpty(env.SKYLINE_MCP_WORKDIR) || path.join(os.tmpdir(), 'skyline-mcp'),
    threads: intOrNull(env.SKYLINE_MCP_THREADS),
    examplesDir: nonEmpty(env.SKYLINE_MCP_EXAMPLES_DIR),
    schemaFile: nonEmpty(env.SKYLINE_MCP_SCHEMA),
    allowPaths: (nonEmpty(env.SKYLINE_MCP_ALLOW_PATHS) ?? '1') !== '0',
  };
}
