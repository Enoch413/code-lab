import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {collectLatestPublicFiles,validateLatestPublicFiles,release} from './build-latest-public.mjs'
assert.equal(process.argv.length,2,'No arguments accepted')
assert.equal(release.sourceCommit,'09c7f9757cfa4f2956abb73e74b7997eb5e7f2c7')
assert.deepEqual(release.rulesSha256,{'firestore.rules':'70e28878a4612215222ab506a759ff67f772e298346c422da591b72d708a8ad4','storage.rules':'6e3ece0777a67c48ef55424ed1a6da7977df729fcf4c7355a39a1f115fa11ba7'})
const files=collectLatestPublicFiles()
assert.equal(files.size,21)
let checks=1
for(const [name,value] of [['backups/original.zip','private'],['index.html','changed'],['session.json','{"studySets":[{}]}']]){
  const altered=new Map(files);altered.set(name,Buffer.from(value));assert.throws(()=>validateLatestPublicFiles(altered));checks++
}
const missing=new Map(files);missing.delete('rotation_portal.js');assert.throws(()=>validateLatestPublicFiles(missing));checks++
const refused=spawnSync(process.execPath,['tools/build-latest-public.mjs','--source','unreviewed'],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'})
assert.notEqual(refused.status,0);assert.ok(refused.stderr.includes('No arguments accepted'));checks++
console.log(JSON.stringify({latestReleaseChecks:checks,publicFiles:files.size,sourceCommit:release.sourceCommit,productionAccess:false}))
