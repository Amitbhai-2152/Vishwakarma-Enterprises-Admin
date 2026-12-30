// Phase 35I customer proof review. Fixed single-recipient proof only; no campaign, list or admin route.
// Default export cannot be enabled by environment settings. Test injection only; release review required.
const ORIGIN='https://vishwakarma-enterprises.navodaya2152.workers.dev';
const HOST='ve-fcm-customer-enrollment.navodaya2152.workers.dev',PATH='/api/customer-enrollment';
const CAPTCHA_URL='https://challenges.cloudflare.com/turnstile/v0/siteverify',CAPTCHA_ACTION='ve_fcm_enroll';
const CONSENT='shop-offers-fcm-v1',WINDOW=60000,RESERVE=600000,PENDING=86400000,TOMBSTONE=2592000000;
const CHALLENGE_TTL=120000,VERIFIED_TTL=2592000000,VERIFY_DAY_CAP=20,VERIFY_CLAIM_CAP=1000;
const PROJECT='ve-push-pilot-2152',SENDER='customer-fid-verifier@'+PROJECT+'.iam.gserviceaccount.com';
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
 if(exact(p,['action','capability'])&&['status','revoke','challenge'].includes(p.action))return p;
 if(exact(p,['action','capability','nonce'])&&p.action==='verify'&&typeof p.nonce==='string'&&hex64.test(p.nonce))return p;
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
 return {device:await hkey(await derive('device')),fid:await hkey(await derive('fid')),captcha:await hkey(await derive('captcha')),ip:await hkey(await derive('rate')),encryption:await crypto.subtle.importKey('raw',await derive('encryption'),'AES-GCM',false,['encrypt','decrypt'])};
}
const configPresent=env=>!!env?.CUSTOMER_ENROLLMENT_DB&&typeof env.FCM_CUSTOMER_STORAGE_KEY==='string'&&hex64.test(env.FCM_CUSTOMER_STORAGE_KEY)&&typeof env.FCM_CUSTOMER_TURNSTILE_SECRET==='string'&&env.FCM_CUSTOMER_TURNSTILE_SECRET.length>=16&&env.FCM_CUSTOMER_TURNSTILE_SECRET.length<=2048&&env.FCM_CUSTOMER_TURNSTILE_SECRET!==env.FCM_CUSTOMER_STORAGE_KEY;
const ipOk=s=>typeof s==='string'&&s.length>=3&&s.length<=64&&/^[0-9a-fA-F:.]+$/.test(s);
const changed=r=>{if(r?.success!==true||![0,1].includes(r.meta?.changes))throw Error('STORE');return r.meta.changes===1;};
const row=(db,id)=>db.prepare('SELECT state,revision,expires_at_ms,fid_fingerprint,challenge_hash,challenge_expires_at_ms FROM customer_devices WHERE device_key=?').bind(id).first();
const stateOf=(r,now)=>!r?'not_registered':r.state==='revoked'?'revoked':r.expires_at_ms<=now?'expired':r.state;
const reply=(state,accept)=>response(200,{ok:true,state,eligible:false,canBegin:accept&&state==='not_registered',canRegister:accept&&state==='reserved'});
async function rate(db,k,ip,now,withdrawal=false){
 if(!ipOk(ip))throw Error('CONFIG');
 const bucket=Math.floor(now/WINDOW),id=hex(await sign(k.ip,ip)),prefix=withdrawal?'withdraw/':'',capacity=withdrawal?RATE_CAP:RATE_CAP-1000;
 const claim=(scope,limit)=>db.prepare('INSERT INTO customer_rate_windows(scope,bucket,hits) SELECT ?,?,1 WHERE (SELECT COUNT(*) FROM customer_rate_windows)<? ON CONFLICT(scope,bucket) DO UPDATE SET hits=hits+1 WHERE hits<?').bind(scope,bucket,capacity,limit);
 // Global first: exhausted requests cannot manufacture unbounded IP rows. No raw IP retained.
 if(!changed(await claim(prefix+'global',withdrawal?120:GLOBAL_LIMIT).run()))return false;
 return changed(await claim(prefix+'ip/'+id,withdrawal?20:IP_LIMIT).run());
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
 if(p.action==='challenge')return env.FCM_CUSTOMER_VERIFICATION_ENABLED==='true'?challenge(db,k,id,env,clock,fetcher,accept):fail(403,'VERIFICATION_PAUSED');
 if(p.action==='verify')return env.FCM_CUSTOMER_VERIFICATION_ENABLED==='true'?acknowledge(db,id,p.nonce,clock(),accept):fail(403,'VERIFICATION_PAUSED');
 if(p.action==='begin')return accept?begin(db,k,p,id,now,env,clock,fetcher):fail(403,'ENROLLMENT_PAUSED');
 for(let i=0;i<3;i++){
  const old=await row(db,id),state=stateOf(old,now);
  if(p.action==='status')return reply(state,accept);
  if(p.action==='revoke'){
   // Public unknown capabilities must not allocate rows. A reservation has no FID;
   // client must never register after local off, and retry unknown begin/revoke races.
   if(!old||state==='revoked')return reply(state,accept);
   const at=clock();if(!Number.isSafeInteger(at)||at<now||at-now>10000)return fail(503,'STORE');
   const r=await db.prepare("UPDATE customer_devices SET state='revoked',revision=revision+1,consent_version=NULL,consented_at_ms=NULL,fid_fingerprint=NULL,fid_iv=NULL,fid_ciphertext=NULL,challenge_hash=NULL,challenge_requested_at_ms=NULL,challenge_expires_at_ms=NULL,verified_at_ms=NULL,updated_at_ms=?,expires_at_ms=? WHERE device_key=? AND revision=? AND state IN ('reserved','pending_verification','verified')").bind(at,at+TOMBSTONE,id,old.revision).run();
   if(changed(r))return reply('revoked',accept);continue;
  }
  if(!accept)return fail(403,'ENROLLMENT_PAUSED');
  if(!old||state==='expired'||state==='revoked')return fail(409,'RECONSENT_REQUIRED');
  const finger=hex(await sign(k.fid,p.fid));
  if(state==='pending_verification'||state==='verified')return old.fid_fingerprint===finger?reply(state,accept):fail(409,'RECONSENT_REQUIRED');
  const {iv,ct}=await seal(k,id,p.fid);
  // The unique fingerprint means two capabilities cannot share an FID, without a cross-device lookup.
  const at=clock();if(!Number.isSafeInteger(at)||at<now||at-now>10000)return fail(503,'STORE');
  const r=await db.prepare("UPDATE OR IGNORE customer_devices SET state='pending_verification',revision=revision+1,consent_version=?,consented_at_ms=?,fid_fingerprint=?,fid_iv=?,fid_ciphertext=?,updated_at_ms=?,expires_at_ms=? WHERE device_key=? AND revision=? AND state='reserved' AND expires_at_ms>?").bind(CONSENT,at,finger,iv,ct,at,at+PENDING,id,old.revision,at).run();
  if(changed(r))return reply('pending_verification',accept);
  const latest=await row(db,id);if(latest?.revision===old.revision)return fail(409,'REGISTRATION_UNAVAILABLE');
 }
 return fail(503,'STORE');
}
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decodePem=pem=>{
 if(typeof pem!=='string'||pem.length>4096||!/^-----BEGIN PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PRIVATE KEY-----\r?\n?$/.test(pem))throw Error('SENDER_CONFIG');
 return Uint8Array.from(atob(pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'')),c=>c.charCodeAt(0));
};
async function senderConfig(env){
 const raw=env.FCM_CUSTOMER_VERIFIER_SERVICE_ACCOUNT_JSON;
 if(typeof raw!=='string'||raw.length>10000)throw Error('SENDER_CONFIG');
 const c=JSON.parse(raw);
 if(c?.type!=='service_account'||c.project_id!==PROJECT||c.client_email!==SENDER)throw Error('SENDER_CONFIG');
 const key=await crypto.subtle.importKey('pkcs8',decodePem(c.private_key),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 if(key.algorithm.modulusLength<2048)throw Error('SENDER_CONFIG');
 return {email:c.client_email,key};
}
async function bearer(c,fetcher,now){
 const iat=Math.floor(now/1000),jwt=b64url(enc.encode(JSON.stringify({alg:'RS256',typ:'JWT'})))+'.'+b64url(enc.encode(JSON.stringify({iss:c.email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud:'https://oauth2.googleapis.com/token',iat,exp:iat+300})));
 const assertion=jwt+'.'+b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',c.key,enc.encode(jwt)));
 const r=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw Error('OAUTH');
 const d=await r.json();
 if(typeof d.access_token!=='string'||!d.access_token||d.access_token.length>4096||/[\r\n]/.test(d.access_token)||d.token_type?.toLowerCase()!=='bearer')throw Error('OAUTH');
 return d.access_token;
}
async function fidFor(k,id,row){
 const bytes=v=>v instanceof ArrayBuffer?new Uint8Array(v):Uint8Array.from(v);
 const iv=bytes(row.fid_iv),ct=bytes(row.fid_ciphertext);
 if(iv.length!==12||ct.length<17||ct.length>1040)throw Error('STORE');
 const fid=new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode('ve-customer-fcm-v1:'+id),tagLength:128},k.encryption,ct));
 if(!validFid(fid))throw Error('STORE');
 return fid;
}

const SHA=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const randHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
async function acknowledge(db,id,nonce,at,accept){
 if(!Number.isSafeInteger(at)||at<=0)throw Error('STORE');
 const r=await db.prepare("UPDATE customer_devices SET state='verified',revision=revision+1,challenge_hash=NULL,challenge_expires_at_ms=NULL,verified_at_ms=?,updated_at_ms=?,expires_at_ms=? WHERE device_key=? AND state='pending_verification' AND challenge_hash=? AND challenge_expires_at_ms>? AND expires_at_ms>? AND updated_at_ms<=?").bind(at,at,at+VERIFIED_TTL,id,await SHA(nonce),at,at,at).run();
 return changed(r)?reply('verified',accept):fail(409,'PROOF_INVALID');
}
async function challenge(db,k,id,env,clock,fetcher,accept){
 const at=clock();if(!Number.isSafeInteger(at)||at<=0)throw Error('STORE');
 const initial=await db.prepare("SELECT revision,fid_iv,fid_ciphertext,fid_fingerprint,challenge_expires_at_ms FROM customer_devices WHERE device_key=? AND state='pending_verification' AND expires_at_ms>? AND updated_at_ms<=?").bind(id,at,at).first();
 if(!initial)return fail(409,'PROOF_UNAVAILABLE');
 if(initial.challenge_expires_at_ms!==null)return fail(409,'PROOF_ALREADY_REQUESTED');
 let creds,fid;try{creds=await senderConfig(env);fid=await fidFor(k,id,initial);}catch{return fail(503,'SENDER_UNAVAILABLE');}
 const issuedAt=clock();if(!Number.isSafeInteger(issuedAt)||issuedAt<at||issuedAt-at>10000)return fail(503,'PROOF_UNAVAILABLE');
 const day=Math.floor(issuedAt/86400000),attempt=randHex(16),nonce=randHex(32),hash=await SHA(nonce),end=issuedAt+CHALLENGE_TTL;
 // The ledger persists after revoke to stop reconsent from bypassing a same-day per-FID quota.
 const claim=db.prepare("INSERT INTO customer_verification_claims(fid_fingerprint,day_bucket,attempt_key,claimed_at_ms) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM customer_verification_claims)<? AND (SELECT COUNT(*) FROM customer_verification_claims WHERE day_bucket=?)<? AND EXISTS (SELECT 1 FROM customer_devices WHERE device_key=? AND revision=? AND state='pending_verification' AND challenge_hash IS NULL AND expires_at_ms>? AND updated_at_ms<=?) ON CONFLICT DO NOTHING").bind(initial.fid_fingerprint,day,attempt,issuedAt,VERIFY_CLAIM_CAP,day,VERIFY_DAY_CAP,id,initial.revision,issuedAt,issuedAt);
 const issue=db.prepare("UPDATE customer_devices SET challenge_hash=?,challenge_requested_at_ms=?,challenge_expires_at_ms=?,updated_at_ms=? WHERE device_key=? AND revision=? AND state='pending_verification' AND challenge_hash IS NULL AND expires_at_ms>? AND updated_at_ms<=? AND EXISTS (SELECT 1 FROM customer_verification_claims WHERE fid_fingerprint=? AND day_bucket=? AND attempt_key=?)").bind(hash,issuedAt,end,issuedAt,id,initial.revision,issuedAt,issuedAt,initial.fid_fingerprint,day,attempt);
 const result=await db.batch([claim,issue]);if(result.length!==2||!result.map(changed).every(Boolean))return fail(409,'PROOF_NOT_ISSUED');
 // No automatic retry, including ambiguous OAuth/FCM responses. Only a fixed nonce can be sent.
 let access;try{access=await bearer(creds,fetcher,issuedAt);}catch{return fail(503,'PROOF_OUTCOME_UNKNOWN');}
 const fresh=clock();if(!Number.isSafeInteger(fresh)||fresh<issuedAt||fresh>=end)return fail(409,'PROOF_UNAVAILABLE');
 const live=await db.prepare("SELECT 1 AS allowed FROM customer_devices WHERE device_key=? AND revision=? AND state='pending_verification' AND challenge_hash=? AND challenge_expires_at_ms>? AND expires_at_ms>?").bind(id,initial.revision,hash,fresh,fresh).first();
 if(!live)return fail(409,'PROOF_UNAVAILABLE');
 try{
  const r=await fetcher('https://fcm.googleapis.com/v1/projects/'+PROJECT+'/messages:send',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({message:{fid,data:{ve_customer_fid_verify:nonce},webpush:{headers:{TTL:'120'}}}}),signal:AbortSignal.timeout(7000)});
  if(!r.ok)return fail(502,'PROOF_OUTCOME_UNKNOWN');
  const d=await r.json();if(typeof d.name!=='string'||!d.name.startsWith('projects/'+PROJECT+'/messages/')||d.name.length>300)return fail(502,'PROOF_OUTCOME_UNKNOWN');
  return reply('pending_verification',accept);
 }catch{return fail(502,'PROOF_OUTCOME_UNKNOWN');}
}

// Owner acceptance binds every operation to one high-entropy capability before any
// database access or external call. Its digest is configured only in the Worker.
const ownerHashValid=env=>typeof env?.FCM_CUSTOMER_OWNER_CAPABILITY_SHA256==='string'&&hex64.test(env.FCM_CUSTOMER_OWNER_CAPABILITY_SHA256)&&env.FCM_CUSTOMER_OWNER_CAPABILITY_SHA256!==env.FCM_CUSTOMER_STORAGE_KEY;
async function ownerCapabilityAllowed(capability,env){
 if(!ownerHashValid(env))return false;
 const actual=fromHex(await SHA(capability)),expected=fromHex(env.FCM_CUSTOMER_OWNER_CAPABILITY_SHA256);
 let difference=0;for(let i=0;i<32;i++)difference|=actual[i]^expected[i];return difference===0;
}
export function createWorker({releaseApproved=false,ownerAcceptance=false,clock=Date.now,fetcher=fetch}={}){
 return {
 async fetch(req,env){
  if(releaseApproved!==true||env?.FCM_CUSTOMER_API_ENABLED!=='true')return fail(403,'CUSTOMER_ENROLLMENT_DISABLED',false);
  const u=new URL(req.url);
  if(u.protocol!=='https:'||u.host!==HOST||u.pathname!==PATH||u.search||req.headers.get('origin')!==ORIGIN)return fail(403,'ORIGIN',false);
  if(req.method==='OPTIONS')return configPresent(env)&&(!ownerAcceptance||ownerHashValid(env))?response(204,null):fail(503,'UNAVAILABLE');
  if(req.method!=='POST')return fail(405,'METHOD');
  let p;try{p=await read(req);}catch(e){return fail(e.message==='TYPE'?415:400,e.message==='TYPE'?'TYPE':'BAD_REQUEST');}
  if(ownerAcceptance&&!await ownerCapabilityAllowed(p.capability,env))return fail(403,'OWNER_ACCEPTANCE_ONLY');
  // In the owner build the public enrollment switch must remain explicitly false.
  // Pausing the owner test stops new enrollment but still permits status/withdrawal.
  const accept=ownerAcceptance?(env.FCM_CUSTOMER_OWNER_TEST_ENABLED==='true'&&env.FCM_CUSTOMER_ACCEPT_NEW==='false'):env.FCM_CUSTOMER_ACCEPT_NEW==='true';
  if(['begin','register'].includes(p.action)&&!accept)return fail(403,'ENROLLMENT_PAUSED');
  try{
   const db=env.CUSTOMER_ENROLLMENT_DB,k=await keys(env.FCM_CUSTOMER_STORAGE_KEY),now=clock();
   if(!db||!Number.isSafeInteger(now)||now<=0)throw Error('CONFIG');
   // No data collection until all live prerequisites, including dedicated CAPTCHA secret, exist.
   if(typeof env.FCM_CUSTOMER_TURNSTILE_SECRET!=='string'||env.FCM_CUSTOMER_TURNSTILE_SECRET.length<16||env.FCM_CUSTOMER_TURNSTILE_SECRET.length>2048||env.FCM_CUSTOMER_TURNSTILE_SECRET===env.FCM_CUSTOMER_STORAGE_KEY)throw Error('CONFIG');
   if(!await rate(db,k,req.headers.get('cf-connecting-ip'),now,p.action==='revoke'))return fail(429,'RATE_LIMIT');
   return await operation(db,k,p,now,accept,env,clock,fetcher);
  }catch{return fail(503,'UNAVAILABLE');} // Provider, DB, capabilities and identifiers never reflected/logged.
 },
 async scheduled(_event,env){
  if(ownerAcceptance||releaseApproved!==true||env?.FCM_CUSTOMER_MAINTENANCE_ENABLED!=='true'||env.FCM_CUSTOMER_ACCEPT_NEW==='true'||!env.CUSTOMER_ENROLLMENT_DB)return;
  const db=env.CUSTOMER_ENROLLMENT_DB,now=clock();if(!Number.isSafeInteger(now)||now<=0)throw Error('MAINTENANCE');
  await db.batch([
    db.prepare("UPDATE customer_devices SET state='revoked',revision=revision+1,consent_version=NULL,consented_at_ms=NULL,fid_fingerprint=NULL,fid_iv=NULL,fid_ciphertext=NULL,challenge_hash=NULL,challenge_requested_at_ms=NULL,challenge_expires_at_ms=NULL,verified_at_ms=NULL,updated_at_ms=?,expires_at_ms=? WHERE state IN ('reserved','pending_verification','verified') AND expires_at_ms<=? AND device_key IN (SELECT device_key FROM customer_devices WHERE state IN ('reserved','pending_verification','verified') AND expires_at_ms<=? LIMIT 50)").bind(now,now+TOMBSTONE,now,now),
    db.prepare("DELETE FROM customer_devices WHERE device_key IN (SELECT device_key FROM customer_devices WHERE state='revoked' AND expires_at_ms<=? LIMIT 50)").bind(now),
    db.prepare("DELETE FROM customer_verification_claims WHERE (fid_fingerprint,day_bucket) IN (SELECT fid_fingerprint,day_bucket FROM customer_verification_claims WHERE day_bucket<? LIMIT 100)").bind(Math.floor(now/86400000)-1),
    db.prepare("DELETE FROM customer_captcha_claims WHERE captcha_key IN (SELECT captcha_key FROM customer_captcha_claims WHERE claimed_at_ms<? LIMIT 100)").bind(now-86400000),
    db.prepare("DELETE FROM customer_rate_windows WHERE (scope,bucket) IN (SELECT scope,bucket FROM customer_rate_windows WHERE bucket<? LIMIT 500)").bind(Math.floor(now/WINDOW)-1440)
  ]);
 }
 };
}
// Standalone deployment artifact for owner acceptance only; no scheduled maintenance.
export default {fetch:createWorker({releaseApproved:true,ownerAcceptance:true}).fetch};
