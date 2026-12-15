// MCP over HTTP (Streamable HTTP), the same scheme as poker-mcp's httpServer.js.
//
// Stateless: for each POST /mcp a protocol server and a transport are made and dropped.
// They all share one context (settings and the JobManager), so a job started by one
// request is found by the next.  Replies are plain JSON (enableJsonResponse), which passes
// proxies and tunnels easily.
//
//   POST /mcp     MCP requests (Authorization: Bearer <SKYLINE_MCP_HTTP_TOKEN>)
//   GET  /health  liveness (no authentication; name, version and state only)

import http from 'http';
import crypto from 'crypto';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createServer, VERSION } from '../server.js';
import { hostnameOf } from './config.js';
import { log } from '../util/log.js';

export const MCP_PATH = '/mcp';
const MAX_BODY_BYTES = 4 * 1024 * 1024;

function sendJson(res, status, obj, headers = {}) {
  if (res.headersSent) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(JSON.stringify(obj));
}

function rpcError(res, status, code, message, headers = {}) {
  sendJson(res, status, { jsonrpc: '2.0', error: { code, message }, id: null }, headers);
}

/** Compare hashes, so that neither the length nor the content leaks through timing. */
function tokenMatches(given, expected) {
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * @param {object} ctx   from createContext()
 * @param {ReturnType<import('./config.js').resolveHttpConfig>} hcfg
 */
export function createHttpServer(ctx, hcfg) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    const remote = req.socket.remoteAddress;
    try {
      // Host header check (DNS rebinding), /health included.
      if (hcfg.allowedHosts) {
        const name = hostnameOf(req.headers.host);
        if (!hcfg.allowedHosts.includes(name)) {
          log.warn('HTTP: Host refused', { host: req.headers.host, remote });
          return rpcError(res, 403, -32000, `Host not allowed: ${req.headers.host || '(none)'}`);
        }
      }

      if (url.pathname === '/health') {
        if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' }, { Allow: 'GET' });
        const jobs = ctx.jobs.list();
        return sendJson(res, 200, {
          status: 'ok', name: 'skyline-mcp', version: VERSION,
          jobs: { running: jobs.filter((j) => j.status === 'running').length, queued: jobs.filter((j) => j.status === 'queued').length },
        });
      }
      if (url.pathname !== MCP_PATH) return sendJson(res, 404, { error: 'not found' });

      // Browsers send Origin; MCP clients do not.
      if (req.headers.origin) {
        log.warn('HTTP: request with Origin refused', { origin: req.headers.origin, remote });
        return rpcError(res, 403, -32000, 'Requests from browsers are not accepted');
      }

      if (hcfg.token) {
        const auth = req.headers.authorization || '';
        const m = /^Bearer\s+(.+)$/i.exec(auth);
        if (!m || !tokenMatches(m[1].trim(), hcfg.token)) {
          log.warn('HTTP: authentication failed', { remote, hasAuth: Boolean(auth) });
          return rpcError(res, 401, -32001, 'Unauthorized', { 'WWW-Authenticate': 'Bearer' });
        }
      }

      // Stateless: no GET stream for server notifications, no DELETE of a session.
      if (req.method !== 'POST') return rpcError(res, 405, -32000, 'Method not allowed', { Allow: 'POST' });

      let body;
      try {
        body = JSON.parse(await readBody(req));
      } catch (e) {
        if (e.status === 413) return rpcError(res, 413, -32000, 'Request body too large');
        return rpcError(res, 400, -32700, 'Parse error');
      }

      const { server: mcp } = createServer({ ctx });
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => {
        transport.close().catch(() => {});
        mcp.close().catch(() => {});
      });
      await mcp.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (error) {
      log.error('HTTP: error while handling a request', { error: error.message, stack: error.stack });
      rpcError(res, 500, -32603, 'Internal server error');
    }
  });
  // skyline_run may wait up to 120 s for a result: do not cut requests at Node's default.
  server.requestTimeout = 0;
  server.headersTimeout = 60_000;
  return server;
}
