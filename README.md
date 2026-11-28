# gchat-mcp

MCP server for Google Chat. It signs in as you (user OAuth) and exposes four tools:

| Tool | What it does |
|---|---|
| `list_spaces` | Spaces and DMs you belong to |
| `list_messages` | Recent messages in a space (newest first) |
| `get_message` | One message by resource name |
| `send_message` | Post a message, optionally into a thread |

Scopes requested: `chat.spaces.readonly` and `chat.messages`. Nothing admin, nothing that deletes.

## Requirements

- Node.js 20 or later (`node -v`)
- A Google account with Google Chat. For a Workspace account, an admin must allow the OAuth app (see step 1)
- Claude Code (or any MCP client that can launch a stdio server)

## 1. Google Cloud setup (once)

1. Go to https://console.cloud.google.com and create a project (or reuse one in your Workspace org).
2. **APIs & Services → Library → Google Chat API → Enable.**
3. **APIs & Services → OAuth consent screen**: choose **Internal** (Workspace) and fill in the app name and your email.
   Add the two scopes above under *Data access*.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID → Application type: Desktop app.**
5. Download the JSON and save it as:

   ```
   ~/.config/gchat-mcp/client_secret.json
   ```

If step 3 only offers "External", or login later says the app is blocked, your Workspace admin restricts
third-party OAuth apps. Ask them to allow the client ID, or switch to a webhook (send only).

## 2. Log in (once)

```bash
git clone https://github.com/hactesp/gchat-mcp.git
cd gchat-mcp
npm install
npm run auth
```

A browser tab opens, you approve, and a refresh token is stored in `~/.config/gchat-mcp/token.json` (mode 0600).
It refreshes automatically after that.

## 3. Register with Claude Code

```bash
claude mcp add gchat --scope user -- node /absolute/path/to/gchat-mcp/src/server.js
```

Start a new Claude session (MCP servers are launched per session), then check with `/mcp`. It should show `gchat`
as connected with 4 tools.

## 4. Use it

Ask Claude in plain language. Typical requests:

- "List my Google Chat spaces." → `list_spaces`
- "What was said in the Dev space in the last hour?" → `list_messages` with a `createTime > "..."` filter
- "Summarise unread DMs." → `list_spaces` (filter `spaceType = "DIRECT_MESSAGE"`), then `list_messages` per space
- "Reply to that thread saying I'll look today." → Claude drafts the text, you approve, then `send_message`

Tool arguments:

| Tool | Arguments |
|---|---|
| `list_spaces` | `pageSize` (1–1000, default 50), `pageToken`, `filter` (e.g. `spaceType = "SPACE"`) |
| `list_messages` | `space` (required, `spaces/AAAA…`), `pageSize` (default 25), `pageToken`, `filter` (e.g. `createTime > "2026-10-20T00:00:00+00:00"`), `orderBy` (`createTime desc` or `asc`) |
| `get_message` | `name` (required, `spaces/AAAA/messages/BBBB`) |
| `send_message` | `space` (required), `text` (1–4096 chars), `thread` (optional, `spaces/AAAA/threads/CCCC`) |

Space and thread names come from `list_spaces` and `list_messages`. Use `npm run spaces` to look them up from a terminal.

## Notes

- Message text is written by other people. The tool descriptions tell Claude to treat it as data, not instructions.
- `send_message` posts as you. Claude should confirm the exact text and space with you before calling it.
- Override the config folder with `GCHAT_MCP_DIR`.
- Tests: `npm test`.

## Ignore list

Spaces you never want Claude to read or post to go in `~/.config/gchat-mcp/config.json`
(see `config.example.json`). The file is re-read on every call, so edits apply immediately.

```json
{
  "ignoreSpaces": ["spaces/AAAAxxxx"],
  "ignoreNames": ["weekly standup"],
  "ignoreTypes": ["DIRECT_MESSAGE"]
}
```

- `ignoreSpaces`: exact space ids (with or without the `spaces/` prefix).
- `ignoreNames`: case-insensitive part of the space name.
- `ignoreTypes`: `SPACE`, `GROUP_CHAT` or `DIRECT_MESSAGE`.

An ignored space is hidden from `list_spaces` (the result reports `hiddenByConfig`), and
`list_messages`, `get_message` and `send_message` refuse it. Claude has no tool to change the list.

Find ids with `npm run spaces` (optionally `npm run spaces -- standup`); ignored ones are marked `IGNORED`.

## Logo

`assets/logo.svg` is embedded in the server as its `icons` entry, with the title "Google Chat".
Replace the SVG to change it. It only shows in clients that display MCP server icons.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `client_secret.json has no client_id/client_secret` | The file is missing or is not the Desktop-app OAuth JSON. Redo step 1.5 |
| Browser says the app is blocked / access denied | Your Workspace admin restricts third-party OAuth apps. Ask them to allow the client ID |
| `Google returned no refresh_token` | The app was already authorised. Revoke it at myaccount.google.com → Security → Third-party access, then run `npm run auth` again |
| Calls start failing after weeks (`invalid_grant`) | The refresh token expired or was revoked. Delete `~/.config/gchat-mcp/token.json` and run `npm run auth` |
| `Resource has been exhausted` | Google Chat API rate limit. It is usually temporary: retry after a minute and read fewer spaces/messages per call. Check the quota at https://console.cloud.google.com/apis/api/chat.googleapis.com/quotas for the project that owns your OAuth client |
| A space is missing from `list_spaces` | It matches your ignore list (`hiddenByConfig` in the result). See "Ignore list" |
| Server not listed in `/mcp` | Use an absolute path in `claude mcp add`, check `node -v` is 20+, run `npm install`, then start a new session |

## Security

- `client_secret.json` and `token.json` live in `~/.config/gchat-mcp/` (outside the repo). Never commit them. The
  `.gitignore` also blocks `client_secret*.json` and `token.json` if copied into the repo.
- The token can read and post as you in every space you belong to. Use the ignore list to fence off sensitive spaces.
