import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,existsSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {connect,insert} from '../lib/store.mjs';
test('administrator CLI exports safely, backs up online, deletes, restores without resurrecting deleted records',()=>{
 const dir=mkdtempSync(join(tmpdir(),'rl-ops-'));const path=join(dir,'waitlist.sqlite');
 const env={...process.env,DATABASE_PATH:path,RATE_LIMIT_SECRET:'operations-test-secret-'.repeat(3)};
 const cli=(args,input)=>{const result=spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/waitlist-admin.mjs',import.meta.url)),...args],{env,input,encoding:'utf8'});assert.equal(result.status,0,result.stderr);return result.stdout.trim();};
 try{let db=connect(path);insert(db,{email:'ops@example.com',plan:'pro',interval:'annual',source:'pricing'});db.close();
  assert.equal(JSON.parse(cli(['count'])).count,1);
  const exported=cli(['export']);assert.match(exported,/^email,plan,interval,source,consent_version,created_at/);assert.equal(exported.split('\n').length,2);
  const snapshot=cli(['backup']);assert.ok(existsSync(snapshot));assert.equal(statSync(snapshot).mode&0o777,0o600);
  assert.equal(JSON.parse(cli(['delete','--stdin'],'ops@example.com\n')).deleted,1);
  cli(['restore',snapshot,'--offline']);assert.equal(JSON.parse(cli(['count'])).count,0);
  const result=spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/waitlist-admin.mjs',import.meta.url)),'restore',snapshot],{env,encoding:'utf8'});assert.notEqual(result.status,0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
