import {connect,list,csv,deleteEmail,makeBackup,maintain,restoreBackup,databasePath} from '../lib/store.mjs';
import {readFileSync} from 'node:fs';
process.umask(0o077);
const [command,arg,flag]=process.argv.slice(2);const path=databasePath();
try{
 if(command==='restore'){
  if(!arg||flag!=='--offline')throw new Error('Stop the web container first, then use restore <backup> --offline');
  await restoreBackup(arg,path,process.env.RATE_LIMIT_SECRET);console.log('Restore complete; retention and deletion records applied.');
 }else{
  const db=connect();try{
   if(command==='export'){maintain(db,path);process.stdout.write(csv(list(db)));}
   else if(command==='count')console.log(JSON.stringify({count:db.prepare('SELECT COUNT(*) AS count FROM waitlist').get().count}));
   else if(command==='delete'){
    if(arg!=='--stdin')throw new Error('Pass the email on stdin: delete --stdin');
    const email=readFileSync(0,'utf8').trim();if(!email||!email.includes('@'))throw new Error('Invalid email input');
    const deleted=deleteEmail(db,email,process.env.RATE_LIMIT_SECRET,path);db.exec('PRAGMA wal_checkpoint(TRUNCATE)');console.log(JSON.stringify({deleted}));
   }else if(command==='backup')console.log(await makeBackup(db,path));
   else if(command==='maintain')console.log(JSON.stringify({expired:maintain(db,path)}));
   else throw new Error('Use count | export | delete --stdin | backup | maintain | restore <backup> --offline');
  }finally{db.close();}
 }
}catch(error){console.error(error instanceof Error?error.message:'Operation failed');process.exitCode=1;}
