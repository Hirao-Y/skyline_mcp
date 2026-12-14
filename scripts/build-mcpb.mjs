// Build the Claude Desktop bundle (.mcpb): dist/skyline-mcp-<version>.mcpb
//   npm run build:mcpb
// The bundle holds this server with its production dependencies only.  SKYLINE itself
// (executable and data) is never put in it: the user chooses skyline.exe when installing.

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
if (manifest.version !== pkg.version) {
  console.error(`manifest.json version ${manifest.version} differs from package.json ${pkg.version}`);
  process.exit(1);
}

const stage = path.join(root, 'build', 'mcpb');
const out = path.join(root, 'dist', `skyline-mcp-${pkg.version}.mcpb`);
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
fs.mkdirSync(path.dirname(out), { recursive: true });

for (const f of ['manifest.json', 'package.json', 'package-lock.json', 'README.md']) {
  fs.copyFileSync(path.join(root, f), path.join(stage, f));
}
fs.cpSync(path.join(root, 'src'), path.join(stage, 'src'), { recursive: true });

const run = (cmd, cwd) => { console.log(`> ${cmd}`); execSync(cmd, { cwd, stdio: 'inherit' }); };
run('npm ci --omit=dev --ignore-scripts --no-audit --no-fund', stage);
// Anything a bundle must never carry.
for (const bad of ['skyline.exe', 'skyline', 'skyline.dat']) {
  const found = fs.readdirSync(stage, { recursive: true })
    .filter((p) => path.basename(String(p)) === bad && fs.statSync(path.join(stage, String(p))).isFile());
  if (found.length) { console.error(`refusing to pack: ${found.join(', ')}`); process.exit(1); }
}
const mcpb = path.join(root, 'node_modules', '@anthropic-ai', 'mcpb', 'dist', 'cli', 'cli.js');
run(`"${process.execPath}" "${mcpb}" validate "${path.join(stage, 'manifest.json')}"`, root);
run(`"${process.execPath}" "${mcpb}" pack "${stage}" "${out}"`, root);
console.log(`\nbundle: ${out}`);
