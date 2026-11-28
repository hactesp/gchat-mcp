// OAuth for a Google "Desktop app" client: loopback login once, then refresh tokens.
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile, chmod } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const CONFIG_DIR = process.env.GCHAT_MCP_DIR || join(homedir(), '.config', 'gchat-mcp');
export const CLIENT_FILE = join(CONFIG_DIR, 'client_secret.json');
export const TOKEN_FILE = join(CONFIG_DIR, 'token.json');

// Read + send messages, list spaces. No admin or delete scopes.
export const SCOPES = [
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.messages',
];

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

export async function loadClient() {
  let raw;
  try {
    raw = await readJson(CLIENT_FILE);
  } catch {
    throw new Error(
      `Missing OAuth client file: ${CLIENT_FILE}. Download the Desktop-app client JSON from Google Cloud and save it there (see README).`,
    );
  }
  const c = raw.installed || raw.web;
  if (!c?.client_id || !c?.client_secret) {
    throw new Error(`${CLIENT_FILE} has no client_id/client_secret.`);
  }
  return { clientId: c.client_id, clientSecret: c.client_secret };
}

async function saveToken(token) {
  await mkdir(CONFIG_DIR, { recursive: true, mode: 0o700 });
  await writeFile(TOKEN_FILE, JSON.stringify(token, null, 2), { mode: 0o600 });
  await chmod(TOKEN_FILE, 0o600);
}

async function postForm(url, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Google token endpoint ${res.status}: ${body.error_description || body.error || 'unknown error'}`);
  }
  return body;
}

/** Interactive login. Opens a loopback listener and prints the URL to visit. */
export async function login(openUrl) {
  const { clientId, clientSecret } = await loadClient();
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const state = randomBytes(16).toString('hex');

  const { code, redirectUri } = await new Promise((resolve, reject) => {
    let redirect;
    const server = createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname !== '/callback') {
        res.writeHead(404).end();
        return;
      }
      const err = url.searchParams.get('error');
      const ok = !err && url.searchParams.get('state') === state && url.searchParams.get('code');
      res.writeHead(ok ? 200 : 400, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(ok ? 'Google Chat connected. You can close this tab.' : `Login failed: ${err || 'state mismatch'}`);
      server.close();
      if (ok) resolve({ code: url.searchParams.get('code'), redirectUri: redirect });
      else reject(new Error(`Login failed: ${err || 'state mismatch'}`));
    });
    server.listen(0, '127.0.0.1', () => {
      redirect = `http://127.0.0.1:${server.address().port}/callback`;
      const authUrl = `${AUTH_URL}?${new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirect,
        response_type: 'code',
        scope: SCOPES.join(' '),
        access_type: 'offline',
        prompt: 'consent',
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256',
      })}`;
      openUrl(authUrl);
    });
  });

  const t = await postForm(TOKEN_URL, {
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
    code_verifier: verifier,
  });
  if (!t.refresh_token) throw new Error('Google returned no refresh_token. Revoke the app at myaccount.google.com/permissions and retry.');
  await saveToken({
    refresh_token: t.refresh_token,
    access_token: t.access_token,
    expires_at: Date.now() + t.expires_in * 1000,
    scope: t.scope,
  });
}

let cached;

/** Returns a valid access token, refreshing it when it is about to expire. */
export async function getAccessToken() {
  if (!cached) {
    try {
      cached = await readJson(TOKEN_FILE);
    } catch {
      throw new Error(`Not logged in. Run "npm run auth" in the gchat-mcp folder first.`);
    }
  }
  if (cached.access_token && cached.expires_at - Date.now() > 60_000) return cached.access_token;

  const { clientId, clientSecret } = await loadClient();
  const t = await postForm(TOKEN_URL, {
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: cached.refresh_token,
    grant_type: 'refresh_token',
  });
  cached = { ...cached, access_token: t.access_token, expires_at: Date.now() + t.expires_in * 1000 };
  await saveToken(cached);
  return cached.access_token;
}
