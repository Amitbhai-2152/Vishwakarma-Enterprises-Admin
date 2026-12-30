// Isolated FID-only owner pilot, separate Worker/database; no customer or business-site sender.
const ORIGIN='https://ve-push-pilot-2152.web.app';
const HOST='ve-fcm-fid-pilot.navodaya2152.workers.dev';
const PATH='/api/fid-enrollment', ADMIN_PATH='/api/fid-admin';
const PROJECT='ve-push-pilot-2152';
const CONSENT='fid-owner-test-v1', TTL=2592000000, WINDOW=60000;
const MAX_BODY=6144, MAX_GLOBAL=30, MAX_IP=8, MAX_ROWS=5;
const hex64=/^[0-9a-f]{64}$/;
const validFid=s=>typeof s==='string'&&s.length>0&&new TextEncoder().encode(s).length<=1024&&!/[\s\u0000-\u001f\u007f]/u.test(s);
const enc=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const fromHex=s=>Uint8Array.from(s.match(/../g),b=>parseInt(b,16));
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Vary':'Origin'};
const response=(status,data,allow=false)=>new Response(data===null?null:JSON.stringify(data),{status,headers:{...headers,...(allow?cors:{})}});
const fail=(status,code,allow=true)=>response(status,{ok:false,code},allow);
const stateOf=(r,now)=>!r?'not_registered':r.state==='revoked'?'revoked':r.expires_at_ms<=now?'expired':'pending_verification';
const ok=(state,canRegister,id)=>response(200,{ok:true,state,eligible:false,canRegister,...(id?{deviceRef:id.slice(0,12)}:{})},true);
const changes=r=>r?.meta?.changes;
function model(p){
 if(!p||typeof p.capability!=='string'||!hex64.test(p.capability))throw Error('BAD_REQUEST');
 if(exact(p,['action','capability'])&&['status','revoke'].includes(p.action))return p;
 if(exact(p,['action','capability','nonce'])&&p.action==='verify'&&typeof p.nonce==='string'&&hex64.test(p.nonce))return p;
 if(exact(p,['action','capability','identifierKind','fid','consent'])&&p.action==='register'&&p.consent===CONSENT&&p.identifierKind==='fid'&&validFid(p.fid))return p;
 throw Error('BAD_REQUEST');
}
async function read(req,parse=model){
 if(req.headers.has('content-encoding')||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('TYPE');
 const declared=req.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_BODY))throw Error('BAD_REQUEST');
 const reader=req.body?.getReader();if(!reader)throw Error('BAD_REQUEST');
 let total=0,raw='';const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY){await reader.cancel();throw Error('BAD_REQUEST');}raw+=decoder.decode(value,{stream:true});}
 return parse(JSON.parse(raw+decoder.decode()));}finally{reader.releaseLock();}
}
async function hmacKey(raw){return crypto.subtle.importKey('raw',raw,{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
const sign=(key,text)=>crypto.subtle.sign('HMAC',key,enc.encode(text));
async function derive(master,label){return sign(master,'ve-cf-fid-owner-pilot-v1:'+label);}
async function keys(secret){
 if(typeof secret!=='string'||!hex64.test(secret))throw Error('CONFIG');
 const root=await hmacKey(fromHex(secret));
 return {
  device:await hmacKey(await derive(root,'device-index')),
  fid:await hmacKey(await derive(root,'fid-index')),
  ip:await hmacKey(await derive(root,'rate-limit-index')),
  encryption:await crypto.subtle.importKey('raw',await derive(root,'fid-encryption'),'AES-GCM',false,['encrypt','decrypt'])
 };
}
async function authorized(header,secret){
 if(typeof secret!=='string'||!hex64.test(secret))return false;
 if(typeof header!=='string'||!/^Bearer [0-9a-f]{64}$/.test(header))return false;
 // Fixed-size HMAC verification rather than a direct comparison of secret strings.
 const expected=await hmacKey(fromHex(secret)),presented=await hmacKey(fromHex(header.slice(7)));
 const check=await sign(presented,'ve-cf-fid-pilot-access-v1');
 return crypto.subtle.verify('HMAC',expected,check,enc.encode('ve-cf-fid-pilot-access-v1'));
}
const CAPACITY="(SELECT COUNT(*) FROM fid_owner_enrollments)<"+MAX_ROWS;
const rowFor=(db,id)=>db.prepare('SELECT state,revision,expires_at_ms,fid_fingerprint FROM fid_owner_enrollments WHERE device_key=?').bind(id).first();
async function claimRate(db,k,ip,now){
 // Only called after owner gate. IP is supplied by Cloudflare, never an application header.
 if(typeof ip!=='string'||ip.length>64||!/^[-.0-9a-fA-F:]+$/.test(ip))throw Error('CONFIG');
 const bucket=Math.floor(now/WINDOW),id=hex(await sign(k.ip,ip));
 const claim=(scope,limit)=>db.prepare('INSERT INTO fid_owner_rate_windows (scope,bucket,hits) VALUES (?, ?, 1) ON CONFLICT(scope,bucket) DO UPDATE SET hits=hits+1 WHERE hits < ?').bind(scope,bucket,limit);
 // Claim the global limit first; exhausted global windows never create new IP rows.
 // Each write is atomic; a failed IP claim conservatively consumes a global slot.
 const g=await claim('global',MAX_GLOBAL).run();
 if(g.success!==true||![0,1].includes(changes(g)))throw Error('STORE');
 if(changes(g)===0)return false;
 const q=await claim('ip/'+id,MAX_IP).run();
 if(q.success!==true||![0,1].includes(changes(q)))throw Error('STORE');
 return changes(q)===1;
}
async function seal(k,id,fid){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('ve-cf-fid-owner-pilot-v1:'+id),tagLength:128},k.encryption,enc.encode(fid));
 return {iv:iv.buffer,ciphertext};
}
async function operation(db,k,p,now,canRegister,verifyEnabled=false){
 const id=hex(await sign(k.device,p.capability));
 const reply=state=>ok(state,canRegister,id);
 if(p.action==='verify')return verifyEnabled&&!canRegister?await acknowledge(db,id,p.nonce,now,canRegister):fail(403,'VERIFICATION_PAUSED');
 for(let i=0;i<4;i++){
  const old=await rowFor(db,id),state=stateOf(old,now);
  if(p.action==='status')return reply(state==='pending_verification'&&verifyEnabled&&await isVerified(db,id,old.revision)?'verified_pilot':state);
  if(p.action==='register'&&!canRegister)return fail(403,'ENROLLMENT_PAUSED');
  if(old?.state==='revoked')return reply('revoked');
  if(p.action==='revoke'){
   let result;
   if(old){
    result=await db.prepare("UPDATE fid_owner_enrollments SET state='revoked',revision=revision+1,consent_version=NULL,consented_at_ms=NULL,fid_fingerprint=NULL,fid_iv=NULL,fid_ciphertext=NULL,updated_at_ms=?,expires_at_ms=? WHERE device_key=? AND revision=? AND state='pending_verification'").bind(now,now+TTL,id,old.revision).run();
   }else{
    result=await db.prepare("INSERT INTO fid_owner_enrollments(device_key,state,updated_at_ms,expires_at_ms) SELECT ?,'revoked',?,? WHERE "+CAPACITY+" ON CONFLICT DO NOTHING").bind(id,now,now+TTL).run();
   }
   if(result.success!==true)throw Error('STORE');
   if(changes(result)===1)return reply('revoked');
   continue;
  }
  // Reload/idempotent repeats never silently extend consent or revive expiry.
  if(state==='expired')return fail(409,'RECONSENT_REQUIRED');
  const fingerprint=hex(await sign(k.fid,p.fid));
  if(old){return old.fid_fingerprint===fingerprint?reply(verifyEnabled&&await isVerified(db,id,old.revision)?'verified_pilot':'pending_verification'):fail(409,'RECONSENT_REQUIRED');}
  const sealed=await seal(k,id,p.fid);
  const result=await db.prepare("INSERT INTO fid_owner_enrollments(device_key,state,consent_version,consented_at_ms,fid_fingerprint,fid_iv,fid_ciphertext,updated_at_ms,expires_at_ms) SELECT ?,'pending_verification',?,?,?,?,?,?,? WHERE "+CAPACITY+" AND NOT EXISTS (SELECT 1 FROM fid_owner_enrollments WHERE state='pending_verification') ON CONFLICT DO NOTHING").bind(id,CONSENT,now,fingerprint,sealed.iv,sealed.ciphertext,now,now+TTL).run();
  if(result.success!==true)throw Error('STORE');
  if(changes(result)===1)return reply('pending_verification');
  if(await rowFor(db,id))continue;
  // Duplicate and capacity deliberately indistinguishable; no cross-device lookup.
  return fail(409,'REGISTRATION_UNAVAILABLE');
 }
 return fail(503,'STORE');
}
export function createWorker({clock=Date.now,fetcher=fetch}={}){
 return {
 async fetch(req,env){
  const u=new URL(req.url);
  if(u.pathname===ADMIN_PATH)return adminRequest(req,env,clock,fetcher);
  // Fail closed before any key, database, or enrollment request is processed.
  if(env?.FCM_FID_PILOT_ENABLED!=='true')return fail(403,'ENROLLMENT_DISABLED',false);
  if(u.protocol!=='https:'||u.host!==HOST||u.pathname!==PATH||u.search||req.headers.get('origin')!==ORIGIN)return fail(403,'ORIGIN',false);
  if(req.method==='OPTIONS')return response(204,null,true);
  if(req.method!=='POST')return fail(405,'METHOD');
  if(!hex64.test(env.FCM_FID_PILOT_STORAGE_KEY||'')||!hex64.test(env.FCM_FID_PILOT_ACCESS_KEY||'')||env.FCM_FID_PILOT_STORAGE_KEY===env.FCM_FID_PILOT_ACCESS_KEY||!env.FID_PILOT_DB)return fail(503,'CONFIG');
  if(!await authorized(req.headers.get('authorization'),env.FCM_FID_PILOT_ACCESS_KEY))return fail(403,'PILOT_ACCESS');
  let p;
  try{p=await read(req);}catch(e){return fail(e.message==='TYPE'?415:400,e.message==='TYPE'?'TYPE':'BAD_REQUEST');}
  try{
   const k=await keys(env.FCM_FID_PILOT_STORAGE_KEY),now=clock();
   if(!Number.isSafeInteger(now)||now<=0)throw Error('CONFIG');
   if(!await claimRate(env.FID_PILOT_DB,k,req.headers.get('cf-connecting-ip'),now))return fail(429,'RATE_LIMIT');
   return await operation(env.FID_PILOT_DB,k,p,now,env.FCM_FID_PILOT_ACCEPT_NEW==='true',env.FCM_FID_PILOT_VERIFICATION_ENABLED==='true');
  }catch{return fail(503,'STORE');} // Never disclose provider, SQL, token or secret details.
 },
 async scheduled(_controller,env){
  // No public cleanup route. Must be explicitly enabled, with registrations paused.
  // Convert expired pending rows to identifier-free tombstones; never delete tombstones
  // while the same pilot access key may be used again.
  if(env?.FCM_FID_PILOT_MAINTENANCE_ENABLED!=='true'||env.FCM_FID_PILOT_ACCEPT_NEW==='true'||env.FCM_FID_PILOT_VERIFICATION_ENABLED==='true'||env.FCM_FID_PILOT_ADMIN_ENABLED==='true'||!env.FID_PILOT_DB)return;
  const now=clock();if(!Number.isSafeInteger(now)||now<=0)throw Error('MAINTENANCE');
  await env.FID_PILOT_DB.batch([
   env.FID_PILOT_DB.prepare("UPDATE fid_owner_enrollments SET state='revoked',revision=revision+1,consent_version=NULL,consented_at_ms=NULL,fid_fingerprint=NULL,fid_iv=NULL,fid_ciphertext=NULL,updated_at_ms=?,expires_at_ms=? WHERE state='pending_verification' AND expires_at_ms<=? AND device_key IN (SELECT device_key FROM fid_owner_enrollments WHERE state='pending_verification' AND expires_at_ms<=? LIMIT 50)").bind(now,now+TTL,now,now),
   env.FID_PILOT_DB.prepare("DELETE FROM fid_owner_rate_windows WHERE (scope,bucket) IN (SELECT scope,bucket FROM fid_owner_rate_windows WHERE bucket<? LIMIT 500)").bind(Math.floor(now/WINDOW)-1440)
  ]);
  const tables=await env.FID_PILOT_DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('fid_owner_verifications','fid_owner_verification_claims')").first();
  if(tables?.n===2)await env.FID_PILOT_DB.batch([
   env.FID_PILOT_DB.prepare("DELETE FROM fid_owner_verifications WHERE device_key IN (SELECT v.device_key FROM fid_owner_verifications v LEFT JOIN fid_owner_enrollments e ON e.device_key=v.device_key WHERE e.device_key IS NULL OR e.state='revoked' OR e.expires_at_ms<=? OR e.revision<>v.enrollment_revision LIMIT 50)").bind(now),
   env.FID_PILOT_DB.prepare("DELETE FROM fid_owner_verification_claims WHERE approval_id IN (SELECT approval_id FROM fid_owner_verification_claims WHERE created_at_ms<? LIMIT 100)").bind(now-600000)
  ]);
 }
 };
}

// Phase 35H pilot verification. No campaign or customer sender exists.
const CHALLENGE_TTL=120000, APPROVAL_TTL=300000, CLAIM_CAP=100;
const SHA=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const randHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decodePem=pem=>{
 if(typeof pem!=='string'||pem.length>4096||!/^-----BEGIN PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PRIVATE KEY-----\r?\n?$/.test(pem))throw Error('SENDER_CONFIG');
 return Uint8Array.from(atob(pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'')),c=>c.charCodeAt(0));
};
async function senderConfig(env){
 const raw=env.FCM_FID_VERIFIER_SERVICE_ACCOUNT_JSON;
 if(typeof raw!=='string'||raw.length>10000)throw Error('SENDER_CONFIG');
 const c=JSON.parse(raw);
 if(c?.type!=='service_account'||c.project_id!==PROJECT||c.client_email!=='fid-verifier@'+PROJECT+'.iam.gserviceaccount.com')throw Error('SENDER_CONFIG');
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
 const fid=new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode('ve-cf-fid-owner-pilot-v1:'+id),tagLength:128},k.encryption,ct));
 if(!validFid(fid))throw Error('STORE');
 return fid;
}
function adminModel(p){
 if(exact(p,['action'])&&p.action==='list')return p;
 if(!p||typeof p.device!=='string'||!hex64.test(p.device)||!Number.isSafeInteger(p.revision)||p.revision<1)throw Error('BAD_REQUEST');
 if(exact(p,['action','device','revision'])&&p.action==='prepare')return p;
 if(exact(p,['action','device','revision','approval'])&&p.action==='send'&&typeof p.approval==='string'&&/^[0-9a-f]{32}\.\d{10,16}\.[0-9a-f]{64}$/.test(p.approval))return p;
 throw Error('BAD_REQUEST');
}
const approvalText=(p,id,exp)=>JSON.stringify(['ve-fid-verify-v1',PROJECT,p.device,p.revision,id,exp]);
async function approveChallenge(p,key,now){
 const id=randHex(16),exp=now+APPROVAL_TTL,mac=hex(await sign(await hmacKey(fromHex(key)),approvalText(p,id,exp)));
 return id+'.'+exp+'.'+mac;
}
async function verifyApproval(p,key,now){
 const [id,expText,mac]=p.approval.split('.'),exp=Number(expText);
 if(!Number.isSafeInteger(exp)||exp<=now||exp>now+APPROVAL_TTL||!await crypto.subtle.verify('HMAC',await hmacKey(fromHex(key)),fromHex(mac),enc.encode(approvalText(p,id,exp))))throw Error('APPROVAL');
 return {id,exp};
}
async function isVerified(db,id,revision){
 return !!await db.prepare("SELECT 1 AS verified FROM fid_owner_verifications WHERE device_key=? AND enrollment_revision=? AND state='verified'").bind(id,revision).first();
}
async function acknowledge(db,id,nonce,now,canRegister){
 const r=await db.prepare("UPDATE fid_owner_verifications SET state='verified',nonce_hash=NULL,verified_at_ms=? WHERE device_key=? AND state='issued' AND nonce_hash=? AND challenge_expires_at_ms>? AND EXISTS (SELECT 1 FROM fid_owner_enrollments e WHERE e.device_key=fid_owner_verifications.device_key AND e.revision=fid_owner_verifications.enrollment_revision AND e.state='pending_verification' AND e.expires_at_ms>?)").bind(now,id,await SHA(nonce),now,now).run();
 if(r.success!==true)throw Error('STORE');
 return changes(r)===1?ok('verified_pilot',canRegister,id):fail(409,'PROOF_INVALID');
}
async function listAdmin(db,now){
 const result=await db.prepare("SELECT e.device_key AS id,e.state,e.revision,e.updated_at_ms,e.expires_at_ms,CASE WHEN v.state='verified' AND v.enrollment_revision=e.revision THEN 1 ELSE 0 END AS verified FROM fid_owner_enrollments e LEFT JOIN fid_owner_verifications v ON v.device_key=e.device_key ORDER BY e.updated_at_ms DESC,e.device_key LIMIT 51").all();
 if(result.success!==true||!Array.isArray(result.results)||result.results.length>MAX_ROWS)throw Error('STORE');
 const counts={pending:0,verified:0,expired:0,revoked:0},devices=result.results.map(r=>{
  const state=r.state==='revoked'?'revoked':r.expires_at_ms<=now?'expired':r.verified===1?'verified':'pending';
  counts[state]++;return {id:r.id,ref:r.id.slice(0,12),revision:r.revision,state,expiresAt:r.expires_at_ms,eligible:false};
 });
 return response(200,{ok:true,counts,devices,eligible:false},true);
}
async function eligibleRow(db,p,now){
 return db.prepare("SELECT e.fid_iv,e.fid_ciphertext FROM fid_owner_enrollments e WHERE e.device_key=? AND e.revision=? AND e.state='pending_verification' AND e.expires_at_ms>? AND NOT EXISTS (SELECT 1 FROM fid_owner_verifications v WHERE v.device_key=e.device_key AND v.enrollment_revision=e.revision AND (v.state='verified' OR (v.state='issued' AND v.challenge_expires_at_ms>?)))").bind(p.device,p.revision,now,now).first();
}
async function sendChallenge(db,k,p,env,clock,fetcher){
 let a,creds,access,fid;const now=clock();
 try{a=await verifyApproval(p,env.FCM_FID_VERIFIER_ADMIN_KEY,now);}catch{return fail(409,'APPROVAL_EXPIRED');}
 const initial=await eligibleRow(db,p,now);if(!initial)return fail(409,'DEVICE_UNAVAILABLE');
 try{creds=await senderConfig(env);fid=await fidFor(k,p.device,initial);access=await bearer(creds,fetcher,now);}catch{return fail(503,'SENDER_UNAVAILABLE');}
 const at=clock();if(at>=a.exp)return fail(409,'APPROVAL_EXPIRED');
 const attempt=randHex(16),nonce=randHex(32),hash=await SHA(nonce),end=at+CHALLENGE_TTL;
 // Atomic claim + challenge issuance; one approval, one global attempt/minute, and capped history.
 const claim=db.prepare("INSERT INTO fid_owner_verification_claims(approval_id,bucket,attempt_key,created_at_ms) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM fid_owner_verification_claims)<? AND EXISTS (SELECT 1 FROM fid_owner_enrollments e WHERE e.device_key=? AND e.revision=? AND e.state='pending_verification' AND e.expires_at_ms>? AND NOT EXISTS (SELECT 1 FROM fid_owner_verifications v WHERE v.device_key=e.device_key AND v.enrollment_revision=e.revision AND (v.state='verified' OR (v.state='issued' AND v.challenge_expires_at_ms>?)))) ON CONFLICT DO NOTHING").bind(a.id,Math.floor(at/WINDOW),attempt,at,CLAIM_CAP,p.device,p.revision,at,at);
 const issue=db.prepare("INSERT INTO fid_owner_verifications(device_key,enrollment_revision,state,nonce_hash,challenge_expires_at_ms,issued_at_ms,verified_at_ms) SELECT ?,?,'issued',?,?,?,NULL WHERE EXISTS (SELECT 1 FROM fid_owner_verification_claims WHERE approval_id=? AND attempt_key=?) ON CONFLICT(device_key) DO UPDATE SET enrollment_revision=excluded.enrollment_revision,state='issued',nonce_hash=excluded.nonce_hash,challenge_expires_at_ms=excluded.challenge_expires_at_ms,issued_at_ms=excluded.issued_at_ms,verified_at_ms=NULL WHERE fid_owner_verifications.enrollment_revision<>excluded.enrollment_revision OR (fid_owner_verifications.state='issued' AND fid_owner_verifications.challenge_expires_at_ms<=excluded.issued_at_ms)").bind(p.device,p.revision,hash,end,at,a.id,attempt);
 const result=await db.batch([claim,issue]);
 if(result.some(r=>r.success!==true))throw Error('STORE');
 if(result.some(r=>changes(r)!==1))return fail(409,'CHALLENGE_NOT_ISSUED');
 // Recheck right before dispatch. An in-flight external call cannot be atomic with a later withdrawal.
 const fresh=clock(),live=await db.prepare("SELECT 1 AS allowed FROM fid_owner_enrollments e JOIN fid_owner_verifications v ON v.device_key=e.device_key AND v.enrollment_revision=e.revision WHERE e.device_key=? AND e.revision=? AND e.state='pending_verification' AND e.expires_at_ms>? AND v.state='issued' AND v.nonce_hash=? AND v.challenge_expires_at_ms>?").bind(p.device,p.revision,fresh,hash,fresh).first();
 if(!live||fresh>=a.exp)return fail(409,'DEVICE_UNAVAILABLE');
 try{
  const r=await fetcher('https://fcm.googleapis.com/v1/projects/'+PROJECT+'/messages:send',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify({message:{fid,data:{ve_fid_verify:nonce},webpush:{headers:{TTL:'120'}}}}),signal:AbortSignal.timeout(7000)});
  if(!r.ok)return fail(502,'SEND_UNCERTAIN');
  const d=await r.json();if(typeof d.name!=='string'||!d.name.startsWith('projects/'+PROJECT+'/messages/')||d.name.length>300)return fail(502,'SEND_UNCERTAIN');
  return response(200,{ok:true,state:'accepted',eligible:false},true);
 }catch{return fail(502,'SEND_UNCERTAIN');}
}
async function adminRequest(req,env,clock,fetcher){
 if(env?.FCM_FID_PILOT_ADMIN_ENABLED!=='true')return fail(403,'ADMIN_DISABLED',false);
 const u=new URL(req.url);if(u.protocol!=='https:'||u.host!==HOST||u.pathname!==ADMIN_PATH||u.search||req.headers.get('origin')!==ORIGIN)return fail(403,'ORIGIN',false);
 if(req.method==='OPTIONS')return response(204,null,true);
 if(req.method!=='POST')return fail(405,'METHOD');
 const admin=env.FCM_FID_VERIFIER_ADMIN_KEY,storage=env.FCM_FID_PILOT_STORAGE_KEY,pilot=env.FCM_FID_PILOT_ACCESS_KEY;
 if(typeof admin!=='string'||!hex64.test(admin)||typeof storage!=='string'||!hex64.test(storage)||admin===storage||admin===pilot||!env.FID_PILOT_DB)return fail(503,'CONFIG');
 if(!await authorized(req.headers.get('authorization'),admin))return fail(403,'PILOT_ACCESS');
 let p;try{p=await read(req,adminModel);}catch(e){return fail(e.message==='TYPE'?415:400,e.message==='TYPE'?'TYPE':'BAD_REQUEST');}
 try{
  const k=await keys(storage),now=clock(),db=env.FID_PILOT_DB;
  if(!Number.isSafeInteger(now)||now<=0)throw Error('CONFIG');
  if(!await claimRate(db,k,req.headers.get('cf-connecting-ip'),now))return fail(429,'RATE_LIMIT');
  if(p.action==='list')return await listAdmin(db,now);
  if(env.FCM_FID_PILOT_VERIFICATION_ENABLED!=='true'||env.FCM_FID_PILOT_ENABLED!=='true'||env.FCM_FID_PILOT_ACCEPT_NEW==='true')return fail(403,'VERIFICATION_PAUSED');
  if(p.action==='prepare'){
   if(!await eligibleRow(db,p,now))return fail(409,'DEVICE_UNAVAILABLE');
   return response(200,{ok:true,approval:await approveChallenge(p,admin,now),eligible:false},true);
  }
  return await sendChallenge(db,k,p,env,clock,fetcher);
 }catch{return fail(503,'STORE');}
}

export default createWorker();
