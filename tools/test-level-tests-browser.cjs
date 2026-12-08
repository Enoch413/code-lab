const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require('./browser-tests/node_modules/playwright');
const root = path.resolve(__dirname, '..'), read = name => fs.readFileSync(path.join(root, name));
const files = new Set(Object.keys(JSON.parse(read('tools/latest-public-release.json')).fileHashes));
const homeTarget = 'https://ipsicode-level-tests.nimbler413.chatgpt.site/';
const targets = [
  'https://vocacode-level-test.nimbler413.chatgpt.site/',
  'https://grammarcode-diagnosis.nimbler413.chatgpt.site/',
  'https://ipsicode-syntax-level.nimbler413.chatgpt.site/'
];
(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { channel: 'msedge' } : {}) });
  let groups = 0;
  try {
    for (const width of [390, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 1000 }, serviceWorkers: 'block' });
      const denied = [], errors = [];
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.href === homeTarget || targets.includes(url.href)) return route.fulfill({ contentType: 'text/html', body: '<title>Synthetic external test</title>' });
        if (url.origin === 'http://127.0.0.1:4177') {
          const name = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
          if (files.has(name)) return route.fulfill({ body: read(name), contentType: name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : name.endsWith('.html') ? 'text/html' : 'application/octet-stream' });
          return route.fulfill({ status: 404, body: '' });
        }
        if (/firestore|identitytoolkit|firebaseio|firebasestorage|cloudfunctions/.test(url.hostname)) denied.push(url.hostname);
        // Do not load remote SDKs, fonts, analytics, or production data in this test.
        return route.fulfill({ body: '', contentType: url.pathname.endsWith('.js') ? 'text/javascript' : 'text/plain' });
      });
      const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
      await page.goto('http://127.0.0.1:4177/', { waitUntil: 'load' });
      await page.waitForFunction(() => typeof showPortalScreen === 'function' && typeof runDrawerAction === 'function');
      await page.evaluate(() => {
        localStorage.setItem('rotation_portal_counsel_requests_v1', '[{"id":"synthetic-preserved-record"}]');
        localStorage.setItem('rotation_portal_counsel_slots_v1', '[{"id":"synthetic-preserved-slot"}]');
        portalState.currentUser = { uid: 'synthetic-student', email: 'synthetic@example.invalid' };
        portalState.currentProfile = { uid: 'synthetic-student', name: '테스트 학생', loginId: 'synthetic', role: 'student', classIds: ['synthetic-class'], loginDisabled: false, grammarAccessMode: 'none' };
        portalState.firebaseEnabled = false; portalState.authResolved = true;
        showPortalScreen();
      });
      assert.equal(await page.locator('#portal-level-test-btn').isVisible(), true);
      const homePopupPromise = context.waitForEvent('page');
      await page.locator('#portal-level-test-btn').focus(); await page.keyboard.press('Enter');
      const homePopup = await homePopupPromise;
      await homePopup.waitForLoadState();
      assert.equal(homePopup.url(), homeTarget);
      assert.equal(await homePopup.evaluate(() => window.opener), null);
      await homePopup.close();
      assert.equal(await page.locator('#portal-screen').isVisible(), true);
      await page.locator('#app-menu-btn').click();
      await page.locator('#drawer-level-test-btn').click();
      await page.waitForFunction(() => document.querySelector('#level-test-screen').classList.contains('active'));
      assert.equal(await page.getByRole('heading', { name: '어휘 레벨테스트' }).count(), 1);
      assert.equal(await page.getByRole('heading', { name: '문법 레벨테스트' }).count(), 1);
      assert.equal(await page.getByRole('heading', { name: '구문 레벨테스트' }).count(), 1);
      for (const [index, id] of ['level-test-vocabulary', 'level-test-grammar', 'level-test-syntax'].entries()) {
        const link = page.locator('#' + id); await link.focus();
        assert.equal(await link.getAttribute('target'), '_blank');
        assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
        assert.ok(await link.evaluate(node => parseFloat(getComputedStyle(node).outlineWidth) >= 2));
        const popupPromise = context.waitForEvent('page'); await page.keyboard.press('Enter'); const popup = await popupPromise;
        await popup.waitForLoadState(); assert.equal(popup.url(), targets[index]);
        assert.equal(await popup.evaluate(() => window.opener), null); await popup.close();
      }
      assert.equal(await page.locator('#level-test-screen a').count(), 3);
      assert.equal(await page.locator('[id*="counsel"], [data-counsel-type]').count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const heading = await page.locator('#level-test-screen .hd').boundingBox(), chrome = await page.locator('#app-chrome').boundingBox();
      assert.ok(heading.y >= chrome.y + chrome.height, 'The fixed app menu must not obscure the level test heading');
      for (const link of await page.locator('#level-test-screen a').all()) {
        const size = await link.boundingBox(); assert.ok(size.width >= 44 && size.height >= 44);
      }
      const shotDir = path.join(root, '.local/level-test-replacement'); fs.mkdirSync(shotDir, { recursive: true });
      await page.screenshot({ path: path.join(shotDir, 'level-test-' + width + '.png'), fullPage: true });
      await page.goBack();
      await page.waitForFunction(() => document.querySelector('#portal-screen').classList.contains('active'));
      await page.goForward();
      await page.waitForFunction(() => document.querySelector('#level-test-screen').classList.contains('active'));
      await page.locator('#app-chrome-title').getByRole('button', { name: 'HOME', exact: true }).click();
      await page.waitForFunction(() => document.querySelector('#portal-screen').classList.contains('active'));
      await page.locator('#app-menu-btn').click();
      await page.locator('#drawer-level-test-btn').click();
      await page.waitForFunction(() => document.querySelector('#level-test-screen').classList.contains('active'));
      for (const screenId of ['counsel-screen', 'counsel-history-screen', 'counsel-form-screen']) {
        await page.evaluate(id => restoreAppRoute({ screenId: id }), screenId);
        assert.equal(await page.locator('#level-test-screen').isVisible(), true);
      }
      await page.evaluate(() => { portalState.currentProfile.classIds = ['class-grammar-only']; showPortalScreen(); });
      assert.equal(await page.locator('#portal-level-test-btn').isVisible(), true);
      assert.equal(await page.locator('#portal-prep-btn').isVisible(), false);
      assert.equal(await page.locator('#portal-check-btn').isVisible(), false);
      const grammarStudentPopupPromise = context.waitForEvent('page');
      await page.locator('#portal-level-test-btn').click();
      const grammarStudentPopup = await grammarStudentPopupPromise;
      await grammarStudentPopup.waitForLoadState();
      assert.equal(grammarStudentPopup.url(), homeTarget);
      await grammarStudentPopup.close();
      await page.evaluate(() => openLevelTestPortal());
      assert.equal(await page.locator('#level-test-screen').isVisible(), false);
      await page.evaluate(() => { portalState.currentProfile.role = 'admin'; showPortalScreen(); });
      assert.equal(await page.locator('#portal-level-test-btn').isVisible(), true);
      assert.deepEqual(await page.evaluate(() => [localStorage.getItem('rotation_portal_counsel_requests_v1'), localStorage.getItem('rotation_portal_counsel_slots_v1')]), ['[{"id":"synthetic-preserved-record"}]', '[{"id":"synthetic-preserved-slot"}]']);
      assert.deepEqual(denied, []); assert.deepEqual(errors, []);
      await context.close(); groups++;
    }
  } finally { await browser.close(); }
  console.log(JSON.stringify({ levelTestBrowserGroups: groups, viewports: [390,1280], keyboardAndDrawer: true, safeExternalLinks: true, oldRoutesMigrated: true, grammarOnlyRestrictionPreserved: true, legacyLocalRecordsPreserved: true, productionAccess: false }));
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
