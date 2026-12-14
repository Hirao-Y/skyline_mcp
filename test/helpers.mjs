// Connect a test client to a server built in this process.
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/server.js';
import { loadConfig } from '../src/config.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const FAKE_EXE = path.join(here, 'fixtures', 'install', 'fake-skyline.mjs');

export async function connect(env = {}) {
  const cfg = loadConfig({
    SKYLINE_EXE: FAKE_EXE,
    SKYLINE_MCP_WORKDIR: path.join(os.tmpdir(), 'skyline-mcp-test'),
    ...env,
  });
  const { server } = createServer({ cfg });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return {
    client,
    cfg,
    call: async (name, args = {}) => {
      const r = await client.callTool({ name, arguments: args });
      return { ...r, data: r.structuredContent ?? JSON.parse(r.content[0].text) };
    },
    close: async () => { await client.close(); await server.close(); },
  };
}
