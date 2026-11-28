// Thin wrapper over the Google Chat REST API (v1).
import { getAccessToken } from './oauth.js';
import { isIgnoredSpace, loadConfig, needsSpaceDetails } from './config.js';

const BASE = 'https://chat.googleapis.com/v1';

async function chat(method, path, { query, body } = {}) {
  const url = new URL(`${BASE}/${path}`);
  for (const [k, v] of Object.entries(query || {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${await getAccessToken()}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Chat API ${res.status}: ${data.error?.message || res.statusText}`);
  }
  return data;
}

/** Accepts "spaces/AAAA" or just "AAAA". */
export function spaceName(space) {
  return space.startsWith('spaces/') ? space : `spaces/${space}`;
}

const trimSpace = (s) => ({
  name: s.name,
  displayName: s.displayName || '',
  type: s.spaceType || s.type,
  singleUserBotDm: s.singleUserBotDm,
});

const CARD_TEXT_KEYS = new Set(['title', 'subtitle', 'text', 'content', 'topLabel', 'bottomLabel']);

/** Bots (e.g. GitHub PR Bot) post cards with no `text`; collect their visible strings instead. */
export function cardText(m) {
  const out = [];
  const walk = (v, key) => {
    if (typeof v === 'string') {
      if (CARD_TEXT_KEYS.has(key)) {
        const s = v.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
        if (s) out.push(s);
      }
    } else if (Array.isArray(v)) {
      v.forEach((x) => walk(x, key));
    } else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) walk(x, k);
    }
  };
  walk([...(m.cards || []), ...(m.cardsV2 || []).map((c) => c.card)]);
  return out.join('\n');
}

const trimMessage = (m) => ({
  name: m.name,
  sender: m.sender?.displayName || m.sender?.name,
  createTime: m.createTime,
  text: (m.argumentText || m.text || '').trim() || cardText(m),
  thread: m.thread?.name,
  attachments: (m.attachment || []).map((a) => a.contentName).filter(Boolean),
});

const IGNORED = 'This space is on the ignore list (~/.config/gchat-mcp/config.json).';
const detailsCache = new Map();

async function spaceDetails(name) {
  if (!detailsCache.has(name)) detailsCache.set(name, trimSpace(await chat('GET', name)));
  return detailsCache.get(name);
}

/** Throws when the space is ignored by config. Fetches name/type only if a rule needs them. */
async function assertAllowed(space) {
  const cfg = await loadConfig();
  const name = spaceName(space);
  const info = needsSpaceDetails(cfg) ? await spaceDetails(name) : { name };
  if (isIgnoredSpace(info, cfg)) throw new Error(IGNORED);
}

export async function listSpaces({ pageSize = 50, pageToken, filter, includeIgnored = false } = {}) {
  const r = await chat('GET', 'spaces', { query: { pageSize, pageToken, filter } });
  const all = (r.spaces || []).map(trimSpace);
  const cfg = await loadConfig();
  const spaces = includeIgnored ? all : all.filter((s) => !isIgnoredSpace(s, cfg));
  return { spaces, hiddenByConfig: all.length - spaces.length, nextPageToken: r.nextPageToken };
}

export async function listMessages({ space, pageSize = 25, pageToken, filter, orderBy = 'createTime desc' }) {
  await assertAllowed(space);
  const r = await chat('GET', `${spaceName(space)}/messages`, {
    query: { pageSize, pageToken, filter, orderBy },
  });
  return { messages: (r.messages || []).map(trimMessage), nextPageToken: r.nextPageToken };
}

export async function getMessage({ name }) {
  if (!/^spaces\/[^/]+\/messages\/[^/]+$/.test(name)) {
    throw new Error('name must look like spaces/AAAA/messages/BBBB');
  }
  await assertAllowed(name.split('/messages/')[0]);
  return trimMessage(await chat('GET', name));
}

export async function sendMessage({ space, text, thread }) {
  await assertAllowed(space);
  const body = { text };
  const query = {};
  if (thread) {
    body.thread = { name: thread };
    query.messageReplyOption = 'REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD';
  }
  return trimMessage(await chat('POST', `${spaceName(space)}/messages`, { query, body }));
}
