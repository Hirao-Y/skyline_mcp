import { ToolError } from '../workspace.js';
import { locateSkyline } from '../skyline/cli.js';
import { log } from '../util/log.js';

/** A successful tool result: the same object as text (for any client) and as structured content. */
export function ok(obj) {
  return {
    content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }],
    structuredContent: obj,
  };
}

/** A failed tool result, with a stable code the AI can act on. */
export function fail(code, message, hint) {
  const error = { code, message };
  if (hint) error.hint = hint;
  return {
    content: [{ type: 'text', text: JSON.stringify({ error }, null, 2) }],
    structuredContent: { error },
    isError: true,
  };
}

/** Wrap a tool handler so that thrown errors become tool errors, not protocol errors. */
export function guarded(name, fn) {
  return async (args, extra) => {
    try {
      return await fn(args || {}, extra);
    } catch (e) {
      if (e instanceof ToolError) return fail(e.code, e.message, e.hint);
      log.error(`${name} failed`, { error: e.message, stack: e.stack });
      return fail('INTERNAL_ERROR', e.message);
    }
  };
}

/** The executable, or a ToolError telling how to set it. */
export function requireSkyline(cfg) {
  const loc = locateSkyline(cfg);
  if (!loc.exe) throw new ToolError('SKYLINE_NOT_FOUND', loc.problem);
  return loc;
}

/** Turn a failed start of the program into a ToolError. */
export function checkStarted(res, exe) {
  if (res.spawnError || res.exitCode === null && !res.timedOut && !res.aborted) {
    throw new ToolError('SKYLINE_NOT_RUNNABLE',
      `SKYLINE could not be started (${exe}): ${res.spawnError || 'no exit code'}`,
      'Check that SKYLINE_EXE points to the SKYLINE executable for this operating system.');
  }
  if (res.timedOut) {
    throw new ToolError('TIMEOUT', 'SKYLINE did not finish in time and was stopped.');
  }
}
