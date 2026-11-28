// Server logo, shown by MCP clients that support `icons`. Embedded as a data URI so it needs no hosting.
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../assets/logo.svg', import.meta.url));

export const ICONS = [
  { src: `data:image/svg+xml;base64,${svg.toString('base64')}`, mimeType: 'image/svg+xml', sizes: ['any'] },
];
