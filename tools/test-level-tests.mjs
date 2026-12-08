import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
const html = read('index.html'), portal = read('rotation_portal.js'), source = read('rotation_portal_enhancements.js')
const homeLink = html.match(/<a\b[^>]*id="portal-level-test-btn"[^>]*>/)?.[0]
assert.ok(homeLink, 'The home card should be a direct external link')
assert.match(homeLink, /href="https:\/\/ipsicode-level-tests\.nimbler413\.chatgpt\.site\/"/)
assert.match(homeLink, /target="_blank"/)
assert.match(homeLink, /rel="noopener noreferrer"/)
assert.ok(html.includes('data-drawer-action="level-test"'))
assert.doesNotMatch(html, /counsel|상담/i, 'Remove student and administrator counseling screens')
assert.doesNotMatch(portal + source, /(?:function\s+\w*Counsel|PORTAL_COUNSEL|counselRequests|counselSlots)/, 'Remove counseling requests, slots and archive reads')
const screen = html.slice(html.indexOf('<div class="screen" id="level-test-screen">'), html.indexOf('<div class="screen" id="account-screen">'))
for (const [id, url] of [
  ['level-test-vocabulary', 'https://vocacode-level-test.nimbler413.chatgpt.site/'],
  ['level-test-grammar', 'https://grammarcode-diagnosis.nimbler413.chatgpt.site/'],
  ['level-test-syntax', 'https://ipsicode-syntax-level.nimbler413.chatgpt.site/']
]) {
  const tag = screen.match(new RegExp('<a\\b[^>]*id="' + id + '"[^>]*>'))?.[0]
  assert.ok(tag, id)
  assert.ok(tag.includes('href="' + url + '"'))
  assert.match(tag, /target="_blank"/)
  assert.match(tag, /rel="noopener noreferrer"/)
}
assert.match(screen, /구문 레벨테스트/)
assert.doesNotMatch(screen, /준비 중/)
assert.doesNotMatch(screen, /<iframe/)

function definition(text, name) {
  const start = [...text.matchAll(new RegExp('^(?:async )?function ' + name + '\\(', 'gm'))].at(-1)?.index
  assert.notEqual(start, undefined, name)
  const next = text.slice(start + 1).search(/\n(?:async )?function |\n(?:const|let) /)
  return text.slice(start, next < 0 ? text.length : start + 1 + next)
}
let opened = '', homeCalls = 0, authCalls = 0, blocked = false
const ctx = vm.createContext({
  portalState: { currentUser: { uid: 'synthetic' } },
  ensurePortalScreenAccess: id => id === 'level-test-screen' && !blocked,
  showAuthScreen: () => { authCalls++ }, updatePortalUserCard() {},
  activatePortalScreen: id => { opened = id }, closeAppDrawer() {},
  showPortalScreen: () => { homeCalls++ }, PREP_SCREEN_IDS: [],
  restoreFallbackRoute: () => { homeCalls++ },
  document: { getElementById: () => null },
  window: {}, db: new Proxy({}, { get() { throw Error('No database access for level tests') } })
})
vm.runInContext(definition(portal, 'openLevelTestPortal') + '\n' +
  ['runDrawerAction', 'restoreAppRoute'].map(name => definition(source, name)).join('\n'), ctx)
ctx.openLevelTestPortal(); assert.equal(opened, 'level-test-screen')
opened = ''; ctx.runDrawerAction('level-test'); assert.equal(opened, 'level-test-screen')
for (const screenId of ['level-test-screen', 'counsel-screen', 'counsel-history-screen', 'counsel-form-screen']) {
  opened = ''; ctx.restoreAppRoute({ screenId }); assert.equal(opened, 'level-test-screen', screenId)
}
opened = ''; blocked = true; ctx.openLevelTestPortal(); assert.equal(opened, '')
blocked = false; ctx.portalState.currentUser = null; ctx.openLevelTestPortal(); assert.equal(authCalls, 1)

const archive = vm.createContext({
  portalState: { currentUser: { uid: 'synthetic' } }, prepClasses: [],
  PORTAL_CLOUD_DOCS: { prep: 'prep', check: 'check' }, PORTAL_CLASS_CATALOG_DOC: 'classes',
  loadPortalExamState: async () => ({}), fetchAllPortalUsersForSuperAdmin: async () => [],
  fetchAllCheckResponses: async () => [], fetchAllQuestionIssues: async () => [],
  fetchAllPortalPrepVideoProgress: async () => [], loadCloudSetDocs: async () => [],
  loadCloudContentDoc: async () => null, normalizePortalPrepClassList: value => value,
  buildPortalPrepVideoProgressArchiveRows: () => [], clonePlainData: value => value,
  getPortalDisplayIdentity: () => 'Synthetic operator'
})
vm.runInContext(definition(source, 'buildPortalExamArchiveSnapshot'), archive)
assert.equal('counselRequests' in await archive.buildPortalExamArchiveSnapshot('Synthetic'), false)
console.log('Level tests: exact external links, retired counseling, route migration, access guards and archive isolation: OK; no Firebase access.')
