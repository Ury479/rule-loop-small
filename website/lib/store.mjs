import {DatabaseSync,backup} from 'node:sqlite';
import {mkdirSync,chmodSync,existsSync,renameSync,rmSync,readdirSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {createHmac} from 'node:crypto';
export const RETENTION_MS=180*86400000;
export const BACKUP_MS=7*86400000;
export const WINDOW_MS=600000;
export const CONSENT_VERSION='2026-09-30';
export function databasePath(){return resolve(process.env.DATABASE_PATH||'./data/waitlist.sqlite');}
export function digest(value,secret){if(!secret||secret.length<32)throw new Error('Missing server secret');return createHmac('sha256',secret).update(value).digest('hex');}
export function connect(path=databasePath()){
 mkdirSync(dirname(path),{recursive:true,mode:0o700});
 const db=new DatabaseSync(path);chmodSync(path,0o600);
 db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON;
 CREATE TABLE IF NOT EXISTS waitlist(id INTEGER PRIMARY KEY,email TEXT NOT NULL UNIQUE,plan TEXT NOT NULL CHECK(plan IN ('free','pro','unsure')),interval TEXT NOT NULL CHECK(interval IN ('none','monthly','annual')),source TEXT NOT NULL CHECK(source IN ('home','pricing','waitlist')),consent_version TEXT NOT NULL,created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS rate_limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS waitlist_created ON waitlist(created_at);`);
 return db;
}
export function rateLimit(db,key,now=Date.now()){
 db.prepare('DELETE FROM rate_limits WHERE expires_at <= ?').run(now);
 const row=db.prepare(`INSERT INTO rate_limits(key,count,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count`).get(key,now+WINDOW_MS);
 return Number(row.count)<=5;
}
export function insert(db,input,now=Date.now()){
 db.prepare('DELETE FROM waitlist WHERE created_at <= ?').run(now-RETENTION_MS);
 return db.prepare('INSERT INTO waitlist(email,plan,interval,source,consent_version,created_at) VALUES(?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING').run(input.email,input.plan,input.interval,input.source,CONSENT_VERSION,now).changes;
}
export function list(db){return db.prepare('SELECT email,plan,interval,source,consent_version,created_at FROM waitlist ORDER BY id').all();}
function ledger(path){const db=new DatabaseSync(join(dirname(path),'deletions.sqlite'));chmodSync(join(dirname(path),'deletions.sqlite'),0o600);db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS deletions(email_hash TEXT PRIMARY KEY,deleted_at INTEGER NOT NULL)');return db;}
export function deleteEmail(db,email,secret,path=databasePath(),now=Date.now()){
 const normalized=email.trim().toLowerCase();const hash=digest(normalized,secret);const log=ledger(path);
 try{log.prepare('INSERT INTO deletions VALUES(?,?) ON CONFLICT(email_hash) DO UPDATE SET deleted_at=excluded.deleted_at').run(hash,now);}finally{log.close();}
 return db.prepare('DELETE FROM waitlist WHERE email=?').run(normalized).changes;
}
export function maintain(db,path=databasePath(),now=Date.now()){
 const removed=db.prepare('DELETE FROM waitlist WHERE created_at <= ?').run(now-RETENTION_MS).changes;
 db.prepare('DELETE FROM rate_limits WHERE expires_at <= ?').run(now);
 const folder=join(dirname(path),'backups');mkdirSync(folder,{recursive:true,mode:0o700});
 for(const name of readdirSync(folder)){const f=join(folder,name);if(/^waitlist-\d+\.sqlite$/.test(name)&&statSync(f).mtimeMs<=now-BACKUP_MS)rmSync(f);}
 const log=ledger(path);try{log.prepare('DELETE FROM deletions WHERE deleted_at < ?').run(now-BACKUP_MS);}finally{log.close();}
 db.exec('PRAGMA wal_checkpoint(TRUNCATE)');return removed;
}
export async function makeBackup(db,path=databasePath(),now=Date.now()){
 maintain(db,path,now);const target=join(dirname(path),'backups',`waitlist-${now}.sqlite`);
 await backup(db,target);const snapshot=new DatabaseSync(target);try{snapshot.exec('CREATE TABLE IF NOT EXISTS backup_meta(created_at INTEGER NOT NULL); DELETE FROM backup_meta');snapshot.prepare('INSERT INTO backup_meta VALUES(?)').run(now);}finally{snapshot.close();}chmodSync(target,0o600);return target;
}
export async function restoreBackup(source,path=databasePath(),secret,now=Date.now()){
 // Caller MUST stop the serving container. Recovery uses a fresh database and reapplies deletion records.
 if(!existsSync(source))throw new Error('Backup not found');
 const src=new DatabaseSync(source,{readOnly:true});const temp=path+'.restoring';
 try{const meta=src.prepare('SELECT created_at FROM backup_meta LIMIT 1').get();if(!meta||Number(meta.created_at)<now-BACKUP_MS||Number(meta.created_at)>now+300000)throw new Error('Backup is outside the seven-day recovery window');if(src.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw new Error('Invalid backup');src.prepare('SELECT email,created_at FROM waitlist LIMIT 1').all();if(existsSync(temp))rmSync(temp);await backup(src,temp);}finally{src.close();}
 const restored=connect(temp);const log=ledger(path);
 try{const hashes=new Map(log.prepare('SELECT email_hash,deleted_at FROM deletions WHERE deleted_at >= ?').all(now-BACKUP_MS).map(x=>[x.email_hash,Number(x.deleted_at)]));for(const row of list(restored)){if(Number(row.created_at)<=now-RETENTION_MS||Number(row.created_at)<=(hashes.get(digest(row.email,secret))??-1))restored.prepare('DELETE FROM waitlist WHERE email=?').run(row.email);}restored.exec('DELETE FROM rate_limits; PRAGMA wal_checkpoint(TRUNCATE)');}finally{log.close();restored.close();}
 for(const suffix of ['-wal','-shm'])if(existsSync(path+suffix))rmSync(path+suffix);
 renameSync(temp,path);chmodSync(path,0o600);
}
export function csv(rows){const cell=v=>{let s=String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};const keys=['email','plan','interval','source','consent_version','created_at'];return [keys.join(','),...rows.map(row=>keys.map(k=>cell(k==='created_at'?new Date(Number(row[k])).toISOString():row[k])).join(','))].join('\n')+'\n';}
