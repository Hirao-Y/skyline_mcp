// Working folders and the deck given to a tool.

import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

export const MAX_DECK_BYTES = 1_000_000;

export class ToolError extends Error {
  /** @param {string} code @param {string} message @param {string} [hint] */
  constructor(code, message, hint) {
    super(message);
    this.code = code;
    this.hint = hint;
  }
}

/** A fresh, private folder under <workDir>/<kind>/. Removed by the returned cleanup(). */
export async function makeTempDir(workDir, kind) {
  const dir = path.join(workDir, kind, `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`);
  await fsp.mkdir(dir, { recursive: true });
  return {
    dir,
    cleanup: async () => { await fsp.rm(dir, { recursive: true, force: true }).catch(() => {}); },
  };
}

/**
 * Put the deck where SKYLINE can read it.
 * Exactly one of deck_yaml (the text) and deck_path (a file) must be given.
 * @returns {Promise<{file: string, label: string, fromText: boolean}>}
 */
export async function prepareDeck(args, cfg, dir) {
  const hasText = typeof args.deck_yaml === 'string' && args.deck_yaml.length > 0;
  const hasPath = typeof args.deck_path === 'string' && args.deck_path.length > 0;
  if (hasText === hasPath) {
    throw new ToolError('BAD_ARGUMENTS', 'Give exactly one of deck_yaml (the deck text) and deck_path (a file).');
  }
  if (hasText) {
    if (Buffer.byteLength(args.deck_yaml, 'utf8') > MAX_DECK_BYTES) {
      throw new ToolError('BAD_ARGUMENTS', `The deck is larger than ${MAX_DECK_BYTES} bytes.`);
    }
    const file = path.join(dir, 'deck.yaml');
    await fsp.writeFile(file, args.deck_yaml, 'utf8');
    return { file, label: 'deck', fromText: true };
  }
  if (!cfg.allowPaths) {
    throw new ToolError('PATHS_NOT_ALLOWED', 'This server accepts the deck text only (deck_yaml), not a file path.');
  }
  const file = path.resolve(args.deck_path);
  let st;
  try { st = fs.statSync(file); } catch {
    throw new ToolError('FILE_NOT_FOUND', `No file at ${file}.`);
  }
  if (!st.isFile()) throw new ToolError('FILE_NOT_FOUND', `${file} is not a file.`);
  if (st.size > MAX_DECK_BYTES) throw new ToolError('BAD_ARGUMENTS', `${file} is larger than ${MAX_DECK_BYTES} bytes.`);
  return { file, label: file, fromText: false };
}

/** Replace the temporary file name in SKYLINE's messages with a readable label. */
export function relabel(text, deck) {
  if (!deck || !deck.fromText || typeof text !== 'string') return text;
  return text.split(deck.file).join(deck.label);
}
