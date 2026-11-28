// User config: which spaces the connector must never read from or post to.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CONFIG_DIR } from './oauth.js';

export const CONFIG_FILE = join(CONFIG_DIR, 'config.json');

const TYPES = new Set(['SPACE', 'GROUP_CHAT', 'DIRECT_MESSAGE']);
const asList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) : []);
const bareId = (s) => s.trim().replace(/^spaces\//, '');

/** Re-read on every call, so edits apply without restarting the server. */
export async function loadConfig() {
  let raw = {};
  try {
    raw = JSON.parse(await readFile(CONFIG_FILE, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw new Error(`Cannot read ${CONFIG_FILE}: ${err.message}`);
  }
  return {
    ignoreSpaces: asList(raw.ignoreSpaces).map(bareId),
    ignoreNames: asList(raw.ignoreNames).map((s) => s.trim().toLowerCase()),
    ignoreTypes: asList(raw.ignoreTypes).map((s) => s.trim().toUpperCase()).filter((t) => TYPES.has(t)),
  };
}

export const needsSpaceDetails = (cfg) => cfg.ignoreNames.length > 0 || cfg.ignoreTypes.length > 0;

/** space = { name: "spaces/AAAA", displayName?, type? }. Name/type rules need those fields filled in. */
export function isIgnoredSpace(space, cfg) {
  if (cfg.ignoreSpaces.includes(bareId(space.name))) return true;
  const display = (space.displayName || '').toLowerCase();
  if (display && cfg.ignoreNames.some((n) => display.includes(n))) return true;
  return Boolean(space.type && cfg.ignoreTypes.includes(space.type));
}
