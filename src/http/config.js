// Settings of the HTTP entry (src/http.js), the same scheme as poker-mcp.
//
//   SKYLINE_MCP_HTTP_HOST           address to listen on (default 127.0.0.1: this computer only)
//   SKYLINE_MCP_HTTP_PORT           port (default 3940; poker-mcp uses 3939)
//   SKYLINE_MCP_HTTP_TOKEN          token every request must carry (Authorization: Bearer <token>)
//   SKYLINE_MCP_HTTP_ALLOWED_HOSTS  Host names accepted (comma-separated: the public name of a tunnel ...)
//
// When the server can be reached from outside (not listening on loopback, or an outside Host
// name allowed), a token is required and the server does not start without one.  Then decks
// are accepted as text only: a file path would let a caller read files of the server.

const LOOPBACK_NAMES = ['localhost', '127.0.0.1', '::1', '[::1]'];
export const DEFAULT_HTTP_PORT = 3940;
export const MIN_TOKEN_LENGTH = 16;

export function isLoopbackHost(name) {
  if (!name) return false;
  const n = String(name).toLowerCase();
  return LOOPBACK_NAMES.includes(n) || /^127\.\d+\.\d+\.\d+$/.test(n);
}

/** The name part of a Host header ("example.com:443", "[::1]:3940"). */
export function hostnameOf(hostHeader) {
  if (!hostHeader) return '';
  const h = String(hostHeader).trim().toLowerCase();
  if (h.startsWith('[')) {
    const end = h.indexOf(']');
    return end > 0 ? h.slice(0, end + 1) : h;
  }
  const colon = h.lastIndexOf(':');
  return colon > 0 && h.indexOf(':') === colon ? h.slice(0, colon) : h;
}

/** @returns {{host, port, token, allowedHosts: string[]|null, exposed: boolean, errors: string[], warnings: string[]}} */
export function resolveHttpConfig(env = process.env) {
  const errors = [];
  const warnings = [];
  const host = (env.SKYLINE_MCP_HTTP_HOST || '127.0.0.1').trim();

  let port = DEFAULT_HTTP_PORT;
  if (env.SKYLINE_MCP_HTTP_PORT !== undefined && env.SKYLINE_MCP_HTTP_PORT !== '') {
    port = Number(env.SKYLINE_MCP_HTTP_PORT);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      errors.push(`SKYLINE_MCP_HTTP_PORT is not a valid port: ${env.SKYLINE_MCP_HTTP_PORT}`);
    }
  }

  const token = env.SKYLINE_MCP_HTTP_TOKEN ? String(env.SKYLINE_MCP_HTTP_TOKEN).trim() : '';
  if (token && token.length < MIN_TOKEN_LENGTH) {
    errors.push(`SKYLINE_MCP_HTTP_TOKEN is too short (at least ${MIN_TOKEN_LENGTH} characters; 32 or more random characters recommended)`);
  }

  const extra = (env.SKYLINE_MCP_HTTP_ALLOWED_HOSTS || '').split(',').map((s) => hostnameOf(s)).filter(Boolean);
  const exposed = !isLoopbackHost(host) || extra.some((h) => !isLoopbackHost(h));
  if (exposed && !token) {
    errors.push('The server can be reached from outside (SKYLINE_MCP_HTTP_HOST is not loopback, or '
      + 'SKYLINE_MCP_HTTP_ALLOWED_HOSTS names an outside host): SKYLINE_MCP_HTTP_TOKEN is required.');
  }

  let allowedHosts;
  if (extra.length > 0) allowedHosts = [...new Set([...LOOPBACK_NAMES, ...extra])];
  else if (isLoopbackHost(host)) allowedHosts = [...LOOPBACK_NAMES];
  else {
    allowedHosts = null;
    warnings.push('SKYLINE_MCP_HTTP_ALLOWED_HOSTS is not set, so the Host header is not checked (the token still protects the server).');
  }
  return { host, port, token, allowedHosts, exposed, errors, warnings };
}
