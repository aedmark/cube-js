import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY_SCRIPT = '<script type="module" src="./src/explorer.mjs"></script>';

function collectFiles(dir, baseDir = dir) {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const abs = path.resolve(dir, entry.name);
    const rel = path.relative(baseDir, abs);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error(`Invalid file path outside base directory: ${abs}`);
    }
    if (entry.isDirectory()) {
      results.push(...collectFiles(abs, baseDir));
    } else if (entry.isFile()) {
      results.push(abs);
    }
  }
  return results;
}

function copyTree(srcDir, destDir, rootDir) {
  const files = collectFiles(srcDir, rootDir);
  for (const abs of files) {
    const relFromSrc = path.relative(srcDir, abs);
    const target = path.join(destDir, relFromSrc);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(abs, target);
  }
  return files.length;
}

export function buildStatic({ rootDir = ROOT, outDir = path.join(ROOT, 'build') } = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedOut = path.resolve(outDir);

  fs.rmSync(resolvedOut, { recursive: true, force: true });
  fs.mkdirSync(resolvedOut, { recursive: true });

  const srcDir = path.join(resolvedRoot, 'src');
  const vendorDir = path.join(resolvedRoot, 'vendor');
  const srcModules = collectFiles(srcDir, resolvedRoot)
    .filter(file => file.endsWith('.mjs'))
    .map(file => './' + path.relative(resolvedRoot, file).replace(/\\/g, '/'));

  const preloads = ['./vendor/three.module.min.js', ...srcModules];
  const preloadTags = preloads
    .map(href => `  <link rel="modulepreload" href="${href}">`)
    .join('\n');

  const indexPath = path.join(resolvedRoot, 'index.html');
  const rawHtml = fs.readFileSync(indexPath, 'utf8');
  if (!rawHtml.includes(ENTRY_SCRIPT)) {
    throw new Error(`Expected entry script tag not found in ${indexPath}`);
  }
  const builtHtml = rawHtml.replace(ENTRY_SCRIPT, `${preloadTags}\n  ${ENTRY_SCRIPT}`);
  fs.writeFileSync(path.join(resolvedOut, 'index.html'), builtHtml, 'utf8');

  let fileCount = 1;
  for (const rootFile of ['site.css', 'LICENSE']) {
    const srcPath = path.join(resolvedRoot, rootFile);
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, path.join(resolvedOut, rootFile));
      fileCount += 1;
    }
  }

  fileCount += copyTree(srcDir, path.join(resolvedOut, 'src'), resolvedRoot);
  fileCount += copyTree(vendorDir, path.join(resolvedOut, 'vendor'), resolvedRoot);

  return { outDir: resolvedOut, preloads, fileCount };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = buildStatic();
  console.log(`Built ${result.fileCount} files (${result.preloads.length} modulepreloads) into ${result.outDir}`);
}
