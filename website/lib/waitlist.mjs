import {connect,rateLimit,insert,digest,WINDOW_MS} from './store.mjs';
function reply(status,code){return Response.json(status===200?{accepted:true}:{error:code},{status,headers:{'Cache-Control':'no-store',...(status===429?{'Retry-After':'600'}:{})}});}
export function validate(body){
 if(!body||typeof body!=='object'||Array.isArray(body))return null;
 const {email,plan,interval,source,consent,company}=body;
 if(typeof email!=='string'||email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email.trim())||email.trim().split('@').length!==2||/[\r\n\x00]/.test(email))return null;
 if(!['free','pro','unsure'].includes(plan)||!['monthly','annual','none'].includes(interval)||!['home','pricing','waitlist'].includes(source)||consent!==true||(company!==undefined&&company!==''))return null;
 if(plan==='pro'&&interval==='none')return null;
 return {email:email.trim().toLowerCase(),plan,interval:plan==='pro'?interval:'none',source};
}
export async function handleWaitlist(request){
 if(process.env.WAITLIST_ENABLED!=='true'||!process.env.CONTACT_EMAIL)return reply(503,'UNAVAILABLE');
 const origin=process.env.SITE_URL;let url;try{url=new URL(origin);}catch{return reply(503,'UNAVAILABLE');}
 const local=process.env.ALLOW_INSECURE_LOCALHOST==='1'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname);
 if(!local&&(url.protocol!=='https:'||request.headers.get('x-forwarded-proto')!=='https'))return reply(503,'HTTPS_REQUIRED');
 if(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')return reply(403,'ORIGIN_REJECTED');
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return reply(415,'JSON_REQUIRED');
 if(Number(request.headers.get('content-length'))>8192)return reply(413,'TOO_LARGE');
 let db;try{
  const now=Date.now();const key=digest(`${request.headers.get('x-real-ip')||'local'}:${Math.floor(now/WINDOW_MS)}`,process.env.RATE_LIMIT_SECRET);
  db=connect();if(!rateLimit(db,key,now))return reply(429,'RATE_LIMITED');
  let raw='';const reader=request.body?.getReader();if(!reader)return reply(400,'INVALID_INPUT');
  const decoder=new TextDecoder();let size=0;while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>8192){await reader.cancel();return reply(413,'TOO_LARGE');}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();
  let body;try{body=JSON.parse(raw);}catch{return reply(400,'INVALID_INPUT');}
  const valid=validate(body);if(!valid)return reply(400,'INVALID_INPUT');
  insert(db,valid,now);return reply(200);
 }catch{return reply(503,'UNAVAILABLE');}finally{db?.close();}
}
