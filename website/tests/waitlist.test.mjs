import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync,utimesSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connect,insert,list,deleteEmail,makeBackup,restoreBackup,maintain,csv,RETENTION_MS,BACKUP_MS} from '../lib/store.mjs';
import {handleWaitlist,validate} from '../lib/waitlist.mjs';
const secret='test-only-secret-'.repeat(4);
const valid={email:'trial+tag@example.com',plan:'pro',interval:'annual',source:'pricing',consent:true,company:''};
test('validation preserves aliases, rejects bad payloads and normalizes plan billing',()=>{
 assert.equal(validate({...valid,email:' Trial+TAG@Example.com '}).email,'trial+tag@example.com');
 for(const change of [{email:'bad'},{email:'a@b@c.com'},{consent:false},{plan:'admin'},{interval:'none'},{source:'https://secret.test/?email=x'},{company:'bot'}, {email:'x\n@example.com'}])assert.equal(validate({...valid,...change}),null);
 assert.equal(validate({...valid,plan:'free'}).interval,'none');
});
test('persistent dedupe never overwrites original intent; backup restore honors deletion and retention',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'rl-store-'));const path=join(dir,'list.sqlite');let db=connect(path);const now=Date.now();
 try{
  assert.equal(insert(db,valid,now),1);assert.equal(insert(db,{...valid,plan:'free',interval:'none'},now),0);db.close();db=connect(path);assert.equal(list(db)[0].plan,'pro');
  const file=await makeBackup(db,path,now);assert.ok(existsSync(file));
  await assert.rejects(restoreBackup(file,path,secret,now+BACKUP_MS+1),/seven-day recovery/);
  assert.equal(deleteEmail(db,valid.email,secret,path,now+1000),1);db.close();
  await restoreBackup(file,path,secret,now+2000);db=connect(path);assert.equal(list(db).length,0);
  insert(db,{...valid,email:'expired@example.com'},now-RETENTION_MS-1);insert(db,{...valid,email:'current@example.com'},now);
  assert.equal(list(db).length,1);utimesSync(file,new Date(now-BACKUP_MS-1000),new Date(now-BACKUP_MS-1000));maintain(db,path,now);assert.equal(existsSync(file),false);
  const fresh=await makeBackup(db,path,now+3000);db.close();await restoreBackup(fresh,path,secret,now+4000);db=connect(path);assert.equal(list(db).length,1);
  assert.match(csv([{...valid,email:'=payload@example.com',created_at:now,consent_version:'v1'}]),/"'=payload/);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
test('HTTP: persist, duplicate, invalid, origin, body limits, rate limit, unavailable and disabled',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'rl-http-'));const old={...process.env};
 Object.assign(process.env,{DATABASE_PATH:join(dir,'waitlist.sqlite'),SITE_URL:'https://example.test',CONTACT_EMAIL:'owner@example.test',WAITLIST_ENABLED:'true',RATE_LIMIT_SECRET:secret});
 const req=(body=valid,headers={})=>new Request('https://example.test/api/waitlist',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.test','X-Forwarded-Proto':'https','X-Real-IP':'192.0.2.1',...headers},body:typeof body==='string'?body:JSON.stringify(body)});
 try{
  assert.equal((await handleWaitlist(req())).status,200);assert.equal((await handleWaitlist(req({...valid,plan:'free'}))).status,200);
  let db=connect();assert.equal(list(db).length,1);assert.equal(list(db)[0].plan,'pro');db.close();
  assert.equal((await handleWaitlist(req({...valid,consent:false}))).status,400);
  assert.equal((await handleWaitlist(req(valid,{Origin:'https://evil.test'}))).status,403);
  assert.equal((await handleWaitlist(req(valid,{'X-Forwarded-Proto':'http'}))).status,503);
  assert.equal((await handleWaitlist(req(valid,{'Content-Type':'text/plain'}))).status,415);
  assert.equal((await handleWaitlist(req('a'.repeat(9000),{'X-Real-IP':'192.0.2.2'}))).status,413);
  assert.equal((await handleWaitlist(req('{'))).status,400);assert.equal((await handleWaitlist(req())).status,200);assert.equal((await handleWaitlist(req())).status,429);
  process.env.DATABASE_PATH='/dev/null/waitlist.sqlite';assert.equal((await handleWaitlist(req(valid,{'X-Real-IP':'192.0.2.3'}))).status,503);
  process.env.WAITLIST_ENABLED='false';assert.equal((await handleWaitlist(req())).status,503);
 }finally{for(const key of Object.keys(process.env))if(!(key in old))delete process.env[key];Object.assign(process.env,old);rmSync(dir,{recursive:true,force:true});}
});
