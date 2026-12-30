// Isolated private engineering pilot. No Firebase sender or business-site access.
const ORIGIN='https://ve-push-pilot-2152.web.app';
const HOST='ve-fcm-enrollment-pilot.navodaya2152.workers.dev';
const PATH='/api/fcm-enrollment';
const CONSENT='shop-offers-v1', TTL=2592000000, WINDOW=60000;
const MAX_BODY=6144, MAX_GLOBAL=30, MAX_IP=8, MAX_ROWS=50;
const hex64=/^[0-9a-f]{64}$/;
const tokenPattern=/^[-A-Za-z0-9_:]{40,4096}$/;
const enc=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const fromHex=s=>Uint8Array.from(s.match(/../g),b=>parseInt(b,16));
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Vary':'Origin'};
const response=(status,data,allow=false)=>new Response(data===null?null:JSON.stringify(data),{status,headers:{...headers,...(allow?cors:{})}});
const fail=(status,code,allow=true)=>response(status,{ok:false,code},allow);
const stateOf=(r,now)=>!r?'not_registered':r.state==='revoked'?'revoked':r.expires_at_ms<=now?'expired':'pending_verification';
const ok=(state,canRegister)=>response(200,{ok:true,state,eligible:false,canRegister},true);
const changes=r=>r?.meta?.changes;
function model(p){
 if(!p||typeof p.capability!=='string'||!hex64.test(p.capability))throw Error('BAD_REQUEST');
 if(exact(p,['action','capability'])&&['status','revoke'].includes(p.action))return p;
 if(exact(p,['action','capability','token','consent'])&&p.action==='register'&&p.consent===CONSENT&&typeof p.token==='string'&&tokenPattern.test(p.token))return p;
 throw Error('BAD_REQUEST');
}
async function read(req){
 if(req.headers.has('content-encoding')||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('TYPE');
 const declared=req.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_BODY))throw Error('BAD_REQUEST');
 const reader=req.body?.getReader();if(!reader)throw Error('BAD_REQUEST');
 let total=0,raw='';const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY){await reader.cancel();throw Error('BAD_REQUEST');}raw+=decoder.decode(value,{stream:true});}
 return model(JSON.parse(raw+decoder.decode()));}finally{reader.releaseLock();}
}
async function hmacKey(raw){return crypto.subtle.importKey('raw',raw,{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
const sign=(key,text)=>crypto.subtle.sign('HMAC',key,enc.encode(text));
async function derive(master,label){return sign(master,'ve-cf-enrollment-pilot-v1:'+label);}
async function keys(secret){
 if(typeof secret!=='string'||!hex64.test(secret))throw Error('CONFIG');
 const root=await hmacKey(fromHex(secret));
 return {
  device:await hmacKey(await derive(root,'device-index')),
  token:await hmacKey(await derive(root,'token-index')),
  ip:await hmacKey(await derive(root,'rate-limit-index')),
  encryption:await crypto.subtle.importKey('raw',await derive(root,'token-encryption'),'AES-GCM',false,['encrypt'])
 };
}
async function authorized(header,secret){
 if(typeof secret!=='string'||!hex64.test(secret))return false;
 if(typeof header!=='string'||!/^Bearer [0-9a-f]{64}$/.test(header))return false;
 // Fixed-size HMAC verification rather than a direct comparison of secret strings.
 const expected=await hmacKey(fromHex(secret)),presented=await hmacKey(fromHex(header.slice(7)));
 const check=await sign(presented,'ve-cf-pilot-access-v1');
 return crypto.subtle.verify('HMAC',expected,check,enc.encode('ve-cf-pilot-access-v1'));
}
const CAPACITY="(SELECT COUNT(*) FROM pilot_enrollments)<"+MAX_ROWS;
const rowFor=(db,id)=>db.prepare('SELECT state,revision,expires_at_ms,token_fingerprint FROM pilot_enrollments WHERE device_key=?').bind(id).first();
async function claimRate(db,k,ip,now){
 // Only called after owner gate. IP is supplied by Cloudflare, never an application header.
 if(typeof ip!=='string'||ip.length>64||!/^[-.0-9a-fA-F:]+$/.test(ip))throw Error('CONFIG');
 const bucket=Math.floor(now/WINDOW),id=hex(await sign(k.ip,ip));
 const claim=(scope,limit)=>db.prepare('INSERT INTO pilot_rate_windows (scope,bucket,hits) VALUES (?, ?, 1) ON CONFLICT(scope,bucket) DO UPDATE SET hits=hits+1 WHERE hits < ?').bind(scope,bucket,limit);
 // Claim the global limit first; exhausted global windows never create new IP rows.
 // Each write is atomic; a failed IP claim conservatively consumes a global slot.
 const g=await claim('global',MAX_GLOBAL).run();
 if(g.success!==true||![0,1].includes(changes(g)))throw Error('STORE');
 if(changes(g)===0)return false;
 const q=await claim('ip/'+id,MAX_IP).run();
 if(q.success!==true||![0,1].includes(changes(q)))throw Error('STORE');
 return changes(q)===1;
}
async function seal(k,id,token){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('ve-cf-enrollment-pilot-v1:'+id),tagLength:128},k.encryption,enc.encode(token));
 return {iv:iv.buffer,ciphertext};
}
async function operation(db,k,p,now,canRegister){
 const id=hex(await sign(k.device,p.capability));
 for(let i=0;i<4;i++){
  const old=await rowFor(db,id),state=stateOf(old,now);
  if(p.action==='status')return ok(state,canRegister);
  if(p.action==='register'&&!canRegister)return fail(403,'ENROLLMENT_PAUSED');
  if(old?.state==='revoked')return ok('revoked',canRegister);
  if(p.action==='revoke'){
   let result;
   if(old){
    result=await db.prepare("UPDATE pilot_enrollments SET state='revoked',revision=revision+1,consent_version=NULL,consented_at_ms=NULL,token_fingerprint=NULL,token_iv=NULL,token_ciphertext=NULL,updated_at_ms=?,expires_at_ms=? WHERE device_key=? AND revision=? AND state='pending_verification'").bind(now,now+TTL,id,old.revision).run();
   }else{
    result=await db.prepare("INSERT INTO pilot_enrollments(device_key,state,updated_at_ms,expires_at_ms) SELECT ?,'revoked',?,? WHERE "+CAPACITY+" ON CONFLICT DO NOTHING").bind(id,now,now+TTL).run();
   }
   if(result.success!==true)throw Error('STORE');
   if(changes(result)===1)return ok('revoked',canRegister);
   continue;
  }
  // Reload/idempotent repeats never silently extend consent or revive expiry.
  if(state==='expired')return fail(409,'RECONSENT_REQUIRED');
  const fingerprint=hex(await sign(k.token,p.token));
  if(old){return old.token_fingerprint===fingerprint?ok('pending_verification',canRegister):fail(409,'RECONSENT_REQUIRED');}
  const sealed=await seal(k,id,p.token);
  const result=await db.prepare("INSERT INTO pilot_enrollments(device_key,state,consent_version,consented_at_ms,token_fingerprint,token_iv,token_ciphertext,updated_at_ms,expires_at_ms) SELECT ?,'pending_verification',?,?,?,?,?,?,? WHERE "+CAPACITY+" ON CONFLICT DO NOTHING").bind(id,CONSENT,now,fingerprint,sealed.iv,sealed.ciphertext,now,now+TTL).run();
  if(result.success!==true)throw Error('STORE');
  if(changes(result)===1)return ok('pending_verification',canRegister);
  if(await rowFor(db,id))continue;
  // Duplicate and capacity deliberately indistinguishable; no cross-device lookup.
  return fail(409,'REGISTRATION_UNAVAILABLE');
 }
 return fail(503,'STORE');
}
export function createWorker({clock=Date.now}={}){
 return {
 async fetch(req,env){
  // Fail closed before any key, database, or enrollment request is processed.
  if(env?.FCM_ENROLLMENT_PILOT_ENABLED!=='true')return fail(403,'ENROLLMENT_DISABLED',false);
  const u=new URL(req.url);
  if(u.protocol!=='https:'||u.host!==HOST||u.pathname!==PATH||u.search||req.headers.get('origin')!==ORIGIN)return fail(403,'ORIGIN',false);
  if(req.method==='OPTIONS')return response(204,null,true);
  if(req.method!=='POST')return fail(405,'METHOD');
  if(!hex64.test(env.FCM_ENROLLMENT_STORAGE_KEY||'')||!hex64.test(env.FCM_ENROLLMENT_PILOT_ACCESS_KEY||'')||env.FCM_ENROLLMENT_STORAGE_KEY===env.FCM_ENROLLMENT_PILOT_ACCESS_KEY||!env.ENROLLMENT_DB)return fail(503,'CONFIG');
  if(!await authorized(req.headers.get('authorization'),env.FCM_ENROLLMENT_PILOT_ACCESS_KEY))return fail(403,'PILOT_ACCESS');
  let p;
  try{p=await read(req);}catch(e){return fail(e.message==='TYPE'?415:400,e.message==='TYPE'?'TYPE':'BAD_REQUEST');}
  try{
   const k=await keys(env.FCM_ENROLLMENT_STORAGE_KEY),now=clock();
   if(!Number.isSafeInteger(now)||now<=0)throw Error('CONFIG');
   if(!await claimRate(env.ENROLLMENT_DB,k,req.headers.get('cf-connecting-ip'),now))return fail(429,'RATE_LIMIT');
   return await operation(env.ENROLLMENT_DB,k,p,now,env.FCM_ENROLLMENT_ACCEPT_NEW==='true');
  }catch{return fail(503,'STORE');} // Never disclose provider, SQL, token or secret details.
 },
 async scheduled(_controller,env){
  // No public cleanup route. Must be explicitly enabled, with registrations paused.
  // Convert expired pending rows to token-free tombstones; never delete tombstones
  // while the same pilot access key may be used again.
  if(env?.FCM_ENROLLMENT_MAINTENANCE_ENABLED!=='true'||env.FCM_ENROLLMENT_ACCEPT_NEW==='true'||!env.ENROLLMENT_DB)return;
  const now=clock();if(!Number.isSafeInteger(now)||now<=0)throw Error('MAINTENANCE');
  await env.ENROLLMENT_DB.batch([
   env.ENROLLMENT_DB.prepare("UPDATE pilot_enrollments SET state='revoked',revision=revision+1,consent_version=NULL,consented_at_ms=NULL,token_fingerprint=NULL,token_iv=NULL,token_ciphertext=NULL,updated_at_ms=?,expires_at_ms=? WHERE state='pending_verification' AND expires_at_ms<=? AND device_key IN (SELECT device_key FROM pilot_enrollments WHERE state='pending_verification' AND expires_at_ms<=? LIMIT 50)").bind(now,now+TTL,now,now),
   env.ENROLLMENT_DB.prepare("DELETE FROM pilot_rate_windows WHERE (scope,bucket) IN (SELECT scope,bucket FROM pilot_rate_windows WHERE bucket<? LIMIT 500)").bind(Math.floor(now/WINDOW)-1440)
  ]);
 }
 };
}
export default createWorker();
