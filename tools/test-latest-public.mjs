import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {collectLatestPublicFiles,validateLatestPublicFiles,release} from './build-latest-public.mjs'
assert.equal(process.argv.length,2,'No arguments accepted')
assert.equal(release.sourceCommit,'4473fe790000f4b3764fb8b7e2f4caf6230b56e5')
assert.deepEqual(release.rulesSha256,{'firestore.rules':'1fe8935a169fa604349628b401a26704b4f96cb0d4533fa0db4a8bfaa80a7e02','storage.rules':'6e3ece0777a67c48ef55424ed1a6da7977df729fcf4c7355a39a1f115fa11ba7'})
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
