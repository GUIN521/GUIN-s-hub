// CSP helper: hash the inline <script> in every page head (must be one identical snippet) and check public/_headers.
// Run: node scripts/csp-hash.mjs          → prints mismatches
//      node scripts/csp-hash.mjs --write  → rewrites the script-src hash in public/_headers
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? /^(node_modules|dist|generated|\.git|\.tmp)$/.test(n) ? [] : walk(p) : p.endsWith('.html') ? [p] : []; });
const sha = (b) => 'sha256-' + createHash('sha256').update(b).digest('base64');
const bodies = new Map();
for (const f of walk(ROOT)) {
  const s = readFileSync(f, 'utf8');
  for (const m of s.matchAll(/<script>([^<]*?)<\/script>/g)) bodies.set(sha(m[1]), (bodies.get(sha(m[1])) || []).concat(f.slice(ROOT.length + 1)));
}
const ssgLine = readFileSync(join(ROOT, 'scripts', 'build-ssg.js'), 'utf8').split('\n').find((l) => l.includes("'<script>(function"));
if (ssgLine) { const body = eval(ssgLine.trim().replace(/ \+$/, '')).replace(/^<script>|<\/script>$/g, ''); bodies.set(sha(body), (bodies.get(sha(body)) || []).concat('scripts/build-ssg.js (SSG template)')); }
const hashes = [...bodies.keys()];
if (hashes.length !== 1) { console.error('inline <script> bodies differ across pages — make them identical first:'); for (const [h, fl] of bodies) console.error('  ' + h + '\n    ' + fl.join('\n    ')); process.exit(1); }
const hf = join(ROOT, 'public', '_headers');
const cur = (readFileSync(hf, 'utf8').match(/script-src 'self' '([^']+)'/) || [])[1];
console.log('inline script hash: ' + hashes[0] + '   _headers: ' + (cur === hashes[0] ? 'in sync' : 'OUT OF SYNC (' + cur + ')'));
if (cur !== hashes[0] && process.argv.includes('--write')) {
  writeFileSync(hf, readFileSync(hf, 'utf8').replace(/script-src 'self' '[^']+'/, "script-src 'self' '" + hashes[0] + "'"));
  console.log('public/_headers updated.');
}
process.exit(cur === hashes[0] || process.argv.includes('--write') ? 0 : 1);
