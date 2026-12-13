import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

function stripCommentsAndStrings(code) {
  // Strip comments while keeping string literals intact for `from '...'` matching,
  // or strip comments only so template strings/regexes don't confuse export/import patterns.
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

function parseExports(code, filePath, exportsByFile) {
  const clean = stripCommentsAndStrings(code);
  const exports = new Set();

  const rxNamed = /\bexport\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([a-zA-Z0-9_$]+)/g;
  for (const match of clean.matchAll(rxNamed)) {
    exports.add(match[1]);
  }

  const rxList = /\bexport\s*\{([^}]+)\}(?:\s*from\s*['"]([^'"]+)['"])?/g;
  for (const match of clean.matchAll(rxList)) {
    const specs = match[1].split(',');
    for (const raw of specs) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const parts = trimmed.split(/\s+as\s+/);
      const exportedName = (parts[1] ?? parts[0]).trim();
      if (exportedName) exports.add(exportedName);
    }
  }

  if (/\bexport\s+default\b/.test(clean)) {
    exports.add('default');
  }

  return { exports, clean };
}

test('P6-01 static ES-module imports resolve to existing files and exports', () => {
  const files = [
    ...globSync('src/**/*.mjs'),
    ...globSync('tests/**/*.mjs'),
    ...globSync('tools/**/*.mjs')
  ].sort();

  assert.ok(files.length > 0, 'expected .mjs files in src/ and tests/');

  const exportsByFile = new Map();
  const cleanedByFile = new Map();

  for (const file of files) {
    const absPath = path.resolve(file);
    const { exports, clean } = parseExports(readFileSync(file, 'utf8'), absPath, exportsByFile);
    exportsByFile.set(absPath, exports);
    cleanedByFile.set(file, clean);
  }

  // Handle `export * from './...'` re-exports if any appear.
  for (const file of files) {
    const clean = cleanedByFile.get(file);
    const absPath = path.resolve(file);
    const ownExports = exportsByFile.get(absPath);
    for (const match of clean.matchAll(/\bexport\s+\*\s+from\s+['"]([^'"]+)['"]/g)) {
      const target = match[1];
      if (!target.startsWith('.')) continue;
      const targetAbs = path.resolve(path.dirname(file), target);
      const targetExports = exportsByFile.get(targetAbs);
      if (targetExports) {
        for (const name of targetExports) {
          if (name !== 'default') ownExports.add(name);
        }
      }
    }
  }

  const rxImportClause = /\bimport\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  const rxSideEffect = /\bimport\s+['"]([^'"]+)['"]/g;

  for (const file of files) {
    const clean = cleanedByFile.get(file);

    for (const match of clean.matchAll(rxSideEffect)) {
      const target = match[1];
      if (!target.startsWith('.')) continue;
      const targetAbs = path.resolve(path.dirname(file), target);
      assert.ok(existsSync(targetAbs), `${file}: side-effect import '${target}' does not exist`);
    }

    for (const match of clean.matchAll(rxImportClause)) {
      const clause = match[1].trim();
      const target = match[2];
      if (!target.startsWith('.')) continue;

      const targetAbs = path.resolve(path.dirname(file), target);
      assert.ok(existsSync(targetAbs), `${file}: import target '${target}' does not exist`);

      const targetExports = exportsByFile.get(targetAbs);
      if (!targetExports) continue; // e.g., vendored files outside src/ and tests/

      // Named imports: { a, b as c }
      const namedMatch = clause.match(/\{([^}]*)\}/);
      if (namedMatch) {
        for (const raw of namedMatch[1].split(',')) {
          const trimmed = raw.trim();
          if (!trimmed) continue;
          const importedName = trimmed.split(/\s+as\s+/)[0].trim();
          assert.ok(
            targetExports.has(importedName),
            `${file}: imports '${importedName}' from '${target}', which is not exported there`
          );
        }
      }

      // Default import before comma or standalone (not `* as ...` and not `{ ... }`)
      const withoutNamed = clause.replace(/\{[^}]*\}/g, '').replace(/\*\s+as\s+[a-zA-Z0-9_$]+/g, '').replace(/,/g, '').trim();
      if (withoutNamed) {
        assert.ok(
          targetExports.has('default'),
          `${file}: imports default '${withoutNamed}' from '${target}', which has no default export`
        );
      }
    }
  }
});
