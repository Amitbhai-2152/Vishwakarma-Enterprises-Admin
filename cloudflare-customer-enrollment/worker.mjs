// Phase 35I isolated customer enrollment foundation. NO FCM send, verification dispatch, list or admin route.
// Default export cannot be enabled by environment settings. Test injection only; release review required.
const ORIGIN='https://vishwakarma-enterprises.navodaya2152.workers.dev';
const HOST='ve-fcm-customer-enrollment.navodaya2152.workers.dev',PATH='/api/customer-enrollment';
const CAPTCHA_URL='https://challenges.cloudflare.com/turnstile/v0/siteverify',CAPTCHA_ACTION='ve_fcm_enroll';
const CONSENT='shop-offers-fcm-v1',WINDOW=60000,RESERVE=600000,PENDING=86400000,TOMBSTONE=2592000000;
const DEVICE_CAP=500,CLAIM_CAP=1000,RATE_CAP=10000,GLOBAL_LIMIT=24,IP_LIMIT=6,MAX_BODY=6144;
const hex64=/^[0-9a-f]{64}$/,enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const fromHex=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
const exact=(p,keys)=>p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k));
const baseHeaders={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'};
const response=(status,body,allow=true)=>new Response(body===null?null:JSON.stringify(body),{status,headers:{...baseHeaders,...(allow?cors:{})}});
const fail=(status,code,allow=true)=>response(status,{ok:false,code},allow);
const validFid=s=>typeof s==='string'&&s.length>0&&enc.encode(s).length<=1024&&!/[\u0000-\u001f\u007f\s]/u.test(s)&&!/[\ud800-\udfff]/u.test(s);
const validCaptcha=s=>typeof s==='string'&&s.length>0&&s.length<=2048&&!/[^\x21-\x7e]/.test(s);
function parse(p){
 if(!p||typeof p.capability!=='string'||!hex64.test(p.capability))throw Error('BAD_REQUEST');
 if(exact(p,['action','capability'])&&['status','revoke'].includes(p.action))return p;
 if(exact(p,['action','capability','consent','captcha'])&&p.action==='begin'&&p.consent===CONSENT&&validCaptcha(p.captcha))return p;
 if(exact(p,['action','capability','consent','identifierKind','fid'])&&p.action==='register'&&p.consent===CONSENT&&p.identifierKind==='fid'&&validFid(p.fid))return p;
 throw Error('BAD_REQUEST');
}
async function read(req){
 if(req.headers.has('content-encoding')||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('TYPE');
 const n=req.headers.get('content-length');if(n!==null&&(!/^\d+$/.test(n)||Number(n)>MAX_BODY))throw Error('BAD_REQUEST');
 const reader=req.body?.getReader();if(!reader)throw Error('BAD_REQUEST');
 const decoder=new TextDecoder('utf-8',{fatal:true});let total=0,raw='';
 try{while(true){let {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY){await reader.cancel();throw Error('BAD_REQUEST');}raw+=decoder.decode(value,{stream:true});}return parse(JSON.parse(raw+decoder.decode()));}finally{reader.releaseLock();}
}
const hkey=b=>crypto.subtle.importKey('raw',b,{name:'HMAC',hash:'SHA-256'},false,['sign']);
const sign=(k,s)=>crypto.subtle.sign('HMAC',k,enc.encode(s));
async function keys(secret){
 if(typeof secret!=='string'||!hex64.test(secret))throw Error('CONFIG');
 const root=await hkey(fromHex(secret)),derive=s=>sign(root,'ve-customer-fcm-v1:'+s);
 return {device:await hkey(await derive('device')),fid:await hkey(await derive('fid')),captcha:await hkey(await derive('captcha')),ip:await hkey(await derive('rate')),encryption:await crypto.subtle.importKey('raw',await derive('encryption'),'AES-GCM',false,['encrypt'])};
}
const ipOk=s=>typeof s==='string'&&s.length>=3&&s.length<=64&&/^[0-9a-fA-F:.]+$/.test(s);
const changed=r=>{if(r?.success!==true||![0,1].includes(r.meta?.changes))throw Error('STORE');return r.meta.changes===1;};
const row=(db,id)=>db.prepare('SELECT state,revision,expires_at_ms,fid_fingerprint FROM customer_devices WHERE device_key=?').bind(id).first();
const stateOf=(r,now)=>!r?'not_registered':r.state==='revoked'?'revoked':r.expires_at_ms<=now?'expired':r.state;
const reply=(state,accept)=>response(200,{ok:true,state,eligible:false,canBegin:accept&&state==='not_registered',canRegister:accept&&state==='reserved'});
async function rate(db,k,ip,now){
 if(!ipOk(ip))throw Error('CONFIG');
 const bucket=Math.floor(now/WINDOW),id=hex(await sign(k.ip,ip));
 const claim=(scope,limit)=>db.prepare('INSERT INTO customer_rate_windows(scope,bucket,hits) SELECT ?,?,1 WHERE (SELECT COUNT(*) FROM customer_rate_windows)<? ON CONFLICT(scope,bucket) DO UPDATE SET hits=hits+1 WHERE hits<?').bind(scope,bucket,RATE_CAP,limit);
 // Global first: exhausted requests cannot manufacture unbounded IP rows. No raw IP retained.
 if(!changed(await claim('global',GLOBAL_LIMIT).run()))return false;
 return changed(await claim('ip/'+id,IP_LIMIT).run());
}
async function captchaValid(token,secret,now,fetcher){
 if(typeof secret!=='string'||secret.length<16||secret.length>2048)throw Error('CONFIG');
 const r=await fetcher(CAPTCHA_URL,{method:'POST',redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({secret,response:token}),signal:AbortSignal.timeout(6000)});
 if(!r.ok)throw Error('CAPTCHA_UNAVAILABLE');
 const d=await r.json(),date=Date.parse(d?.challenge_ts);
 return d?.success===true&&d.hostname===new URL(ORIGIN).hostname&&d.action===CAPTCHA_ACTION&&Number.isFinite(date)&&date<=now+30000&&date>=now-300000;
}
async function seal(k,id,fid){
 const iv=crypto.getRandomValues(new Uint8Array(12)),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('ve-customer-fcm-v1:'+id),tagLength:128},k.encryption,enc.encode(fid));
 return {iv:iv.buffer,ct};
}
async function begin(db,k,p,id,now,env,clock,fetcher){
 const old=await row(db,id);if(old)return reply(stateOf(old,now),true);
 // Cheap capacity check before the external call; the transactional insert is the actual limit.
 const cap=await db.prepare('SELECT COUNT(*) AS n FROM customer_devices').first();
 if(!Number.isSafeInteger(cap?.n)||cap.n>=DEVICE_CAP)return fail(409,'REGISTRATION_UNAVAILABLE');
 if(!await captchaValid(p.captcha,env.FCM_CUSTOMER_TURNSTILE_SECRET,now,fetcher))return fail(403,'CHALLENGE_REQUIRED');
 const at=clock();if(!Number.isSafeInteger(at)||at<now||at-now>10000)return fail(503,'CHALLENGE_UNAVAILABLE');
 const captchaKey=hex(await sign(k.captcha,p.captcha)),attempt=hex(crypto.getRandomValues(new Uint8Array(16)));
 // Siteverify may accept near-concurrent duplicates. A unique durable claim plus conditional
 // reservation ensures one verified challenge can allocate at most one capability.
 const claim=db.prepare('INSERT INTO customer_captcha_claims(captcha_key,attempt_key,claimed_at_ms) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM customer_captcha_claims)<? AND (SELECT COUNT(*) FROM customer_devices)<? AND NOT EXISTS (SELECT 1 FROM customer_devices WHERE device_key=?) ON CONFLICT DO NOTHING').bind(captchaKey,attempt,at,CLAIM_CAP,DEVICE_CAP,id);
 const reserve=db.prepare("INSERT INTO customer_devices(device_key,state,created_at_ms,updated_at_ms,expires_at_ms) SELECT ?,'reserved',?,?,? WHERE EXISTS (SELECT 1 FROM customer_captcha_claims WHERE captcha_key=? AND attempt_key=?) AND (SELECT COUNT(*) FROM customer_devices)<? ON CONFLICT DO NOTHING").bind(id,at,at,at+RESERVE,captchaKey,attempt,DEVICE_CAP);
 const result=await db.batch([claim,reserve]);const ok=result.map(changed);
 if(ok.every(Boolean))return reply('reserved',true);
 const existing=await row(db,id);
 return existing?reply(stateOf(existing,at),true):fail(409,'REGISTRATION_UNAVAILABLE');
}
async function operation(db,k,p,now,accept,env,clock,fetcher){
 const id=hex(await sign(k.device,p.capability));
 if(p.action==='begin')return accept?begin(db,k,p,id,now,env,clock,fetcher):fail(403,'ENROLLMENT_PAUSED');
 for(let i=0;i<3;i++){
  const old=await row(db,id),state=stateOf(old,now);
  if(p.action==='status')return reply(state,accept);
  if(p.action==='revoke'){
   // Public unknown capabilities must not allocate rows. A reservation has no FID;
   // client must never register after local off, and retry unknown begin/revoke races.
   if(!old||state==='revoked')return reply(state,accept);
   const at=clock();if(!Number.isSafeInteger(at)||at<now||at-now>10000)return fail(503,'STORE');
   const r=await db.prepare("UPDATE customer_devices SET state='revoked',revision=revision+1,consent_version=NULL,consented_at_ms=NULL,fid_fingerprint=NULL,fid_iv=NULL,fid_ciphertext=NULL,updated_at_ms=?,expires_at_ms=? WHERE device_key=? AND revision=? AND state IN ('reserved','pending_verification')").bind(at,at+TOMBSTONE,id,old.revision).run();
   if(changed(r))return reply('revoked',accept);continue;
  }
  if(!accept)return fail(403,'ENROLLMENT_PAUSED');
  if(!old||state==='expired'||state==='revoked')return fail(409,'RECONSENT_REQUIRED');
  const finger=hex(await sign(k.fid,p.fid));
  if(state==='pending_verification')return old.fid_fingerprint===finger?reply(state,accept):fail(409,'RECONSENT_REQUIRED');
  const {iv,ct}=await seal(k,id,p.fid);
  // The unique fingerprint means two capabilities cannot share an FID, without a cross-device lookup.
  const at=clock();if(!Number.isSafeInteger(at)||at<now||at-now>10000)return fail(503,'STORE');
  const r=await db.prepare("UPDATE OR IGNORE customer_devices SET state='pending_verification',revision=revision+1,consent_version=?,consented_at_ms=?,fid_fingerprint=?,fid_iv=?,fid_ciphertext=?,updated_at_ms=?,expires_at_ms=? WHERE device_key=? AND revision=? AND state='reserved' AND expires_at_ms>?").bind(CONSENT,at,finger,iv,ct,at,at+PENDING,id,old.revision,at).run();
  if(changed(r))return reply('pending_verification',accept);
  const latest=await row(db,id);if(latest?.revision===old.revision)return fail(409,'REGISTRATION_UNAVAILABLE');
 }
 return fail(503,'STORE');
}
export function createWorker({releaseApproved=false,clock=Date.now,fetcher=fetch}={}){
 return {
 async fetch(req,env){
  if(releaseApproved!==true||env?.FCM_CUSTOMER_API_ENABLED!=='true')return fail(403,'CUSTOMER_ENROLLMENT_DISABLED',false);
  const u=new URL(req.url);
  if(u.protocol!=='https:'||u.host!==HOST||u.pathname!==PATH||u.search||req.headers.get('origin')!==ORIGIN)return fail(403,'ORIGIN',false);
  if(req.method==='OPTIONS')return response(204,null);
  if(req.method!=='POST')return fail(405,'METHOD');
  let p;try{p=await read(req);}catch(e){return fail(e.message==='TYPE'?415:400,e.message==='TYPE'?'TYPE':'BAD_REQUEST');}
  const accept=env.FCM_CUSTOMER_ACCEPT_NEW==='true';
  if(['begin','register'].includes(p.action)&&!accept)return fail(403,'ENROLLMENT_PAUSED');
  try{
   const db=env.CUSTOMER_ENROLLMENT_DB,k=await keys(env.FCM_CUSTOMER_STORAGE_KEY),now=clock();
   if(!db||!Number.isSafeInteger(now)||now<=0)throw Error('CONFIG');
   // No data collection until all live prerequisites, including dedicated CAPTCHA secret, exist.
   if(typeof env.FCM_CUSTOMER_TURNSTILE_SECRET!=='string'||env.FCM_CUSTOMER_TURNSTILE_SECRET.length<16||env.FCM_CUSTOMER_TURNSTILE_SECRET.length>2048||env.FCM_CUSTOMER_TURNSTILE_SECRET===env.FCM_CUSTOMER_STORAGE_KEY)throw Error('CONFIG');
   if(!await rate(db,k,req.headers.get('cf-connecting-ip'),now))return fail(429,'RATE_LIMIT');
   return await operation(db,k,p,now,accept,env,clock,fetcher);
  }catch{return fail(503,'UNAVAILABLE');} // Provider, DB, capabilities and identifiers never reflected/logged.
 },
 async scheduled(_event,env){
  if(releaseApproved!==true||env?.FCM_CUSTOMER_MAINTENANCE_ENABLED!=='true'||env.FCM_CUSTOMER_ACCEPT_NEW==='true'||!env.CUSTOMER_ENROLLMENT_DB)return;
  const db=env.CUSTOMER_ENROLLMENT_DB,now=clock();if(!Number.isSafeInteger(now)||now<=0)throw Error('MAINTENANCE');
  await db.batch([
    db.prepare("UPDATE customer_devices SET state='revoked',revision=revision+1,consent_version=NULL,consented_at_ms=NULL,fid_fingerprint=NULL,fid_iv=NULL,fid_ciphertext=NULL,updated_at_ms=?,expires_at_ms=? WHERE state IN ('reserved','pending_verification') AND expires_at_ms<=? AND device_key IN (SELECT device_key FROM customer_devices WHERE state IN ('reserved','pending_verification') AND expires_at_ms<=? LIMIT 50)").bind(now,now+TOMBSTONE,now,now),
    db.prepare("DELETE FROM customer_devices WHERE device_key IN (SELECT device_key FROM customer_devices WHERE state='revoked' AND expires_at_ms<=? LIMIT 50)").bind(now),
    db.prepare("DELETE FROM customer_captcha_claims WHERE captcha_key IN (SELECT captcha_key FROM customer_captcha_claims WHERE claimed_at_ms<? LIMIT 100)").bind(now-86400000),
    db.prepare("DELETE FROM customer_rate_windows WHERE (scope,bucket) IN (SELECT scope,bucket FROM customer_rate_windows WHERE bucket<? LIMIT 500)").bind(Math.floor(now/WINDOW)-1440)
  ]);
 }
 };
}
export default createWorker();
