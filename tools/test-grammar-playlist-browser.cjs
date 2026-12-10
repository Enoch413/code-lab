const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('./browser-tests/node_modules/playwright');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name));
const files = new Set(Object.keys(JSON.parse(read('tools/latest-public-release.json')).fileHashes));
const origin = 'http://127.0.0.1:4177';
const highSchool = 'lv-high-school';
const sequenceHash = 'd91929dc67c3781be4c49dde4eb1cd25b01a73a3c3beb6f17bea1910012fbc45';

async function testPlaylist(browser, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
  const errors = [];
  try {
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.fulfill({ body: '', contentType: url.pathname.endsWith('.js') ? 'text/javascript' : 'text/plain' });
      const name = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
      if (!files.has(name)) return route.fulfill({ status: 404, body: '' });
      const contentType = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }[path.extname(name)];
      return route.fulfill({ body: read(name), contentType });
    });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin, { waitUntil: 'load' });
    await page.evaluate(() => {
      portalState.currentUser = { uid: 'synthetic-student' };
      portalState.currentProfile = { role: 'student', grammarAccessMode: 'all' };
      portalState.firebaseEnabled = false;
      portalState.authResolved = true;
      window.requestedGrammarPaths = [];
      fetchPortalStorageBlob = async objectPath => {
        window.requestedGrammarPaths.push(objectPath);
        throw Error('Synthetic video response');
      };
      showPortalScreen();
    });
    await page.locator('#portal-grammar-lab-btn').click();
    const tabs = page.locator('#grammar-screen [role="tab"]');
    assert.deepEqual(await tabs.allTextContents().then(values => values.map(value => value.trim())), ['LV.00', 'LV.01', 'LV.02', 'LV.03', 'LV.04']);
    const starterTab = page.locator('#grammar-tab-lv01');
    assert.equal(await starterTab.isVisible(), false);
    assert.equal(await starterTab.isDisabled(), true);
    assert.equal(await page.locator('#grammar-course-title').innerText(), 'LV.01');
    await page.evaluate(() => restoreAppRoute({ screenId: 'grammar-player-screen', grammarLevelId: 'lv01', grammarUnitId: 'GIS-C00-U01', grammarPartIndex: 0 }));
    assert.equal(await page.locator('#grammar-course-title').innerText(), 'LV.01');
    assert.equal(await page.evaluate(() => requestedGrammarPaths.length), 0, 'An old player route must not load a hidden course');
    const highSchoolTab = page.locator('#grammar-tab-lv-high-school');
    assert.equal(await highSchoolTab.isVisible(), false, 'Even students with all units cannot see LV.04');
    assert.equal(await highSchoolTab.isDisabled(), true);
    await page.evaluate(() => restoreAppRoute({ screenId: 'grammar-player-screen', grammarLevelId: 'lv-high-school', grammarUnitId: 'GI2-C01-U01', grammarPartIndex: 1 }));
    assert.equal(await page.locator('#grammar-screen').isVisible(), true);
    assert.equal(await page.evaluate(() => requestedGrammarPaths.length), 0, 'Students cannot restore an old LV.04 player route');
    await page.evaluate(async () => {
      portalState.currentProfile = { role: 'admin', adminScope: 'assigned', classIds: ['synthetic-class'] };
      await openGrammarPortal('lv02');
    });
    assert.equal(await highSchoolTab.isVisible(), true, 'Assigned teachers retain LV.04 access');
    const firstVisibleTab = page.locator('#grammar-tab-lv02');
    const firstTabBox = await firstVisibleTab.boundingBox();
    assert.ok(firstTabBox.width >= 44 && firstTabBox.height >= 44);
    await firstVisibleTab.focus();
    await page.keyboard.press('End');
    assert.equal(await highSchoolTab.getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator('#grammar-course-title').innerText(), 'LV.04 · 고등학생용');
    assert.equal(await page.locator('#grammar-unit-count').innerText(), '64 UNITS');
    assert.equal(await page.locator('#grammar-video-count').innerText(), '89 VIDEOS');
    const rows = page.locator('[data-grammar-playlist-part]');
    const selection = await rows.evaluateAll(items => items.map(node => [node.dataset.grammarUnitId, Number(node.dataset.grammarPlaylistPart)]));
    assert.equal(selection.length, 89);
    assert.equal(createHash('sha256').update(selection.map(([id]) => id).join(' ')).digest('hex'), sequenceHash);
    const nextPart = new Map();
    for (const [id, part] of selection) {
      assert.equal(part, nextPart.get(id) || 0, id);
      nextPart.set(id, part + 1);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

    const secondPart = page.locator('[data-grammar-unit-id="GI2-C01-U01"][data-grammar-playlist-part="1"]');
    await secondPart.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => requestedGrammarPaths.length === 1);
    assert.deepEqual(await page.evaluate(() => requestedGrammarPaths), ['videos/grammar/GI2-C01-U01-P02.mp4']);
    assert.equal(await page.locator('#grammar-player-level').innerText(), 'LV.04');
    assert.equal(await page.locator('#grammar-player-now-part').innerText(), 'PART 02');
    assert.equal(await page.evaluate(() => getCurrentGrammarUnitContext().level.id), 'lv03');
    const route = await page.evaluate(() => captureAppRoute('grammar-player-screen'));
    assert.equal(route.grammarLevelId, highSchool);
    assert.equal(route.grammarPartIndex, 1);
    await page.goBack();
    await highSchoolTab.waitFor({ state: 'visible' });
    assert.equal(await highSchoolTab.getAttribute('aria-selected'), 'true');
    await page.goForward();
    await page.waitForFunction(() => requestedGrammarPaths.length === 2);
    assert.equal(await page.locator('#grammar-player-now-part').innerText(), 'PART 02');
    await page.goBack();
    await highSchoolTab.waitFor({ state: 'visible' });

    await page.evaluate(async () => {
      portalState.currentProfile = { role: 'student', grammarAccessMode: 'units', grammarUnitIds: ['GI2-C00-U01'] };
      await openGrammarPortal('lv-high-school');
    });
    assert.equal(await highSchoolTab.isVisible(), false);
    assert.equal(await page.locator('#grammar-course-title').innerText(), 'LV.02', 'Students can still open an assigned unit at its original level');
    await page.evaluate(async () => {
      getGrammarLevel('lv-high-school').staffOnly = false;
      await openGrammarPortal('lv-high-school');
    });
    assert.equal(await rows.count(), 1);
    await rows.first().click();
    await page.waitForFunction(() => requestedGrammarPaths.length === 3);
    assert.equal(await page.evaluate(() => requestedGrammarPaths.at(-1)), 'videos/grammar/GI2-C00-U01-P01.mp4');
    assert.equal(await page.locator('#grammar-part-list [data-grammar-part-index]').count(), 1);
    await page.evaluate(async () => { await selectGrammarVideoPart(1); await handleGrammarVideoEnded(); });
    assert.equal(await page.evaluate(() => requestedGrammarPaths.length), 3, 'Do not play an extra part outside LV.04');
    await page.evaluate(() => openGrammarPortal('lv03'));
    await page.locator('#grammar-tab-lv03').waitFor({ state: 'visible' });
    await page.locator('#grammar-course-list [data-grammar-unit-id="GI2-C00-U01"]').click();
    await page.waitForFunction(() => requestedGrammarPaths.length === 4);
    assert.equal(await page.locator('#grammar-player-level').innerText(), 'LV.02');
    assert.equal(await page.locator('#grammar-part-list [data-grammar-part-index]').count(), 4);
    await page.evaluate(async () => {
      portalState.currentProfile.grammarUnitIds = ['GIS-C00-U01'];
      await openGrammarPortal('lv-high-school');
    });
    assert.equal(await highSchoolTab.isVisible(), false, 'Hide a course when the student has no eligible units');
    assert.equal(await page.locator('#portal-screen').isVisible(), true, 'Return home when the only assigned course is hidden');
    await page.evaluate(async () => {
      const original = getGrammarLevel('lv01');
      original.hidden = false;
      await openGrammarPortal(original.id);
    });
    assert.equal(await starterTab.isVisible(), true, 'Turning off the flag restores the course');
    assert.equal(await page.locator('#grammar-course-title').innerText(), 'LV.00');
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  try {
    for (const width of [390, 1280]) await testPlaylist(browser, width);
  } finally {
    await browser.close();
  }
  console.log('GRAMMAR playlist: student closure, teacher access, reversible settings, ordered parts and history passed on mobile and desktop.');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
