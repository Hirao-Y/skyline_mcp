// Calling the SKYLINE command-line program.
//
// SKYLINE is not bundled: the user installs it from the SKYLINE web site and this
// server calls that installation.  The program is always started without a shell
// and with the arguments as an array.

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const IS_WIN = process.platform === 'win32';

function isFile(p) {
  try { return fs.statSync(p).isFile(); } catch { return false; }
}

function searchPath(name) {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const names = IS_WIN ? [name + '.exe', name] : [name];
  for (const d of dirs) {
    for (const n of names) {
      const p = path.join(d, n);
      if (isFile(p)) return p;
    }
  }
  return null;
}

/**
 * Find the SKYLINE executable.
 * @returns {{exe: string|null, installDir: string|null, how: string, problem: string|null}}
 */
export function locateSkyline(cfg) {
  if (cfg.exe) {
    const exe = path.resolve(cfg.exe);
    if (isFile(exe)) return { exe, installDir: path.dirname(exe), how: 'SKYLINE_EXE', problem: null };
    return {
      exe: null, installDir: null, how: 'SKYLINE_EXE',
      problem: `SKYLINE_EXE is set to "${cfg.exe}", but no file is there.`,
    };
  }
  const found = searchPath('skyline');
  if (found) return { exe: found, installDir: path.dirname(found), how: 'PATH', problem: null };
  return {
    exe: null, installDir: null, how: 'none',
    problem: 'The SKYLINE executable was not found: set SKYLINE_EXE to its full path '
      + '(for example C:\\skyline\\skyline.exe) in the MCP server settings, or put it on PATH. '
      + 'SKYLINE is downloaded from https://skyline.radiation-shield.com.',
  };
}

/** Folders and files that come with the SKYLINE distribution. */
export function installFiles(cfg, installDir) {
  const examplesDir = cfg.examplesDir ? path.resolve(cfg.examplesDir)
    : installDir ? path.join(installDir, 'examples') : null;
  const schemaFile = cfg.schemaFile ? path.resolve(cfg.schemaFile)
    : installDir ? path.join(installDir, 'schema', 'skyline_deck.schema.json') : null;
  return { examplesDir, schemaFile };
}

/** Parse SKYLINE's standard error (with --error-format json). */
export function parseStderr(text) {
  const errors = [];
  const warnings = [];
  const notes = [];
  let banner = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('{')) {
      try {
        const o = JSON.parse(line);
        if (o && typeof o === 'object' && o.code) {
          (o.level === 'error' ? errors : warnings).push(o);
          continue;
        }
      } catch { /* not JSON: fall through */ }
    }
    let m;
    if ((m = line.match(/^skyline:\s*warning:\s*(.*)$/i))) warnings.push({ level: 'warning', message: m[1] });
    else if ((m = line.match(/^skyline:\s*note:\s*(.*)$/i))) notes.push(m[1]);
    else if (!banner && /^skyline:\s*\d+\s*thread/.test(line)) banner = line.replace(/^skyline:\s*/, '');
    else notes.push(line.replace(/^skyline:\s*/, ''));
  }
  return { errors, warnings, notes, banner };
}

/**
 * Run SKYLINE once and wait for it.
 * @param {string} exe
 * @param {string[]} args
 * @param {{cwd?: string, timeoutMs?: number, signal?: AbortSignal, env?: object, dataDir?: string|null}} opt
 */
export function runSkyline(exe, args, opt = {}) {
  const { cwd, timeoutMs = 60_000, signal, dataDir = null } = opt;
  const env = { ...process.env, ...(opt.env || {}) };
  if (dataDir) env.SKYLINE_DATA = dataDir;

  // Test hook: a JavaScript stand-in for the program is run with this Node.
  let cmd = exe;
  let argv = args;
  if (/\.(mjs|cjs|js)$/i.test(exe)) {
    cmd = process.execPath;
    argv = [exe, ...args];
  }

  return new Promise((resolve) => {
    const started = Date.now();
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let aborted = false;
    let child;
    try {
      child = spawn(cmd, argv, { cwd, env, shell: false, windowsHide: true });
    } catch (e) {
      resolve({ exitCode: null, spawnError: e.message, stdout, stderr, timedOut, aborted, elapsedMs: 0 });
      return;
    }
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { if (stdout.length < 8_000_000) stdout += d; });
    child.stderr.on('data', (d) => { if (stderr.length < 8_000_000) stderr += d; });

    const timer = timeoutMs > 0 ? setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs) : null;
    const onAbort = () => { aborted = true; child.kill(); };
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort, { once: true });
    }

    let spawnError = null;
    child.on('error', (e) => { spawnError = e.message; });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve({
        exitCode: code, spawnError, stdout, stderr, timedOut, aborted,
        elapsedMs: Date.now() - started,
        ...parseStderr(stderr),
      });
    });
  });
}
