import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { globSync } from 'node:fs';
import test from 'node:test';

test('P6-01 syntax check passes for every module in src/, tests/, and tools/', () => {
  const files = [
    ...globSync('src/**/*.mjs'),
    ...globSync('tests/**/*.mjs'),
    ...globSync('tools/**/*.mjs')
  ].sort();

  assert.ok(files.length > 0, 'expected .mjs files in src/ and tests/');

  for (const file of files) {
    try {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    } catch (err) {
      const stderr = err.stderr ? err.stderr.toString().trim() : err.message;
      assert.fail(`Syntax error in ${file}: ${stderr}`);
    }
  }
});
