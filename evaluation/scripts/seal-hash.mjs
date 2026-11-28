#!/usr/bin/env node
// Prints a SHA-256 over every file of a directory (sorted relative paths + contents).
// Used to pre-register the hidden tests: the hash is committed before any run; at unseal time
// anyone can recompute it to verify the tests were not changed after seeing results.
//   node evaluation/scripts/seal-hash.mjs [dir]   (default: ../Feedback_Agent_sealed/hidden-tests)
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { SEALED, walk } from './lib.mjs';

const dir = resolve(process.argv[2] ?? join(SEALED, 'hidden-tests'));
const files = walk(dir, ['node_modules', 'results', 'test-results', 'package-lock.json'])
  .map((p) => relative(dir, p).replaceAll('\\', '/'))
  .filter((p) => p !== 'package-lock.json')
  .sort();
const h = createHash('sha256');
for (const f of files) {
  h.update(f + '\n');
  h.update(readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n'));
  h.update('\n');
}
console.log(`${h.digest('hex')}  (${files.length} files)`);
for (const f of files) console.log(`  ${f}`);
