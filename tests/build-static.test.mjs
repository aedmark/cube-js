import assert from 'node:assert/strict';
import fs, { globSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildStatic } from '../tools/build_static.mjs';

test('P7-04 buildStatic packages shippable files with modulepreload tags and excludes dev artifacts', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cube-js-build-'));
  try {
    const result = buildStatic({ outDir: tmpDir });
    const srcFiles = globSync('src/**/*.mjs').map(f => f.replace(/\\/g, '/')).sort();

    for (const required of ['index.html', 'site.css', 'LICENSE', 'vendor/three.module.min.js', 'vendor/three.LICENSE', ...srcFiles]) {
      assert.equal(fs.existsSync(path.join(tmpDir, required)), true, `missing packaged file: ${required}`);
    }

    const html = fs.readFileSync(path.join(tmpDir, 'index.html'), 'utf8');
    const scriptTag = '<script type="module" src="./src/explorer.mjs"></script>';
    const scriptPos = html.indexOf(scriptTag);
    assert.ok(scriptPos !== -1, 'entry script tag missing from built index.html');

    for (const href of ['./vendor/three.module.min.js', ...srcFiles.map(f => './' + f)]) {
      const preloadTag = `<link rel="modulepreload" href="${href}">`;
      const preloadPos = html.indexOf(preloadTag);
      assert.ok(preloadPos !== -1, `missing modulepreload tag: ${preloadTag}`);
      assert.ok(preloadPos < scriptPos, `modulepreload tag should precede entry script: ${preloadTag}`);
    }

    for (const excluded of ['tests', 'tools', 'docs', 'package.json', 'node_modules']) {
      assert.equal(fs.existsSync(path.join(tmpDir, excluded)), false, `dev artifact should not be packaged: ${excluded}`);
    }
    const topEntries = fs.readdirSync(tmpDir);
    assert.equal(topEntries.some(name => name.endsWith('.mp4')), false, 'local .mp4 captures must not be packaged');
    assert.ok(result.fileCount >= srcFiles.length + 5);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
