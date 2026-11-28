#!/usr/bin/env node
// npm run spaces [text]  ->  every space with its id, marking the ones the config ignores.
import { listSpaces } from './chatApi.js';

const filterText = (process.argv[2] || '').toLowerCase();
try {
  let pageToken;
  do {
    const r = await listSpaces({ pageSize: 200, pageToken, includeIgnored: true });
    const { loadConfig, isIgnoredSpace } = await import('./config.js');
    const cfg = await loadConfig();
    for (const s of r.spaces) {
      const label = s.displayName || '(no name)';
      if (filterText && !`${label} ${s.name}`.toLowerCase().includes(filterText)) continue;
      console.log(`${isIgnoredSpace(s, cfg) ? 'IGNORED' : '       '}  ${s.type.padEnd(14)}  ${s.name.padEnd(24)}  ${label}`);
    }
    pageToken = r.nextPageToken;
  } while (pageToken);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
