import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function extractFunctionBody(source, name) {
  const sig = `function ${name}(`;
  const start = source.indexOf(sig);
  assert.ok(start !== -1, `Could not find ${sig}`);
  const bodyStart = source.indexOf('{', start);
  assert.ok(bodyStart !== -1, `Could not find opening brace for ${name}`);

  let depth = 0;
  for (let i = bodyStart; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  assert.fail(`Unclosed function body for ${name}`);
}

const HOT_PATHS = [
  { file: 'src/first-person.mjs', functions: ['stepCrossing', 'stepFrame'] },
  { file: 'src/presentation.mjs', functions: ['stepInteriorDemo', 'playFrame'] },
  { file: 'src/overview-scene.mjs', functions: ['updateOrbit'] },
];

const ALLOC_RX = /\bnew\s+T\.(?:Vector[234]|Matrix[34]|Quaternion|Euler|Color|Object3D)\b|\.clone\s*\(/;

test('P7-02 per-frame hot paths do not allocate Three.js math objects or clone', () => {
  for (const { file, functions } of HOT_PATHS) {
    const source = readFileSync(file, 'utf8');
    for (const fn of functions) {
      const body = extractFunctionBody(source, fn);
      const match = body.match(ALLOC_RX);
      assert.equal(
        match,
        null,
        `${file}:${fn} contains per-frame allocation "${match?.[0]}"`
      );
    }
  }
});
