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

async function testSyntaxCode(page) {
  const ids = [
    'GI2-C01-U01','GI2-C01-U02','GI3-C04-U04','GI3-C01-U01','GI3-C01-U02','GI2-C03-U01','GI3-C02-U01','GI3-C02-U02',
    'GI2-C07-U01','GI3-C03-U01','GI3-C03-U02','GI3-C04-U01','GI2-C04-U02','GI2-C04-U03','GI3-C04-U03','GI3-C05-U01',
    'GI3-C05-U02','GI3-C06-U01','GI3-C06-U02','GI3-C06-U03','GI3-C09-U01','GI3-C09-U03','GI3-C09-U02','GI3-C09-U04',
    'GI1-C11-U03','GI3-C08-U02','GI2-C10-U01','GI3-C08-U01','GI3-C07-U01','GI3-C07-U02','GI3-C10-U01','GI3-C10-U02'
  ];
  const order = [[1],[2],[3],[4,5],[6,7],[8],[9],[10,11],[12],[13],[14],[15],[16,17],
    [18],[19],[20],[21],[22],[23],[24],[25],[26],[27,28],[29,30],[31,32]];
  const files = await page.evaluate(ids => ids.map(id =>
    getGrammarUnitContext(id).unit.videos.map(name => 'videos/grammar/' + name)
  ), ids);
  assert.equal(new Set(files.flat()).size, 50);
  await page.locator('#syntax-tab-basic').focus();
  await page.keyboard.press('ArrowRight');
  const list = page.locator('#syntax-course-list');
  assert.equal(await list.getAttribute('aria-labelledby'), 'syntax-tab-code');
  assert.equal(await page.locator('#syntax-course-title').innerText(), 'SYNTAX CODE');
  const rows = list.locator('[data-syntax-unit]');
  assert.equal(await rows.count(), 25);
  const labels = ['01','02','03~04','05','06','07','08','09','10~11','12','13','14','15~18',
    '19~20','21','22','23~26','27~28','29','30','31','32~33','34','35','36'];
  assert.deepEqual(await rows.locator('.grammar-unit-index').allTextContents(), labels.map(n => 'CODE ' + n));
  assert.deepEqual(await rows.locator('.grammar-unit-media').allTextContents(), order.map(v =>
    '영상 ' + v.map(i => String(i).padStart(2,'0')).join(' · ')
  ));
  assert.equal(await rows.nth(12).locator('.grammar-unit-title').innerText(),
    '주어로 쓰이는 동명사 · 보어와 목적어로 쓰이는 동명사 · 전치사의 목적어로 쓰이는 동명사 · 동명사의 다양한 형태');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.evaluate(() => { syntaxRequests.length = 0; });
  await rows.nth(2).click();
  assert.equal(await page.locator('#syntax-player-unit-number').innerText(), 'CODE 03~04');
  assert.equal(await page.locator('#syntax-player-title').innerText(), '사역동사와 지각동사 · 목적격보어로 쓰이는 to부정사');
  await page.locator('#syntax-next-btn').click();
  assert.equal(await page.locator('#syntax-player-title').innerText(), '완료시제');
  const parts = page.locator('#syntax-code-parts button');
  assert.equal(await parts.count(), 4);
  await parts.last().click();
  assert.equal(await page.locator('#syntax-player-page').innerText(), '영상 05 · Part 2');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('#syntax-retry-btn').click();
  await page.goBack();
  await list.waitFor({state:'visible'});
  assert.equal(await page.evaluate(() => document.activeElement.dataset.syntaxUnit), '5');
  await page.goForward();
  await page.locator('#syntax-player-screen').waitFor({state:'visible'});
  assert.deepEqual(await page.evaluate(() => syntaxRequests), [files[2][0], files[3][0], ...Array(3).fill(files[4][1])]);
  const result = await page.evaluate(async () => {
    const requests = [];
    for(const row of document.querySelectorAll('[data-syntax-unit]')){
      const unit = Number(row.dataset.syntaxUnit);
      syntaxRequests.length = 0;
      await openSyntaxUnit('code', unit);
      if(document.getElementById('syntax-player-title').textContent !== row.querySelector('.grammar-unit-title').textContent) throw Error('Wrong CODE title');
      if(document.getElementById('syntax-player-unit-number').textContent !== row.querySelector('.grammar-unit-index').textContent) throw Error('Wrong CODE number');
      const count = document.querySelectorAll('#syntax-code-parts button').length;
      for(let p = 1; p < count; p++) await openSyntaxUnit('code', unit, p);
      requests.push([...syntaxRequests]);
    }
    syntaxRequests.length = 0;
    await openSyntaxUnit('code', 1);
    for(const step of [1,-1]){
      const button = document.getElementById(step === 1 ? 'syntax-next-btn' : 'syntax-prev-btn');
      for(let i = 0; !button.disabled && i < 55; i++) await moveSyntaxVideo(step);
      if(!button.disabled) throw Error('Playlist boundary');
    }
    return {requests, traversal:[...syntaxRequests]};
  });
  assert.deepEqual(result.requests, order.map(nums => nums.flatMap(n => files[n-1])));
  assert.deepEqual(result.traversal, [...files.flat(), ...files.flat().reverse().slice(1)]);
  await page.locator('#syntax-list-btn').click();
  await page.locator('#syntax-tab-basic').click();
  await page.evaluate(() => { syntaxRequests.length = 0; });
}

async function testSyntax(page) {
  await page.evaluate(() => {
    portalState.currentProfile = { role: 'admin', adminScope: 'assigned', classIds: ['regular'] };
    window.syntaxRequests = [];
    fetchPortalStorageBlob = async path => {
      window.syntaxRequests.push(path);
      throw Object.assign(new Error('offline'), { status: 404 });
    };
    showPortalScreen();
  });
  const home = page.locator('#portal-syntax-btn');
  const units = page.locator('[data-syntax-unit]');
  const order = ['VOCABULARY','FRAME','SYNTAX','PREP','CHECK','LEVEL TEST','ADMIN'];
  assert.deepEqual(await page.locator('#portal-screen .portal-card:visible .portal-title').allTextContents(), order);
  assert.equal(await page.locator('#portal-vocabulary-btn').getAttribute('href'), 'https://enoch413.github.io/word-lab/app/');
  assert.deepEqual(await page.locator('#app-drawer [data-drawer-action]').evaluateAll(nodes =>
    nodes.map(n => n.dataset.drawerAction).filter(s => ['prep','check','grammar-lab','syntax','vocabulary','level-test'].includes(s))
  ), ['vocabulary','grammar-lab','syntax','prep','check','level-test']);
  await home.click();
  const contents = {
    intro: {
      chapters: [5,5,4,5,5,4,4,4,5,6,4,5], parts: 4, references: 13,
      pages: [24,26,28,30,32,38,39,40,41,42,48,50,52,54,60,61,62,64,65,72,74,76,78,79,84,86,88,90,98,100,102,104,110,112,114,116,122,124,126,127,128,134,136,137,138,140,142,148,150,152,154,162,164,166,168,170]
    },
    basic: {
      chapters: [7,7,6,6,5,6,6,7,6,3,4,9,8,6,7,8], parts: 5, references: 18,
      pages: [24,25,26,28,29,30,31,36,37,38,39,40,41,42,46,48,50,52,54,56,60,62,64,65,66,67,72,73,74,76,78,82,83,84,86,88,89,94,95,97,98,99,100,104,105,106,107,108,109,110,116,118,120,121,122,124,128,130,132,138,140,142,144,150,151,152,154,155,156,157,158,160,164,165,166,167,168,169,170,172,178,179,180,180,182,183,186,188,190,191,192,193,194,200,202,204,205,206,208,209,211]
    }
  };
  for (const [id, {chapters, parts, references, pages}] of Object.entries(contents)) {
    if (id === 'basic') await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#syntax-tab-' + id).getAttribute('aria-selected'), 'true');
    const list = page.locator('#syntax-course-list');
    assert.equal(await list.locator('h3').count(), parts);
    assert.deepEqual(await list.locator('.grammar-chapter-card').evaluateAll(cards => cards.map(c => c.querySelectorAll('button').length)), chapters);
    assert.equal(await list.locator('.syntax-reference').count(), references);
    assert.equal(await list.locator('button').count(), pages.length);
    assert.deepEqual(await units.locator('.grammar-unit-index').allTextContents(), pages.map((_, i) => 'UNIT ' + String(i+1).padStart(2,'0')));
    assert.deepEqual(await units.locator('.grammar-unit-media').allTextContents(), pages.map(p => 'p. ' + p));
    assert.ok(await units.evaluateAll(nodes => nodes.every((node,i) =>
      Number(node.dataset.syntaxUnit) === i+1 && node.querySelector('.grammar-unit-title').textContent.trim() &&
      node.getAttribute('aria-label').includes(node.querySelector('.grammar-unit-title').textContent)
    )));
    assert.ok((await units.first().boundingBox()).height >= 44);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await testSyntaxCode(page);
  await units.last().click();
  assert.equal(await page.locator('#syntax-player-title').innerText(), '주어를 부사로 해석해야 하는 구문');
  assert.equal(await page.locator('#syntax-player-chapter').innerText(), 'CHAPTER 16 · 특수구문');
  assert.equal(await page.locator('#syntax-player-page').innerText(), '교재 211쪽');
  assert.equal(await page.locator('#syntax-next-btn').isDisabled(), true);
  await page.locator('#syntax-retry-btn').click();
  await page.locator('#syntax-prev-btn').click();
  assert.deepEqual(await page.evaluate(() => syntaxRequests), ['videos/syntax/basic-101.mp4','videos/syntax/basic-101.mp4','videos/syntax/basic-100.mp4']);
  await page.goBack();
  await page.locator('#syntax-screen').waitFor({state:'visible'});
  assert.equal(await page.evaluate(() => document.activeElement.dataset.syntaxUnit), '100');
  await page.goForward();
  await page.locator('#syntax-player-screen').waitFor({state:'visible'});
  assert.equal(await page.locator('#syntax-player-unit-number').innerText(), 'UNIT 100');
  assert.equal(await page.locator('#syntax-player-title').innerText(), '부정구문');
  await page.goBack();
  await units.nth(99).click();
  assert.equal(await page.evaluate(() => history.state.appRoute.syntaxUnit), 100, 'Reopening the same unit must push a player route');
  await page.locator('#syntax-list-btn').click();
  await page.locator('#syntax-tab-intro').click();
  await page.evaluate(() => {
    fetchPortalStorageBlob = (path, type, signal) => new Promise(resolve => {
      window.pendingVideo = { path, signal, resolve };
    });
  });
  await units.first().click();
  assert.ok(await page.locator('#syntax-prev-btn').isDisabled());
  await page.goBack();
  await units.first().waitFor({state:'visible'});
  await page.goForward();
  await page.locator('#syntax-player-screen').waitFor({state:'visible'});
  assert.equal(await page.evaluate(() => portalState.isRestoringHistory), false, 'Pending video must not hold history restoration');
  await page.locator('#syntax-list-btn').click();
  assert.equal(await page.evaluate(async () => {
    const {path, signal, resolve} = pendingVideo;
    resolve(new Blob(['late']));
    await Promise.resolve();
    return path === 'videos/syntax/intro-01.mp4' && signal.aborted && !document.querySelector('#syntax-video-player').src;
  }), true);
  await page.evaluate(() => {
    fetchPortalStorageBlob = async path => { syntaxRequests.push(path); throw Error('unexpected request'); };
    window.syntaxRequests = [];
    openSyntaxUnit('code', 4);
    openSyntaxUnit('code', 37);
    openSyntaxUnit('code', 5, -1);
    openSyntaxUnit('code', 5, 4);
    openSyntaxUnit('basic', 102);
    openSyntaxUnit('intro', 0);
    openSyntaxUnit('other', 1);
  });
  for (const profile of [
    {role:'student', classIds:['regular'], grammarAccessMode:'all'},
    {role:'student', classIds:['regular'], grammarAccessMode:'none'},
    {role:'student', classIds:['class-grammar-only','regular'], grammarAccessMode:'all'},
    {role:'student', classIds:['regular'], syntaxCodeAccess:true, passwordResetRequired:true},
    {role:'student', classIds:['regular'], syntaxCodeAccess:true, loginDisabled:true},
    {role:'student', classIds:[]}, {role:'admin', classIds:['regular'], passwordResetRequired:true},
    {role:'admin', loginDisabled:true}
  ]) {
    await page.evaluate(profile => {
      portalState.currentProfile = profile;
      showPortalScreen();
      runDrawerAction('syntax');
      openSyntaxUnit('code', 1);
      restoreAppRoute({screenId:'syntax-player-screen', syntaxLevelId:'code', syntaxUnit:5, syntaxPartIndex:1});
      restoreAppRoute({screenId:'syntax-player-screen', syntaxLevelId:'intro', syntaxUnit:1});
    }, profile);
    assert.equal(await home.isVisible(), false);
    assert.ok(await page.locator('#drawer-syntax-btn').isDisabled());
    assert.ok(await page.locator('#portal-screen').isVisible());
  }
  assert.deepEqual(await page.evaluate(() => syntaxRequests), []);
  // Student granted SYNTAX CODE only: sees SYNTAX CODE without intro/basic or GRAMMAR portal.
  await page.evaluate(() => {
    portalState.currentProfile = {role:'student', classIds:['class-1-gangseo-a'], grammarAccessMode:'units', grammarUnitIds:[], syntaxCodeAccess:true};
    portalState.syntaxLevelId = 'intro';
    showPortalScreen();
  });
  assert.equal(await home.isVisible(), true, 'SYNTAX CODE student must see SYNTAX home card');
  assert.equal(await page.locator('#portal-grammar-lab-btn').isVisible(), false, 'SYNTAX CODE only student must not see GRAMMAR portal');
  assert.equal(await page.locator('#portal-vocabulary-btn').isVisible(), false, 'Students must not see VOCABULARY tab');
  assert.deepEqual(await page.locator('#portal-screen .portal-card:visible .portal-title').allTextContents(), ['PREP','CHECK','SYNTAX','LEVEL TEST']);
  await home.click();
  assert.ok(await page.locator('#syntax-screen').isVisible());
  assert.equal(await page.locator('#syntax-tab-intro').isVisible(), false, 'Student must not see intro tab');
  assert.equal(await page.locator('#syntax-tab-basic').isVisible(), false, 'Student must not see basic tab');
  assert.equal(await page.locator('#syntax-tab-code').isVisible(), true, 'Student must see SYNTAX CODE tab');
  assert.equal(await page.locator('#syntax-course-title').textContent(), 'SYNTAX CODE');
  await page.evaluate(() => {
    openSyntaxUnit('intro', 1);
    openSyntaxUnit('basic', 1);
    restoreAppRoute({screenId:'syntax-player-screen', syntaxLevelId:'intro', syntaxUnit:1});
  });
  assert.deepEqual(await page.evaluate(() => syntaxRequests), [], 'Student must not trigger intro/basic video requests');
  assert.ok(await page.locator('#syntax-screen').isVisible());
  await page.evaluate(async () => { await openSyntaxUnit('code', 1, 0); });
  assert.deepEqual(await page.evaluate(() => syntaxRequests.splice(0)), ['videos/grammar/GI2-C01-U01-P01.mp4']);
  assert.equal(await page.evaluate(() => getSyntaxCodeObjectPaths().length), 50, 'SYNTAX CODE must resolve 50 video paths');
  // Assistant role: sees ONLY VOCABULARY card pointing directly to archive mode.
  await page.evaluate(() => {
    portalState.currentProfile = {role:'assistant', wordLabAccess:'all', classIds:[], name:'WORD LAB 조교', studentId:'wordlab'};
    showPortalScreen();
  });
  assert.deepEqual(await page.locator('#portal-screen .portal-card:visible .portal-title').allTextContents(), ['VOCABULARY']);
  assert.equal(await page.locator('#portal-vocabulary-btn').getAttribute('href'), 'https://enoch413.github.io/word-lab/app/?mode=archive');
  assert.equal(await page.locator('#portal-user-meta').textContent().then(t => t.includes('조교')), true);
  await page.evaluate(() => {
    runDrawerAction('prep');
    runDrawerAction('check');
    runDrawerAction('grammar-lab');
    runDrawerAction('syntax');
    runDrawerAction('level-test');
    runDrawerAction('admin');
  });
  assert.ok(await page.locator('#portal-screen').isVisible(), 'Assistant cannot navigate to other portal screens');
  await page.evaluate(() => {
    portalState.currentProfile = {role:'assistant', wordLabAccess:'all', classIds:[], passwordResetRequired:true};
    showPortalScreen();
  });
  assert.equal(await page.locator('#portal-vocabulary-btn').isVisible(), false, 'Pending password reset must hide VOCABULARY for assistant');
  await page.evaluate(() => {
    portalState.currentProfile = {role:'admin', adminScope:'all', classIds:[]};
    showPortalScreen();
  });
  await page.locator('#app-menu-btn').click();
  await page.locator('#drawer-syntax-btn').click();
  assert.ok(await page.locator('#syntax-screen').isVisible());
  const paths = await page.evaluate(async () => {
    for(const level of SYNTAX_LEVELS.filter(item => !item.codes)){
      openSyntaxPortal(level.id);
      const buttons = Array.from(document.querySelectorAll('[data-syntax-unit]'));
      for(const button of buttons){
        await openSyntaxUnit(level.id, Number(button.dataset.syntaxUnit));
        if(document.getElementById('syntax-player-title').textContent !== button.querySelector('.grammar-unit-title').textContent) throw Error('Player title drift');
      }
    }
    return syntaxRequests;
  });
  assert.deepEqual(paths, Object.entries(contents).flatMap(([id,{pages}]) =>
    pages.map((_,i) => 'videos/syntax/' + id + '-' + String(i+1).padStart(id === 'basic' ? 3 : 2,'0') + '.mp4')
  ));
}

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
    assert.deepEqual(await tabs.allTextContents().then(values => values.map(value => value.trim())), ['LV.00', 'FRAME CODE 1', 'FRAME CODE 2', 'FRAME CODE 3', 'LV.04']);
    const starterTab = page.locator('#grammar-tab-lv01');
    assert.equal(await starterTab.isVisible(), false);
    assert.equal(await starterTab.isDisabled(), true);
    assert.equal(await page.locator('#grammar-course-title').innerText(), 'FRAME CODE 1');
    await page.evaluate(() => restoreAppRoute({ screenId: 'grammar-player-screen', grammarLevelId: 'lv01', grammarUnitId: 'GIS-C00-U01', grammarPartIndex: 0 }));
    assert.equal(await page.locator('#grammar-course-title').innerText(), 'FRAME CODE 1');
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
    assert.equal(await page.locator('#grammar-course-title').innerText(), 'FRAME CODE 2', 'Students can still open an assigned unit at its original level');
    await page.evaluate(async () => {
      portalState.currentProfile = { role: 'student', grammarAccessMode: 'units', grammarUnitIds: ['GI2-C00-U01'], grammarHighSchoolAccess: true, passwordResetRequired: true };
      portalState.grammarLevelId = '';
      await openGrammarPortal();
    });
    assert.equal(await highSchoolTab.isVisible(), false, 'Pending password reset must block student LV.04');
    await page.evaluate(async () => {
      portalState.currentProfile = { role: 'student', grammarAccessMode: 'units', grammarUnitIds: ['GI2-C00-U01'], grammarHighSchoolAccess: true };
      portalState.grammarLevelId = '';
      await openGrammarPortal();
    });
    assert.equal(await highSchoolTab.isVisible(), true, 'Student with grammarHighSchoolAccess sees LV.04');
    assert.equal(await page.locator('#grammar-tab-lv02').isVisible(), false, 'LV.04 student must not see LV.01');
    assert.equal(await page.locator('#grammar-tab-lv03').isVisible(), false, 'LV.04 student must not see LV.02');
    assert.equal(await page.locator('#grammar-tab-lv04').isVisible(), false, 'LV.04 student must not see LV.03');
    assert.equal(await page.locator('#grammar-course-title').innerText(), 'LV.04 · 고등학생용', 'Student with grammarHighSchoolAccess defaults to LV.04');
    await page.evaluate(async () => { await openGrammarPortal('lv03'); });
    assert.equal(await page.locator('#grammar-course-title').innerText(), 'LV.04 · 고등학생용', 'LV.04 student cannot switch to LV.02');
    assert.equal(await rows.count(), 1);
    await page.evaluate(async () => {
      portalState.currentProfile = { role: 'student', grammarAccessMode: 'units', grammarUnitIds: ['GI2-C00-U01'] };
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
    assert.equal(await page.locator('#grammar-player-level').innerText(), 'FRAME CODE 2');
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
    await testSyntax(page);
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
  console.log('GRAMMAR playlist and SYNTAX: permissions, ordered videos, navigation and history passed on mobile and desktop.');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
