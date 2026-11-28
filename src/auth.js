#!/usr/bin/env node
// One-time login: npm run auth
import { execFile } from 'node:child_process';
import { login, TOKEN_FILE } from './oauth.js';

function openUrl(url) {
  console.log('\nOpen this URL in your browser to sign in:\n\n' + url + '\n');
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  execFile(opener, [url], () => {});
}

try {
  await login(openUrl);
  console.log(`Logged in. Token saved to ${TOKEN_FILE}`);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
