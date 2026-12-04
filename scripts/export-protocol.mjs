/* Export the protocol payload to public/protocol.json so the site can be
 * deployed as pure static files (Vercel, GitHub Pages, any CDN).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { PROTOCOL } = require(resolve(root, 'dist/protocol.js'));

if (!PROTOCOL || !Array.isArray(PROTOCOL.steps) || PROTOCOL.steps.length === 0) {
  throw new Error('dist/protocol.js did not export a usable PROTOCOL payload.');
}

const outDir = resolve(root, 'public');
mkdirSync(outDir, { recursive: true });
const outFile = resolve(outDir, 'protocol.json');
writeFileSync(outFile, JSON.stringify(PROTOCOL, null, 2) + '\n', 'utf8');
console.log(`Wrote ${outFile} (${PROTOCOL.steps.length} steps)`);
