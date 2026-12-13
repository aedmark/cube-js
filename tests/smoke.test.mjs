import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { TRAP_TYPES } from '../src/lattice.mjs';

const ROOT = path.resolve('.');
const BASELINE_PATH = path.join(ROOT, 'tests', 'perf-baseline.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const relative = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
      const resolved = path.resolve(ROOT, relative);

      if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      fs.readFile(resolved, (err, content) => {
        if (err) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }
        const ext = path.extname(resolved).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': 'no-cache',
        });
        res.end(content);
      });
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${address.port}` });
    });
  });
}

test('P6-04 headless Playwright WebGL smoke test', { timeout: 240000 }, async () => {
  const { server, baseUrl } = await startStaticServer();
  let browser;
  const errors = [];
  const totalStart = performance.now();

  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });
    page.on('pageerror', (err) => {
      errors.push(`pageerror: ${err.message}`);
    });

    // 1. Boot & Overview
    const bootStart = performance.now();
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-survey-overlay]:not([hidden])', { timeout: 30000 });
    await page.waitForSelector('[data-bridge-toggle]:not([disabled])', { timeout: 30000 });
    await page.waitForSelector('[data-presentation]:not([disabled])', { state: 'attached', timeout: 30000 });
    const bootMs = Math.round(performance.now() - bootStart);

    const errorHidden = await page.locator('[data-error]').evaluate((el) => el.hidden);
    assert.equal(errorHidden, true, 'viewport error element must stay hidden');

    const canvasBox = await page.locator('[data-stage] canvas').boundingBox();
    assert.ok(canvasBox && canvasBox.width > 0 && canvasBox.height > 0, 'WebGL canvas must have non-zero size');

    const initialRoomText = await page.locator('[data-inspector-toggle]').innerText();
    assert.ok(initialRoomText.includes('13, 19, 16'), `expected initial room (13, 19, 16), got: ${initialRoomText}`);
    assert.deepEqual(errors, [], `unexpected errors after boot: ${errors.join('\n')}`);

    // 2. Overview controls & CRT phosphor
    await page.click('[data-settings-toggle]');
    await page.waitForSelector('[data-settings-modal]:not([hidden])', { timeout: 10000 });
    await page.click('[data-wireframe]');
    assert.equal(await page.locator('[data-wireframe]').getAttribute('aria-pressed'), 'true');
    await page.click('[data-wireframe]');

    await page.click('[data-hazard-scan]');
    assert.equal(await page.locator('[data-hazard-scan]').getAttribute('aria-pressed'), 'true');
    await page.click('[data-hazard-scan]');
    await page.click('[data-settings-close]');
    await page.waitForSelector('[data-settings-modal]', { state: 'hidden', timeout: 10000 });

    await page.click('[data-phosphor-option="amber"]');
    assert.equal(await page.locator('html').getAttribute('data-phosphor'), 'amber');
    await page.click('[data-phosphor-option="green"]');
    assert.equal(await page.locator('html').getAttribute('data-phosphor'), 'green');

    await page.click('[data-inspector-toggle]');
    await page.waitForSelector('[data-inspector-modal]:not([hidden])', { timeout: 10000 });
    await page.click('[data-inspector-close]');
    await page.waitForSelector('[data-inspector-modal]', { state: 'hidden', timeout: 10000 });

    // Debug HUD toggle (`)
    await page.keyboard.press('Backquote');
    await page.waitForSelector('[data-debug-hud]:not([hidden])', { timeout: 10000 });
    const hudText = await page.locator('[data-debug-hud]').innerText();
    for (const token of ['CALLS', 'TRIS', 'PASSES', '(13, 19, 16)']) {
      assert.ok(hudText.includes(token), `Debug HUD missing "${token}" in: ${hudText}`);
    }
    await page.keyboard.press('Backquote');
    await page.waitForSelector('[data-debug-hud]', { state: 'hidden', timeout: 10000 });

    assert.deepEqual(errors, [], `unexpected errors in Overview controls: ${errors.join('\n')}`);

    // 3. First person via bottom-bar Enter room, manual wall hatch (Door A -> Door B -> C crouch), & hatch crossing
    await page.waitForSelector('[data-quick-enter]:not([hidden]):not([disabled])', { timeout: 10000 });
    await page.click('[data-quick-enter]');
    await page.waitForSelector('[data-hatches]:not([hidden])', { timeout: 15000 });
    await page.waitForSelector('[data-quick-enter]', { state: 'hidden', timeout: 10000 });
    await page.waitForTimeout(100);
    await page.evaluate(() => {
      if (document.pointerLockElement) document.exitPointerLock();
    });
    await page.waitForTimeout(100);

    await page.keyboard.press('KeyE');
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    try {
      await page.waitForFunction(
        () => document.querySelector('[data-threshold-warning]')?.hidden === false
          && document.querySelector('[data-threshold-warning]')?.textContent?.includes('press E to open Door B'),
        null,
        { timeout: 25000 }
      );
    } finally {
      await page.keyboard.up('KeyW');
      await page.keyboard.up('ShiftLeft');
    }

    await page.keyboard.press('KeyE');
    await page.waitForFunction(
      () => document.querySelector('[data-threshold-warning]')?.textContent?.includes('Door B open'),
      null,
      { timeout: 15000 }
    );

    await page.keyboard.press('KeyC');
    await page.waitForFunction(
      () => document.querySelector('[data-threshold-warning]')?.textContent?.includes('Crawl forward'),
      null,
      { timeout: 15000 }
    );
    await page.keyboard.press('KeyC');
    await page.keyboard.press('KeyE');
    await page.waitForSelector('[data-threshold-warning]', { state: 'hidden', timeout: 15000 });

    await page.click('[data-door="1"]');
    await page.waitForSelector('[data-doorway-overlay]:not([hidden])', { timeout: 15000 });
    await page.click('[data-doorway-enter]');
    await page.waitForSelector('[data-doorway-overlay]', { state: 'hidden', timeout: 15000 });
    await page.waitForFunction(
      () => document.querySelector('[data-inspector-toggle]')?.textContent?.includes('Room (14, 19, 16)'),
      null,
      { timeout: 15000 }
    );
    await page.evaluate(() => {
      if (document.pointerLockElement) document.exitPointerLock();
    });

    await page.click('[data-door="0"]');
    await page.waitForSelector('[data-doorway-overlay]:not([hidden])', { timeout: 15000 });
    await page.click('[data-doorway-abort]');
    await page.waitForSelector('[data-doorway-overlay]', { state: 'hidden', timeout: 15000 });
    assert.deepEqual(errors, [], `unexpected errors in First person: ${errors.join('\n')}`);
    await page.evaluate(() => {
      if (document.pointerLockElement) document.exitPointerLock();
    });

    // 3b. Live trap trigger via Settings Trap Sandbox
    await page.click('[data-settings-toggle]');
    await page.waitForSelector('[data-settings-modal]:not([hidden])', { timeout: 10000 });
    await page.waitForSelector('[data-sandbox-trap]:not([disabled])', { timeout: 10000 });
    const sandboxOptionCount = await page.locator('[data-sandbox-trap] option').count();
    assert.equal(sandboxOptionCount, TRAP_TYPES.length, `expected ${TRAP_TYPES.length} sandbox trap options, got: ${sandboxOptionCount}`);
    await page.selectOption('[data-sandbox-trap]', 'flamethrower');
    await page.click('[data-sandbox-trigger]');
    await page.waitForSelector('[data-settings-modal]', { state: 'hidden', timeout: 10000 });
    await page.waitForSelector('[data-trap-overlay]:not([hidden])', { timeout: 45000 });
    const trapTitle = (await page.locator('[data-trap-title]').innerText()).trim();
    assert.ok(trapTitle.length > 0, 'trap overlay title must be non-empty');
    await page.click('[data-trap-return]');
    await page.waitForSelector('[data-trap-overlay]', { state: 'hidden', timeout: 10000 });
    assert.deepEqual(errors, [], `unexpected errors in Trap Sandbox trigger: ${errors.join('\n')}`);

    // 3c. Survival and Ironman challenge toggles
    await page.evaluate(() => {
      if (document.pointerLockElement) document.exitPointerLock();
    });
    await page.click('[data-settings-toggle]');
    await page.waitForSelector('[data-settings-modal]:not([hidden])', { timeout: 10000 });
    await page.click('[data-survival-toggle]');
    await page.waitForSelector('[data-settings-modal]', { state: 'hidden', timeout: 10000 });
    assert.equal(await page.locator('[data-mode="overview"]').isDisabled(), true, 'Overview mode must be disabled under Survival');
    assert.equal(await page.locator('[data-survival-toggle]').getAttribute('aria-pressed'), 'true');

    await page.click('[data-settings-toggle]');
    await page.waitForSelector('[data-settings-modal]:not([hidden])', { timeout: 10000 });
    assert.equal(await page.locator('[data-sandbox-trigger]').isDisabled(), true, 'Trap Sandbox must be disabled under Survival');
    assert.equal(await page.locator('[data-sandbox-note]').evaluate((el) => el.hidden), false);

    await page.click('[data-ironman-toggle]');
    assert.equal(await page.locator('[data-ironman-toggle]').getAttribute('aria-pressed'), 'true');
    assert.ok((await page.locator('[data-ironman-toggle]').textContent()).includes('(13,19,16)'));
    await page.click('[data-ironman-toggle]');
    assert.equal(await page.locator('[data-ironman-toggle]').getAttribute('aria-pressed'), 'true');
    assert.ok((await page.locator('[data-ironman-toggle]').textContent()).includes('Random'));
    await page.click('[data-ironman-toggle]');
    assert.equal(await page.locator('[data-ironman-toggle]').getAttribute('aria-pressed'), 'false');

    await page.click('[data-survival-toggle]');
    assert.equal(await page.locator('[data-survival-toggle]').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('[data-sandbox-trigger]').isDisabled(), false, 'Trap Sandbox must re-enable after leaving Survival');
    assert.equal(await page.locator('[data-sandbox-note]').evaluate((el) => el.hidden), true);
    assert.equal(await page.locator('[data-mode="overview"]').isDisabled(), false, 'Overview mode must re-enable after leaving Survival');

    await page.click('[data-settings-close]');
    await page.waitForSelector('[data-settings-modal]', { state: 'hidden', timeout: 10000 });
    assert.deepEqual(errors, [], `unexpected errors in Survival/Ironman toggles: ${errors.join('\n')}`);

    // 4. Bridge cycle & Lattice motion
    await page.click('[data-bridge-toggle]');
    await page.waitForSelector('[data-bridge-controls]:not([hidden])', { timeout: 15000 });
    await page.click('[data-bridge-dock-jump]');
    await page.click('[data-bridge-alignment-jump]');

    await page.click('[data-motion-toggle]');
    await page.waitForSelector('[data-bridge-lattice-next]:not([hidden])', { timeout: 15000 });
    await page.click('[data-bridge-next]');
    assert.deepEqual(errors, [], `unexpected errors in motion views: ${errors.join('\n')}`);

    // 5. Presentation chapters
    await page.click('[data-settings-toggle]');
    await page.waitForSelector('[data-settings-modal]:not([hidden])', { timeout: 10000 });
    await page.click('[data-presentation]');
    await page.waitForSelector('[data-presentation-readout]:not([hidden])', { timeout: 15000 });
    const chapterText = await page.locator('[data-presentation-chapter]').innerText();
    assert.match(chapterText.trim(), /^01\s*\/\s*07$/);

    // Distinct query params force full document navigation across hash-only routes.
    await page.goto(`${baseUrl}/?route=solve#solve`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-presentation-solve]:not([hidden])', { timeout: 30000 });

    await page.goto(`${baseUrl}/?route=movement#movement`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-presentation-mechanics]:not([hidden])', { timeout: 30000 });
    assert.deepEqual(errors, [], `unexpected errors in Presentation chapters: ${errors.join('\n')}`);

    // 6. Deep-linked mobile viewport (375x812)
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${baseUrl}/?viewport=mobile&room=14,26,14&cut=z:26`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-survey-overlay]:not([hidden])', { timeout: 30000 });
    const deepLinkRoomText = await page.locator('[data-inspector-toggle]').innerText();
    assert.ok(deepLinkRoomText.includes('14, 26, 14'), `expected deep-linked room (14, 26, 14), got: ${deepLinkRoomText}`);
    const fitsViewport = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2
    );
    assert.equal(fitsViewport, true, 'mobile layout must not overflow horizontally at 375px width');

    // 7. Zero console/page errors across all steps
    assert.deepEqual(errors, [], `console/page errors detected:\n${errors.join('\n')}`);

    // 8. Optional perf baseline comparison / recording
    const totalMs = Math.round(performance.now() - totalStart);
    const metrics = { bootMs, totalMs };
    if (process.env.UPDATE_PERF_BASELINE === '1') {
      fs.writeFileSync(BASELINE_PATH, JSON.stringify(metrics, null, 2) + '\n', 'utf8');
      console.log(`[smoke] updated perf baseline: boot=${bootMs}ms total=${totalMs}ms`);
    } else if (fs.existsSync(BASELINE_PATH)) {
      const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
      console.log(
        `[smoke] timing boot=${bootMs}ms (baseline ${baseline.bootMs}ms), total=${totalMs}ms (baseline ${baseline.totalMs}ms)`
      );
    } else {
      console.log(`[smoke] timing boot=${bootMs}ms, total=${totalMs}ms`);
    }
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
