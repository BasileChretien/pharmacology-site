// Run after the build: fails when a built page is not in the service worker's offline list
// under the address its links use. Without this, a change in the plugin or in the trailing
// slash setting would leave every page stored and none served offline, with no test failing.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { missingOfflinePages } from '../src/lib/offline-pages.ts';

const dist = join(process.cwd(), 'dist');
const base = process.env.SITE_BASE ? `${process.env.SITE_BASE.replace(/\/+$/, '')}/` : '/';
const worker = readFileSync(join(dist, 'sw.js'), 'utf8');
const files = readdirSync(dist, { recursive: true }).map(String);
const missing = missingOfflinePages(worker, files, base);

if (missing.length > 0) {
  console.error(`Offline copy: ${missing.length} page(s) would not open without a connection:`);
  for (const address of missing) console.error(`  ${address}`);
  process.exit(1);
}
console.log(`Offline copy: every built page is stored under the address its links use.`);
