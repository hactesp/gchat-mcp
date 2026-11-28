# gchat-mcp

MCP server for Google Chat. It signs in as you (user OAuth) and exposes four tools:

| Tool | What it does |
|---|---|
| `list_spaces` | Spaces and DMs you belong to |
| `list_messages` | Recent messages in a space (newest first) |
| `get_message` | One message by resource name |
| `send_message` | Post a message, optionally into a thread |

Scopes requested: `chat.spaces.readonly` and `chat.messages`. Nothing admin, nothing that deletes.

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
cd ~/Desktop/working_space/gchat-mcp
npm install
npm run auth
```

A browser tab opens, you approve, and a refresh token is stored in `~/.config/gchat-mcp/token.json` (mode 0600).
It refreshes automatically after that.

## 3. Register with Claude Code

```bash
claude mcp add gchat --scope user -- node /Users/hct/Desktop/working_space/gchat-mcp/src/server.js
```

Restart the Claude session, then check with `session_connectors_status` or `/mcp`.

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
