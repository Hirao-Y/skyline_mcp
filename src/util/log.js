// Logging goes to standard error only: standard output carries the MCP protocol.
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };
const threshold = LEVELS[(process.env.SKYLINE_MCP_LOG || 'info').toLowerCase()] ?? LEVELS.info;

function write(level, msg, extra) {
  if (LEVELS[level] < threshold) return;
  let line = `[skyline-mcp] ${level}: ${msg}`;
  if (extra !== undefined) {
    try { line += ' ' + JSON.stringify(extra); } catch { /* ignore */ }
  }
  process.stderr.write(line + '\n');
}

export const log = {
  debug: (m, e) => write('debug', m, e),
  info: (m, e) => write('info', m, e),
  warn: (m, e) => write('warn', m, e),
  error: (m, e) => write('error', m, e),
};
