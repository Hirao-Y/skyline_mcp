// The HTTP entry, against the stand-in for SKYLINE.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createContext } from '../src/server.js';
import { loadConfig } from '../src/config.js';
import { createHttpServer } from '../src/http/server.js';
import { resolveHttpConfig } from '../src/http/config.js';
import { FAKE_EXE } from './helpers.mjs';

const TOKEN = 'a-test-token-of-enough-length-1234';
const workDir = path.join(os.tmpdir(), `skyline-mcp-httptest-${process.pid}`);
const servers = [];
after(async () => {
  for (const s of servers) await new Promise((r) => s.close(r));
  fs.rmSync(workDir, { recursive: true, force: true });
});

async function start(henv = {}) {
  const hcfg = resolveHttpConfig({ SKYLINE_MCP_HTTP_PORT: '0', ...henv });
  assert.deepEqual(hcfg.errors, []);
  const ctx = createContext(loadConfig({ SKYLINE_EXE: FAKE_EXE, SKYLINE_MCP_WORKDIR: workDir }));
  await ctx.jobs.init();
  const srv = createHttpServer(ctx, hcfg);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  servers.push(srv);
  return `http://127.0.0.1:${srv.address().port}`;
}

async function client(base, token) {
  const c = new Client({ name: 'http-test', version: '0' });
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  await c.connect(new StreamableHTTPClientTransport(new URL(base + '/mcp'), { requestInit: { headers } }));
  return c;
}

test('settings: a token is required when the server can be reached from outside', () => {
  assert.equal(resolveHttpConfig({}).errors.length, 0);
  assert.equal(resolveHttpConfig({}).port, 3940);
  assert.equal(resolveHttpConfig({ SKYLINE_MCP_HTTP_HOST: '0.0.0.0' }).errors.length, 1);
  assert.equal(resolveHttpConfig({ SKYLINE_MCP_HTTP_ALLOWED_HOSTS: 'mcp.example.com' }).errors.length, 1);
  assert.equal(resolveHttpConfig({ SKYLINE_MCP_HTTP_HOST: '0.0.0.0', SKYLINE_MCP_HTTP_TOKEN: 'short' }).errors.length, 1);
  const ok = resolveHttpConfig({ SKYLINE_MCP_HTTP_HOST: '0.0.0.0', SKYLINE_MCP_HTTP_TOKEN: TOKEN });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.exposed, true);
  assert.equal(resolveHttpConfig({ SKYLINE_MCP_HTTP_PORT: 'x' }).errors.length, 1);
});

test('health, and the tools over HTTP without a token on this computer', async () => {
  const base = await start();
  const h = await (await fetch(base + '/health')).json();
  assert.equal(h.status, 'ok');
  assert.equal(h.name, 'skyline-mcp');
  const c = await client(base);
  const { tools } = await c.listTools();
  assert.equal(tools.length, 10);
  const r = await c.callTool({ name: 'skyline_info', arguments: {} });
  assert.equal(r.structuredContent.skyline.found, true);
  await c.close();
});

test('jobs are shared between requests', async () => {
  const base = await start();
  const deck = 'schema_version: 3\ncases:\n  - title: "a"\n    building: {}\n# SLOW1\n';
  const c1 = await client(base);
  const r = await c1.callTool({ name: 'skyline_run', arguments: { deck_yaml: deck, wait_seconds: 0 } });
  assert.equal(r.structuredContent.status, 'running');
  await c1.close();
  const c2 = await client(base);
  let g;
  for (let i = 0; i < 40; i++) {
    g = await c2.callTool({ name: 'skyline_get_result', arguments: { job_id: r.structuredContent.job_id } });
    if (g.structuredContent.status !== 'running') break;
    await new Promise((res) => setTimeout(res, 100));
  }
  assert.equal(g.structuredContent.status, 'succeeded');
  await c2.close();
});

test('the token is checked', async () => {
  const base = await start({ SKYLINE_MCP_HTTP_TOKEN: TOKEN });
  const post = (headers) => fetch(base + '/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
  assert.equal((await post({})).status, 401);
  assert.equal((await post({ Authorization: 'Bearer wrong-token-wrong-token' })).status, 401);
  const c = await client(base, TOKEN);
  assert.equal((await c.listTools()).tools.length, 10);
  await c.close();
});

test('Host, Origin, method and path are checked', async () => {
  const base = await start();
  const port = new URL(base).port;
  const http = await import('http');
  const raw = (opts) => new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, ...opts }, (res) => { res.resume(); resolve(res.statusCode); });
    req.end(opts.body || '');
  });
  assert.equal(await raw({ path: '/health', headers: { Host: 'evil.example.com' } }), 403);
  assert.equal(await raw({ method: 'POST', path: '/mcp', headers: { Origin: 'https://evil.example.com' } }), 403);
  assert.equal(await raw({ method: 'GET', path: '/mcp' }), 405);
  assert.equal(await raw({ path: '/nothing' }), 404);
  assert.equal(await raw({ method: 'POST', path: '/mcp', headers: { 'Content-Type': 'application/json' }, body: '{not json' }), 400);
});
